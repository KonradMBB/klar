def _parse(v):
    parts = v.split(".")
    for p in parts:
        if p == "" or any(c not in "0123456789" for c in p) or (len(p) > 1 and p[0] == "0"):
            return None
    return [int(p) for p in parts]


def compare_versions(a, b):
    pa, pb = _parse(a), _parse(b)
    if pa is None or pb is None:
        return {"ok": False, "error": "INVALID_VERSION"}
    n = max(len(pa), len(pb))
    pa += [0] * (n - len(pa))
    pb += [0] * (n - len(pb))
    return {"ok": True, "value": (pa > pb) - (pa < pb)}
