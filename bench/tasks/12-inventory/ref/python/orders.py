from stock import take


def _fill(stock, orders):
    for o in orders:
        if o["cancelled"]:
            continue
        for line in o["lines"]:
            line["allocated"] += take(stock, line["sku"], line["ordered"] - line["allocated"])


def _status(o):
    if o["cancelled"]:
        return "cancelled"
    if all(l["allocated"] == l["ordered"] for l in o["lines"]):
        return "complete"
    if all(l["allocated"] == 0 for l in o["lines"]):
        return "waiting"
    return "partial"


def process_events(stock, events):
    stock = dict(stock)
    orders = []
    by_id = {}
    errors = []
    for i, e in enumerate(events):
        err = None
        if e["type"] == "order":
            if e["id"] in by_id:
                err = "DUPLICATE_ORDER"
            elif not e["lines"]:
                err = "EMPTY_ORDER"
            elif any(l["qty"] < 1 for l in e["lines"]):
                err = "INVALID_QTY"
            elif any(l["sku"] not in stock for l in e["lines"]):
                err = "UNKNOWN_SKU"
            else:
                o = {"id": e["id"], "cancelled": False,
                     "lines": [{"sku": l["sku"], "ordered": l["qty"], "allocated": 0} for l in e["lines"]]}
                for line in o["lines"]:
                    line["allocated"] = take(stock, line["sku"], line["ordered"])
                orders.append(o)
                by_id[o["id"]] = o
        elif e["type"] == "restock":
            if e["sku"] not in stock:
                err = "UNKNOWN_SKU"
            elif e["qty"] < 1:
                err = "INVALID_QTY"
            else:
                stock[e["sku"]] += e["qty"]
                _fill(stock, orders)
        else:
            o = by_id.get(e["id"])
            if o is None:
                err = "UNKNOWN_ORDER"
            elif o["cancelled"]:
                err = "ALREADY_CANCELLED"
            else:
                for line in o["lines"]:
                    stock[line["sku"]] += line["allocated"]
                    line["allocated"] = 0
                o["cancelled"] = True
                _fill(stock, orders)
        if err is not None:
            errors.append({"index": i, "error": err})
    return {
        "stock": [{"sku": s, "qty": stock[s]} for s in sorted(stock)],
        "orders": [{"id": o["id"], "status": _status(o), "lines": o["lines"]} for o in orders],
        "errors": errors,
    }
