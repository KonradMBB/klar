ALLOWED = {
    "created": ["cancel", "pay"],
    "paid": ["cancel", "ship"],
    "shipped": ["deliver"],
    "delivered": ["refund"],
    "cancelled": ["refund"],
    "refunded": [],
}


def allowed_events(state):
    return list(ALLOWED[state])
