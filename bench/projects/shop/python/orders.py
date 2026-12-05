from states import NEXT


def new_order(order_id, customer, priced):
    return {
        "id": order_id,
        "customer": customer,
        "state": "paid" if priced["total"] == 0 else "created",
        "subtotal_cents": priced["subtotal"],
        "discounts": priced["discounts"],
        "total_cents": priced["total"],
        "paid_cents": 0,
        "refunded_cents": 0,
    }


def amount_error(order, event_type, amount):
    """OVERPAYMENT / REFUND_TOO_LARGE, or None."""
    if event_type == "pay" and order["paid_cents"] + amount > order["total_cents"]:
        return "OVERPAYMENT"
    if event_type == "refund" and order["refunded_cents"] + amount > order["paid_cents"]:
        return "REFUND_TOO_LARGE"
    return None


def apply(order, event_type, amount):
    """Change the order for an accepted event (money is moved by the caller)."""
    if event_type == "pay":
        order["paid_cents"] += amount
        if order["paid_cents"] == order["total_cents"]:
            order["state"] = "paid"
    elif event_type == "refund":
        order["refunded_cents"] += amount
        if order["refunded_cents"] == order["paid_cents"]:
            order["state"] = "refunded"
    else:
        order["state"] = NEXT[event_type]
