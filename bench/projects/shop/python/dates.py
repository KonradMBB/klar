DIGITS = "0123456789"


def _digits(s):
    return s != "" and all(c in DIGITS for c in s)


def valid_date(s):
    """True for a real calendar date written as YYYY-MM-DD."""
    if not isinstance(s, str) or len(s) != 10 or s[4] != "-" or s[7] != "-":
        return False
    y, m, d = s[0:4], s[5:7], s[8:10]
    if not (_digits(y) and _digits(m) and _digits(d)):
        return False
    y, m, d = int(y), int(m), int(d)
    leap = y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)
    days = [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return 1 <= m <= 12 and 1 <= d <= days[m - 1]
