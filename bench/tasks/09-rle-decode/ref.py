LETTERS = "abcdefghijklmnopqrstuvwxyz"
DIGITS = "0123456789"


def rle_decode(text):
    bad = {"ok": False, "error": "INVALID_FORMAT"}
    out = []
    prev = None
    i = 0
    while i < len(text):
        c = text[i]
        if c not in LETTERS or c == prev:
            return bad
        j = i + 1
        while j < len(text) and text[j] in DIGITS:
            j += 1
        count = 1
        if j > i + 1:
            digits = text[i + 1:j]
            if digits[0] == "0" or int(digits) < 2:
                return bad
            count = int(digits)
        out.append(c * count)
        prev = c
        i = j
    return {"ok": True, "value": "".join(out)}
