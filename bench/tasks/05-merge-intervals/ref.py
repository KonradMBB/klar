def merge_intervals(intervals):
    if any(s > e for s, e in intervals):
        return {"ok": False, "error": "INVALID_INTERVAL"}
    merged = []
    for s, e in sorted(intervals):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return {"ok": True, "value": merged}
