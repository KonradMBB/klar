"""Run one Python solution against a set of JSON cases. Prints a JSON report to stdout.

Usage: python3 -I run_py.py <solution.py> <cases.json> <public|hidden> <function_name>
"""
import importlib.util
import json
import sys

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


def main():
    solution_path, cases_path, which, function_name = sys.argv[1:5]
    with open(cases_path, encoding="utf-8") as f:
        cases = json.load(f)[which]
    report = {"passed": 0, "total": len(cases), "failures": []}
    try:
        spec = importlib.util.spec_from_file_location("solution", solution_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        fn = getattr(module, function_name)
    except BaseException as exc:  # report import errors as failures of every case
        report["load_error"] = f"{type(exc).__name__}: {exc}"
        print(json.dumps(report))
        return
    for case in cases:
        args = json.loads(json.dumps(case["args"]))  # fresh copy for every call
        failure = {"args": case["args"], "expected": case["expected"]}
        try:
            # json roundtrip turns tuples into lists; values that are not JSON fail here
            actual = json.loads(json.dumps(fn(*args)))
        except BaseException as exc:
            failure["error"] = f"{type(exc).__name__}: {exc}"
        else:
            if strict_equal(actual, case["expected"]):
                report["passed"] += 1
                continue
            failure["actual"] = actual
        if len(report["failures"]) < MAX_FAILURES:
            report["failures"].append(failure)
    print(json.dumps(report))


main()
