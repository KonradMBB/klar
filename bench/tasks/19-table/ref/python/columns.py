def format_money(cents):
    sign = "-" if cents < 0 else ""
    whole, frac = divmod(abs(cents), 100)
    return f"{sign}{whole:,}.{frac:02d}"


def cell_text(value, kind):
    if value is None:
        return ""
    if kind == "money":
        return format_money(value)
    return str(value)
