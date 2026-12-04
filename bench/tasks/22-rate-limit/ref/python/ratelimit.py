def allow_requests(clients, capacity, refill_ms, clock):
    if capacity < 1 or refill_ms < 1:
        return {"ok": False, "error": "INVALID_CONFIG"}
    buckets = {}
    out = []
    for client in clients:
        t = clock()
        if client not in buckets:
            buckets[client] = [capacity, t]
        b = buckets[client]
        gained = (t - b[1]) // refill_ms
        if gained > 0:
            b[0] = min(capacity, b[0] + gained)
            b[1] += gained * refill_ms
        if b[0] == capacity:
            b[1] = t
        if b[0] >= 1:
            b[0] -= 1
            out.append(True)
        else:
            out.append(False)
    return {"ok": True, "value": out}
