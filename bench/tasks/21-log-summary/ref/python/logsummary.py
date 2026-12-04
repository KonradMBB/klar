import os
import re

LINE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2} (INFO|WARN|ERROR)( .*)?", re.ASCII | re.DOTALL)


def summarize_logs(root):
    logs = os.path.join(root, "logs")
    if not os.path.isdir(logs):
        return {"ok": False, "error": "NO_LOGS"}
    hours = {}
    skipped = 0
    for name in sorted(os.listdir(logs)):
        path = os.path.join(logs, name)
        if not name.endswith(".log") or not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8", newline="") as f:
            text = f.read()
        for raw in text.split("\n"):
            line = raw[:-1] if raw.endswith("\r") else raw
            if line == "":
                continue
            m = LINE.fullmatch(line)
            if not m:
                skipped += 1
            elif m.group(1) == "ERROR":
                hours[line[:13]] = hours.get(line[:13], 0) + 1
    lines = [f"{h} {hours[h]}\n" for h in sorted(hours)] + [f"skipped {skipped}\n"]
    with open(os.path.join(root, "report.txt"), "w", encoding="utf-8", newline="") as f:
        f.write("".join(lines))
    return {"ok": True, "value": {"hours": len(hours), "errors": sum(hours.values()), "skipped": skipped}}
