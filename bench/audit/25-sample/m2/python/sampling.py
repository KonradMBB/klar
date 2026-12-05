def sample(items, k, rng):
    n = len(items)
    if k < 0 or k > n:
        return {"ok": False, "error": "INVALID_K"}
    a = list(items)
    chosen = []
    for i in range(n - 1, n - k - 1, -1):
        j = rng(0, i - 1)
        a[i], a[j] = a[j], a[i]
        chosen.append(a[i])
    return {"ok": True, "value": chosen}
