DIGITS = "0123456789"
ACCOUNT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + DIGITS


def _all_digits(s):
    return s != "" and all(c in DIGITS for c in s)


def valid_date(s):
    if len(s) != 10 or s[4] != "-" or s[7] != "-":
        return False
    y, m, d = s[0:4], s[5:7], s[8:10]
    if not (_all_digits(y) and _all_digits(m) and _all_digits(d)):
        return False
    y, m, d = int(y), int(m), int(d)
    leap = y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
    days = [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return 1 <= m <= 12 and 1 <= d <= days[m - 1]


def valid_account(s):
    return 1 <= len(s) <= 12 and all(c in ACCOUNT_CHARS for c in s)


def parse_amount(s):
    parts = s.split(".")
    if len(parts) != 2 or not _all_digits(parts[0]) or len(parts[1]) != 2 or not _all_digits(parts[1]):
        return None
    if len(parts[0]) > 1 and parts[0][0] == "0":
        return None
    cents = int(parts[0]) * 100 + int(parts[1])
    return cents if cents > 0 else None


def parse_line(line):
    fields = line.split(";")
    if len(fields) != 4:
        return {"ok": False, "error": "BAD_FIELD_COUNT"}
    date, src, dst, amount = fields
    if not valid_date(date):
        return {"ok": False, "error": "BAD_DATE"}
    if not valid_account(src) or not valid_account(dst):
        return {"ok": False, "error": "BAD_ACCOUNT"}
    cents = parse_amount(amount)
    if cents is None:
        return {"ok": False, "error": "BAD_AMOUNT"}
    return {"ok": True, "value": {"date": date, "from": src, "to": dst, "amount_cents": cents}}
