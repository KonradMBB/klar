import os
import re

HEADER = "id,name,email,amount"
ID = re.compile(r"[1-9][0-9]*", re.ASCII)
AMOUNT = re.compile(r"(0|[1-9][0-9]*)(\.[0-9]{2})?", re.ASCII)


def split_row(line):
    fields = []
    i = 0
    while True:
        if i < len(line) and line[i] == '"':
            i += 1
            buf = []
            while True:
                if i >= len(line):
                    return None
                if line[i] == '"':
                    if i + 1 < len(line) and line[i + 1] == '"':
                        buf.append('"')
                        i += 2
                        continue
                    i += 1
                    break
                buf.append(line[i])
                i += 1
            fields.append("".join(buf))
            if i == len(line):
                return fields
            if line[i] != ",":
                return None
            i += 1
        else:
            j = line.find(",", i)
            if j == -1:
                fields.append(line[i:])
                return fields
            fields.append(line[i:j])
            i = j + 1


def valid_email(e):
    if " " in e or e.count("@") != 1:
        return False
    local, domain = e.split("@")
    return local != "" and "." in domain[1:-1]


def import_csv(root):
    path = os.path.join(root, "input.csv")
    if not os.path.isfile(path):
        return {"ok": False, "error": "NO_INPUT"}
    with open(path, encoding="utf-8", newline="") as f:
        lines = [l[:-1] if l.endswith("\r") else l for l in f.read().split("\n")]
    numbered = [(n, l) for n, l in enumerate(lines, start=1) if l != ""]
    if not numbered or numbered[0][0] != 1 or numbered[0][1] != HEADER:
        return {"ok": False, "error": "BAD_HEADER"}
    accepted, errors, seen = [], [], set()
    for n, line in numbered[1:]:
        f = split_row(line)
        err = None
        if f is None or len(f) != 4:
            err = "BAD_ROW"
        elif not ID.fullmatch(f[0]):
            err = "BAD_ID"
        elif f[0] in seen:
            err = "DUPLICATE_ID"
        elif f[1].strip(" ") == "":
            err = "BAD_NAME"
        elif not valid_email(f[2]):
            err = "BAD_EMAIL"
        elif not AMOUNT.fullmatch(f[3]):
            err = "BAD_AMOUNT"
        if err:
            errors.append(f"{n},{err}\n")
            continue
        seen.add(f[0])
        whole, _, frac = f[3].partition(".")
        cents = int(whole) * 100 + (int(frac) if frac else 0)
        name = f[1].strip(" ")
        if "," in name or '"' in name:
            name = '"' + name.replace('"', '""') + '"'
        accepted.append((int(f[0]), f"{f[0]},{name},{f[2]},{cents}\n"))
    accepted.sort()
    with open(os.path.join(root, "clean.csv"), "w", encoding="utf-8", newline="") as out:
        out.write("id,name,email,amount_cents\n" + "".join(l for _, l in accepted))
    with open(os.path.join(root, "errors.csv"), "w", encoding="utf-8", newline="") as out:
        out.write("line,error\n" + "".join(errors))
    return {"ok": True, "value": {"imported": len(accepted), "rejected": len(errors)}}
