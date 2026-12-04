DIGITS = "0123456789"


def parse_duration(text):
    bad = {"ok": False, "error": "INVALID_FORMAT"}
    values = {}
    order = "hms"
    last = -1
    i = 0
    if text == "":
        return bad
    while i < len(text):
        j = i
        while j < len(text) and text[j] in DIGITS:
            j += 1
        if j == i or j >= len(text):
            return bad
        number = text[i:j]
        if len(number) > 1 and number[0] == "0":
            return bad
        unit = text[j]
        if unit not in order or order.index(unit) <= last:
            return bad
        last = order.index(unit)
        values[unit] = int(number)
        i = j + 1
    if "h" in values and values.get("m", 0) > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    if ("h" in values or "m" in values) and values.get("s", 0) > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    total = values.get("h", 0) * 3600 + values.get("m", 0) * 60 + values.get("s", 0)
    return {"ok": True, "value": total}
