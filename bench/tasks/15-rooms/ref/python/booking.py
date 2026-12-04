from timeutil import DAYS, check, minutes


def _weeks(r):
    return (r["week"], 52 if r["weekly"] else r["week"])


def _conflicts(a, b):
    if a["room"] != b["room"] or a["day"] != b["day"]:
        return False
    if not (minutes(a["start"], False) < minutes(b["end"], True) and minutes(b["start"], False) < minutes(a["end"], True)):
        return False
    (a1, a2), (b1, b2) = _weeks(a), _weeks(b)
    return a1 <= b2 and b1 <= a2


def _run(requests):
    booked = []
    results = []
    for r in requests:
        err = check(r)
        other = None
        if err is None:
            other = next((b for b in booked if _conflicts(r, b)), None)
            if other is not None:
                err = "CONFLICT"
        if err is None:
            booked.append(r)
        results.append({"id": r["id"], "status": "booked" if err is None else "rejected",
                        "reason": err, "conflict_with": other["id"] if other else None})
    return results, booked


def book_all(requests):
    return _run(requests)[0]


def room_schedule(requests, room, week):
    _, booked = _run(requests)
    slots = [b for b in booked if b["room"] == room and _weeks(b)[0] <= week <= _weeks(b)[1]]
    slots.sort(key=lambda b: (DAYS.index(b["day"]), minutes(b["start"], False)))
    return [{"day": b["day"], "start": b["start"], "end": b["end"], "id": b["id"]} for b in slots]
