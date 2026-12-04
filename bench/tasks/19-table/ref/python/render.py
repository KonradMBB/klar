from columns import cell_text


def _fit(text, width):
    return text if len(text) <= width else text[: width - 1] + "~"


def render_table(columns, rows):
    cells = [[cell_text(r[i], c["type"]) for i, c in enumerate(columns)] for r in rows]
    widths = []
    for i, c in enumerate(columns):
        w = max([len(c["name"])] + [len(row[i]) for row in cells])
        if "max_width" in c:
            w = min(w, c["max_width"])
        widths.append(w)

    def line(texts):
        parts = []
        for i, c in enumerate(columns):
            t = _fit(texts[i], widths[i])
            parts.append(t.ljust(widths[i]) if c["type"] == "text" else t.rjust(widths[i]))
        return " | ".join(parts).rstrip(" ")

    out = [line([c["name"] for c in columns]), "-+-".join("-" * w for w in widths)]
    out += [line(row) for row in cells]
    return "\n".join(out)
