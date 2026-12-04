from states import allowed_events


def replay(events):
    orders = {}
    errors = []
    for i, e in enumerate(events):
        t = e["type"]
        o = orders.get(e["id"])
        amount = e.get("total_cents", e.get("amount_cents"))
        err = None
        if t == "create" and o is not None:
            err = "DUPLICATE_ORDER"
        elif t != "create" and o is None:
            err = "UNKNOWN_ORDER"
        elif t in ("create", "pay", "refund") and amount <= 0:
            err = "INVALID_AMOUNT"
        elif t != "create" and t not in allowed_events(o["state"]):
            err = "INVALID_TRANSITION"
        elif t == "pay" and o["paid_cents"] + amount > o["total"]:
            err = "OVERPAYMENT"
        elif t == "refund" and o["refunded_cents"] + amount > o["paid_cents"]:
            err = "REFUND_TOO_LARGE"
        if err:
            errors.append({"index": i, "error": err})
            continue
        if t == "create":
            orders[e["id"]] = {"id": e["id"], "state": "created", "paid_cents": 0, "refunded_cents": 0, "total": amount}
        elif t == "pay":
            o["paid_cents"] += amount
            if o["paid_cents"] == o["total"]:
                o["state"] = "paid"
        elif t == "refund":
            o["refunded_cents"] += amount
            if o["refunded_cents"] == o["paid_cents"]:
                o["state"] = "refunded"
        else:
            o["state"] = {"ship": "shipped", "deliver": "delivered", "cancel": "cancelled"}[t]
    return {
        "orders": [{k: orders[i][k] for k in ("id", "state", "paid_cents", "refunded_cents")} for i in sorted(orders)],
        "errors": errors,
    }
