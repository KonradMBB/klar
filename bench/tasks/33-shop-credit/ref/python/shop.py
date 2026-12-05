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
    if ledger.in_debt(e["customer"]):
        return "CREDIT_HOLD", None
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


def run_shop(config, events):
    catalog = config["catalog"]
    ledger = Ledger(config["accounts"], config.get("credit_limits"))
    orders = {}
    errors = []
    last_date = None
    for index, e in enumerate(events):
        if not valid_date(e["date"]):
            err = "BAD_DATE"
        elif last_date is not None and e["date"] < last_date:
            err = "OUT_OF_ORDER"
        elif e["type"] == "order":
            err, qty = _check_order(e, orders, ledger, catalog)
        else:
            err = _check_other(e, orders.get(e["id"]), ledger)
        if err:
            errors.append({"index": index, "error": err})
            continue
        last_date = e["date"]
        if e["type"] == "order":
            priced = price_order(qty, catalog, config["promotions"])
            orders[e["id"]] = new_order(e["id"], e["customer"], priced)
            continue
        order = orders[e["id"]]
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
