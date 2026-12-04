from rules import scalar_errors, type_ok


def _walk(value, schema, path, out):
    if not type_ok(value, schema["type"]):
        out.append({"path": path, "error": "TYPE"})
        return
    for e in scalar_errors(value, schema):
        out.append({"path": path, "error": e})
    if schema["type"] == "list":
        if "min_items" in schema and len(value) < schema["min_items"]:
            out.append({"path": path, "error": "TOO_SHORT"})
        if "max_items" in schema and len(value) > schema["max_items"]:
            out.append({"path": path, "error": "TOO_LONG"})
        for i, item in enumerate(value):
            _walk(item, schema["items"], f"{path}[{i}]", out)
    elif schema["type"] == "object":
        fields = schema["fields"]
        for name in schema.get("required", []):
            if name not in value:
                out.append({"path": f"{path}.{name}", "error": "REQUIRED"})
        for name, item in value.items():
            if name in fields:
                _walk(item, fields[name], f"{path}.{name}", out)
            else:
                out.append({"path": f"{path}.{name}", "error": "UNKNOWN_FIELD"})


def validate(value, schema):
    out = []
    _walk(value, schema, "$", out)
    return sorted(out, key=lambda e: (e["path"], e["error"]))
