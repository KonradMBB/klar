"""Fill in expected values of test cases from the Python reference solution.

Usage: python3 bench/tools/fill_expected.py bench/tasks/<id>   (or bench/projects/<name>)
A task with "base" in task.json runs its ref/python files on top of bench/projects/<base>/python.
A case gets "expected" when it has none; "expected_files" when it has "check_files": true;
"expected_calls" when it uses $sleep/$print. The TypeScript reference, written separately,
must then pass the same cases: that is the cross-check.
"""
import importlib
import sys as _sys
_sys.dont_write_bytecode = True
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "runners"))
import run_py  # noqa: E402

task_dir = sys.argv[1]
meta = json.load(open(os.path.join(task_dir, "task.json"), encoding="utf-8"))
if "base" in meta:
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "projects", meta["base"], "python"))
ref_dir = os.path.join(task_dir, "ref", "python")
sys.path.insert(0, ref_dir if os.path.isdir(ref_dir) else os.path.join(task_dir, "python"))
functions = {k: getattr(importlib.import_module(f["module"]), f["python"]) for k, f in meta["functions"].items()}
default = next(iter(functions))
path = os.path.join(task_dir, "cases.json")
cases = json.load(open(path, encoding="utf-8"))
filled = 0
for group in ("public", "hidden", "regression"):
    for case in cases.get(group, []):
        root = tempfile.mkdtemp()
        for rel, text in case.get("files", {}).items():
            p = os.path.join(root, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8", newline="") as f:
                f.write(text)
        calls = {}
        result = json.loads(json.dumps(functions[case.get("fn", default)](*run_py.make_args(case, root, calls))))
        if "expected" not in case:
            case["expected"] = result
            filled += 1
        if case.pop("check_files", False) or "expected_files" in case:
            case["expected_files"] = run_py.read_tree(root)
        if calls and "expected_calls" not in case:
            case["expected_calls"] = calls
        shutil.rmtree(root)
with open(path, "w", encoding="utf-8") as f:
    json.dump(cases, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(f"{task_dir}: filled {filled} expected values")
