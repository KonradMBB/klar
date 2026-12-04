import json
import os


def _valid(data):
    if type(data) is not list:
        return False
    for s in data:
        if type(s) is not dict or set(s) != {"id", "user", "last_seen_ms"}:
            return False
        if type(s["id"]) is not str or type(s["user"]) is not str or type(s["last_seen_ms"]) is not int:
            return False
    return True


def expire_sessions(root, max_idle_ms, clock):
    path = os.path.join(root, "sessions.json")
    if not os.path.isfile(path):
        return {"ok": False, "error": "NO_FILE"}
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except ValueError:
        return {"ok": False, "error": "BAD_FILE"}
    if not _valid(data):
        return {"ok": False, "error": "BAD_FILE"}
    now = clock()
    active = [{"id": s["id"], "user": s["user"], "last_seen_ms": s["last_seen_ms"]} for s in data
              if now - s["last_seen_ms"] <= max_idle_ms]
    expired = [s for s in data if now - s["last_seen_ms"] > max_idle_ms]
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(json.dumps(active, indent=2) + "\n")
    if expired:
        with open(os.path.join(root, "expired.log"), "a", encoding="utf-8", newline="") as f:
            f.write("".join(f"{s['id']} {s['user']}\n" for s in expired))
    return {"ok": True, "value": {"active": len(active), "expired": len(expired)}}
