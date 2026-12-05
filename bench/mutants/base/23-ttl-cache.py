def run_cache(ops, ttl_ms, max_size, clock):
    store = {}  # key -> [value, stored_at, last_use]
    tick = 0
    out = []
    for op in ops:
        now = clock()
        for k in [k for k, e in store.items() if now - e[1] >= ttl_ms]:
            del store[k]
        tick += 1
        if op["op"] == "put":
            k = op["key"]
            if k not in store and len(store) >= max_size:
                del store[min(store, key=lambda x: store[x][2])]
            store[k] = [op["value"], now, tick]
            out.append(None)
        elif op["op"] == "get":
            e = store.get(op["key"])
            if e is None:
                out.append(None)
            else:
                e[2] = tick
                out.append(e[0])
        else:
            out.append(len(store))
    return out
