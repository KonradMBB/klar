from parse import parse_line


def run_ledger(text, opening):
    balances = dict(opening)
    rejected = []
    last_date = None
    for number, raw in enumerate(text.split("\n"), start=1):
        line = raw[:-1] if raw.endswith("\r") else raw
        if line == "" or line[0] == "#":
            continue
        parsed = parse_line(line)
        error = None
        if not parsed["ok"]:
            error = parsed["error"]
        else:
            t = parsed["value"]
            if last_date is not None and t["date"] <= last_date:
                error = "OUT_OF_ORDER"
            elif t["from"] == t["to"]:
                error = "SAME_ACCOUNT"
            elif t["from"] not in balances or t["to"] not in balances:
                error = "UNKNOWN_ACCOUNT"
            elif balances[t["from"]] < t["amount_cents"]:
                error = "INSUFFICIENT_FUNDS"
        if error is not None:
            rejected.append({"line": number, "error": error})
            continue
        balances[t["from"]] -= t["amount_cents"]
        balances[t["to"]] += t["amount_cents"]
        last_date = t["date"]
    return {
        "balances": [{"account": a, "balance_cents": balances[a]} for a in sorted(balances)],
        "rejected": rejected,
    }
