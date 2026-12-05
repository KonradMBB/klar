ALLOWED = {
    "created": ["cancel", "pay"],
    "paid": ["cancel", "ship"],
    "shipped": ["deliver"],
    "delivered": ["refund", "return"],
    "cancelled": ["refund"],
    "refunded": [],
}

NEXT = {"ship": "shipped", "deliver": "delivered", "cancel": "cancelled"}


def allowed(state, event_type):
    return event_type in ALLOWED[state]
