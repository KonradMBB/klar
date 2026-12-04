DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def minutes(text, allow_24):
    if len(text) != 5 or text[2] != ":" or not all(c in "0123456789" for c in text[:2] + text[3:]):
        return None
    h, m = int(text[:2]), int(text[3:])
    if allow_24 and h == 24 and m == 0:
        return 1440
    if h > 23 or m > 59 or m % 15 != 0:
        return None
    return h * 60 + m


def check(req):
    if req["day"] not in DAYS:
        return "INVALID_DAY"
    s = minutes(req["start"], False)
    e = minutes(req["end"], True)
    if s is None or e is None or s >= e:
        return "INVALID_TIME"
    w = req["week"]
    if type(w) is not int or not 1 <= w <= 52:
        return "INVALID_WEEK"
    return None
