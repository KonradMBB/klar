def draw_winners(entries, k, rng):
    if any(e["tickets"] < 1 for e in entries):
        return {"ok": False, "error": "INVALID_TICKETS"}
    if len({e["name"] for e in entries}) != len(entries):
        return {"ok": False, "error": "DUPLICATE_NAME"}
    if k < 0 or k > len(entries):
        return {"ok": False, "error": "INVALID_K"}
    left = list(entries)
    winners = []
    for _ in range(k):
        r = rng(1, sum(e["tickets"] for e in left))
        acc = 0
        for i, e in enumerate(left):
            acc += e["tickets"]
            if acc >= r:
                winners.append(e["name"])
                del left[i]
                break
    return {"ok": True, "value": winners}
