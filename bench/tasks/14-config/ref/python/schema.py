import re

INT = re.compile(r"-?(0|[1-9][0-9]*)")


def _convert(raw, rule):
    t = rule["type"]
    if t == "int":
        if not INT.fullmatch(raw) or raw == "-0":
            return None, "NOT_INT"
        n = int(raw)
        if "min" in rule and n < rule["min"]:
            return None, "TOO_SMALL"
        if "max" in rule and n > rule["max"]:
            return None, "TOO_LARGE"
        return n, None
    if t == "bool":
        low = raw.lower()
        if low in ("true", "yes", "on"):
            return True, None
        if low in ("false", "no", "off"):
            return False, None
        return None, "NOT_BOOL"
    if t == "list":
        return [p.strip(" \t") for p in raw.split(",") if p.strip(" \t") != ""], None
    return raw, None


def apply_schema(data, schema):
    config = {}
    errors = []
    for section, rules in schema.items():
        config[section] = {}
        raw_section = data.get(section, {})
        for key, rule in rules.items():
            path = f"{section}.{key}"
            if key in raw_section:
                value, err = _convert(raw_section[key], rule)
                if err:
                    errors.append({"path": path, "error": err})
                else:
                    config[section][key] = value
            elif rule.get("required", False):
                errors.append({"path": path, "error": "MISSING"})
            elif "default" in rule:
                config[section][key] = rule["default"]
        for key in raw_section:
            if key not in rules:
                errors.append({"path": f"{section}.{key}", "error": "UNKNOWN_KEY"})
    for section in data:
        if section not in schema:
            errors.append({"path": section, "error": "UNKNOWN_SECTION"})
    errors.sort(key=lambda e: (e["path"], e["error"]))
    return {"config": config, "errors": errors}
