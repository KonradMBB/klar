"""Run Python solution modules against a set of JSON cases. Prints a JSON report to stdout.

Usage: python3 -I run_py.py <solution-dir> <cases.json> <public|hidden> <function-map-json>

Argument markers in cases: {"$root": true} a fresh temp directory with the case's "files"
(a key ending in "/" is an empty directory; "expected_files" lists empty directories the same way);
{"$clock": [t...]} clock() returning the values in order; {"$rng": [v...]} rng(lo, hi)
returning the values in order; {"$sleep": true} / {"$print": true} recorders checked
against "expected_calls".
"""
import importlib
import json
import os
import shutil
import sys
import tempfile

MAX_FAILURES = 5


def strict_equal(a, b):
    # JSON equality without Python's True == 1 and 1 == 1.0 shortcuts.
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(strict_equal(a[k], b[k]) for k in a)
    if isinstance(a, list):
        return len(a) == len(b) and all(strict_equal(x, y) for x, y in zip(a, b))
    return a == b


class FakeError(Exception):
    pass


def make_args(case, root, calls):
    def convert(value):
        if isinstance(value, dict) and len(value) == 1:
            (key, spec), = value.items()
            if key == "$root":
                return root
            if key == "$clock":
                values = list(spec)

                def clock():
                    if not values:
                        raise FakeError("clock() was called more times than the task allows")
                    return values.pop(0)
                return clock
            if key == "$rng":
                values = list(spec)

                def rng(lo, hi):
                    if not values:
                        raise FakeError("rng() was called more times than the task allows")
                    v = values.pop(0)
                    if type(lo) is not int or type(hi) is not int or not lo <= v <= hi:
                        raise FakeError(f"rng({lo!r}, {hi!r}) called with an unexpected range")
                    return v
                return rng
            if key in ("$sleep", "$print"):
                name = key[1:]
                calls[name] = []
                return lambda x: calls[name].append(x)
        return json.loads(json.dumps(value))
    return [convert(a) for a in case["args"]]


def read_tree(root):
    out = {}
    for base, dirs, names in os.walk(root):
        if base != root and not dirs and not names:
            out[os.path.relpath(base, root).replace(os.sep, "/") + "/"] = ""
        for n in names:
            path = os.path.join(base, n)
            rel = os.path.relpath(path, root).replace(os.sep, "/")
            with open(path, encoding="utf-8", errors="replace", newline="") as f:
                out[rel] = f.read()
    return out


def main():
    solution_dir, cases_path, which, fn_map_json = sys.argv[1:5]
    fn_map = json.loads(fn_map_json)
    sys.path.insert(0, solution_dir)
    with open(cases_path, encoding="utf-8") as f:
        cases = json.load(f)[which]
    report = {"passed": 0, "total": len(cases), "failures": []}
    functions = {}
    try:
        for key, ref in fn_map.items():
            module = importlib.import_module(ref["module"])
            functions[key] = getattr(module, ref["function"])
    except BaseException as exc:
        report["load_error"] = f"{type(exc).__name__}: {exc}"
        print(json.dumps(report))
        return
    for case in cases:
        failure = {"args": case["args"], "expected": case["expected"]}
        if "fn" in case:
            failure["fn"] = fn_map[case["fn"]]["function"]
        root = tempfile.mkdtemp()
        calls = {}
        ok = True
        try:
            for rel, text in case.get("files", {}).items():
                path = os.path.join(root, rel)
                if rel.endswith("/"):
                    os.makedirs(path, exist_ok=True)
                    continue
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8", newline="") as f:
                    f.write(text)
            args = make_args(case, root, calls)
            # json roundtrip turns tuples into lists; values that are not JSON fail here
            actual = json.loads(json.dumps(functions[case.get("fn", "")](*args)))
        except BaseException as exc:
            failure["error"] = f"{type(exc).__name__}: {exc}"
            ok = False
        else:
            if not strict_equal(actual, case["expected"]):
                failure["actual"] = actual
                ok = False
            if "expected_files" in case:
                tree = read_tree(root)
                if not strict_equal(tree, case["expected_files"]):
                    failure["expected_files"] = case["expected_files"]
                    failure["actual_files"] = tree
                    ok = False
            if "expected_calls" in case and not strict_equal(calls, case["expected_calls"]):
                failure["expected_calls"] = case["expected_calls"]
                failure["actual_calls"] = calls
                ok = False
        shutil.rmtree(root, ignore_errors=True)
        if ok:
            report["passed"] += 1
        elif len(report["failures"]) < MAX_FAILURES:
            report["failures"].append(failure)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
