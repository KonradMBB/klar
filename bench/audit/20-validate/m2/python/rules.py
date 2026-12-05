def type_ok(value, kind):
    if kind == "int":
        return type(value) is int
    if kind == "str":
        return type(value) is str
    if kind == "bool":
        return type(value) is bool
    if kind == "list":
        return type(value) is list
    return type(value) is dict


def scalar_errors(value, schema):
    out = []
    if schema["type"] == "int":
        if "min" in schema and value < schema["min"]:
            out.append("TOO_SMALL")
        if "max" in schema and value > schema["max"]:
            out.append("TOO_LARGE")
    elif schema["type"] == "str":
        if "min_length" in schema and len(value) < schema["min_length"]:
            out.append("TOO_SHORT")
        elif "max_length" in schema and len(value) > schema["max_length"]:
            out.append("TOO_LONG")
        elif "enum" in schema and value not in schema["enum"]:
            out.append("NOT_IN_ENUM")
    return out
