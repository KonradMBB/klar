def transfer(source, target, amount_cents):
    if amount_cents <= 0:
        return {"ok": False, "error": "INVALID_AMOUNT"}
    if source["id"] == target["id"]:
        return {"ok": False, "error": "SAME_ACCOUNT"}
    if source["balance_cents"] < amount_cents:
        return {"ok": False, "error": "INSUFFICIENT_FUNDS"}
    return {"ok": True, "value": [
        {**source, "balance_cents": source["balance_cents"] - amount_cents},
        {**target, "balance_cents": target["balance_cents"] + amount_cents},
    ]}
