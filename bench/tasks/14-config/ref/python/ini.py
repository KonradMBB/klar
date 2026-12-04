import re

NAME = re.compile(r"[a-z][a-z0-9_]*")


def parse_ini(text):
    data = {}
    errors = []
    current = None
    for number, raw in enumerate(text.split("\n"), start=1):
        line = raw[:-1] if raw.endswith("\r") else raw
        line = line.strip(" \t")
        err = None
        if line == "" or line[0] in ";#":
            continue
        if line[0] == "[":
            if line[-1] == "]" and NAME.fullmatch(line[1:-1]):
                name = line[1:-1]
                if name in data:
                    err = "DUPLICATE_SECTION"
                else:
                    data[name] = {}
                current = name
            else:
                err = "BAD_SECTION"
        elif "=" in line:
            key, value = line.split("=", 1)
            key = key.strip(" \t")
            if not NAME.fullmatch(key):
                err = "BAD_KEY"
            elif current is None:
                err = "NO_SECTION"
            elif key in data[current]:
                err = "DUPLICATE_KEY"
            else:
                data[current][key] = value.strip(" \t")
        else:
            err = "BAD_LINE"
        if err:
            errors.append({"line": number, "error": err})
    return {"data": data, "errors": errors}
