from graph import topo_order


def plan(tasks):
    ids = [t["id"] for t in tasks]
    if len(set(ids)) != len(ids):
        return {"ok": False, "error": "DUPLICATE_TASK"}
    if any(t["duration"] < 0 for t in tasks):
        return {"ok": False, "error": "INVALID_DURATION"}
    known = set(ids)
    if any(d not in known for t in tasks for d in t["deps"]):
        return {"ok": False, "error": "UNKNOWN_DEPENDENCY"}
    order = topo_order(tasks)
    if order is None:
        return {"ok": False, "error": "CYCLE"}
    by_id = {t["id"]: t for t in tasks}
    start, finish = {}, {}
    for i in order:
        start[i] = max((finish[d] for d in by_id[i]["deps"]), default=0)
        finish[i] = start[i] + by_id[i]["duration"]
    path = []
    if order:
        cur = min(order, key=lambda i: (-finish[i], i))
        while True:
            path.append(cur)
            deps = by_id[cur]["deps"]
            if not deps:
                break
            cur = min(deps, key=lambda i: (-finish[i], i))
        path.reverse()
    return {"ok": True, "value": {"order": order, "start": start, "total": max(finish.values(), default=0),
                                  "critical_path": path}}
