from catalog import merge_items
from dates import valid_date
from ledger import SHOP, Ledger
from orders import amount_error, apply, new_order
from pricing import price_order
from states import allowed

MONEY_EVENTS = ("pay", "refund")


def _check_order(e, orders, ledger, catalog):
    if e["id"] in orders:
        return "DUPLICATE_ORDER", None
    if e["customer"] == SHOP or not ledger.has(e["customer"]):
        return "UNKNOWN_CUSTOMER", None
    qty, err = merge_items(e["items"], catalog)
    return err, qty


def _check_other(e, order, ledger):
    if order is None:
        return "UNKNOWN_ORDER"
    t = e["type"]
    if t in MONEY_EVENTS and e["amount_cents"] <= 0:
        return "INVALID_AMOUNT"
    if not allowed(order["state"], t):
        return "INVALID_TRANSITION"
    if t in MONEY_EVENTS:
        err = amount_error(order, t, e["amount_cents"])
        if err:
            return err
        payer = order["customer"] if t == "pay" else SHOP
        if not ledger.can_pay(payer, e["amount_cents"]):
            return "INSUFFICIENT_FUNDS"
    return None


def _after_return(qty, sku, count):
    """Remaining quantities after returning count units of sku."""
    left = dict(qty)
    left[sku] -= count
    if left[sku] == 0:
        del left[sku]
    return left


def _check_return(e, order, qty, ledger, config):
    """(error, None) or (None, (remaining quantities, refund))."""
    if order is None:
        return "UNKNOWN_ORDER", None
    if not allowed(order["state"], "return"):
        return "INVALID_TRANSITION", None
    have = qty.get(e["sku"], 0)
    if have == 0:
        return "NOT_IN_ORDER", None
    if e["qty"] < 1 or e["qty"] > have:
        return "INVALID_QTY", None
    left = _after_return(qty, e["sku"], e["qty"])
    before = price_order(qty, config["catalog"], config["promotions"])["total"]
    after = price_order(left, config["catalog"], config["promotions"])["total"]
    refund = min(before - after, order["paid_cents"] - order["refunded_cents"])
    if refund > 0 and not ledger.can_pay(SHOP, refund):
        return "INSUFFICIENT_FUNDS", None
    return None, (left, refund)


def run_shop(config, events):
    catalog = config["catalog"]
    ledger = Ledger(config["accounts"])
    orders = {}
    items = {}  # order id -> remaining quantities by SKU
    errors = []
    last_date = None
    for index, e in enumerate(events):
        if not valid_date(e["date"]):
            err = "BAD_DATE"
        elif last_date is not None and e["date"] < last_date:
            err = "OUT_OF_ORDER"
        elif e["type"] == "order":
            err, qty = _check_order(e, orders, ledger, catalog)
        elif e["type"] == "return":
            err, returned = _check_return(e, orders.get(e["id"]), items.get(e["id"], {}), ledger, config)
        else:
            err = _check_other(e, orders.get(e["id"]), ledger)
        if err:
            errors.append({"index": index, "error": err})
            continue
        last_date = e["date"]
        if e["type"] == "order":
            priced = price_order(qty, catalog, config["promotions"])
            orders[e["id"]] = new_order(e["id"], e["customer"], priced)
            items[e["id"]] = qty
            continue
        order = orders[e["id"]]
        if e["type"] == "return":
            items[e["id"]], refund = returned
            if refund > 0:
                ledger.transfer(SHOP, order["customer"], refund)
                apply(order, "refund", refund)
            continue
        if e["type"] == "pay":
            ledger.transfer(order["customer"], SHOP, e["amount_cents"])
        elif e["type"] == "refund":
            ledger.transfer(SHOP, order["customer"], e["amount_cents"])
        apply(order, e["type"], e.get("amount_cents", 0))
    return {
        "orders": [orders[i] for i in sorted(orders)],
        "balances": ledger.report(),
        "errors": errors,
    }
