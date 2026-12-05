# Run the property tests (functions named prop_*) of a Python solution, the way the benchmark's compile step does.
# Usage: python3 -I props_py.py <dir> <module>. Prints {"count": n, "failures": [{"name", "error"}]} as JSON.
import importlib
import json
import sys
import traceback

from hypothesis import HealthCheck, settings

# repeatable: the same inputs every run, like the Klar fuzzer's fixed seed
settings.register_profile("bench", derandomize=True, max_examples=300, deadline=None, print_blob=False,
                           suppress_health_check=list(HealthCheck))  # like the Klar fuzzer: too many discarded inputs is not a failure
settings.load_profile("bench")

directory, module = sys.argv[1], sys.argv[2]
sys.path.insert(0, directory)
report = {"count": 0, "failures": []}
try:
    mod = importlib.import_module(module)
except Exception as err:  # noqa: BLE001 - any import failure is reported
    report["failures"].append({"name": "<import>", "error": f"{type(err).__name__}: {err}"})
    print(json.dumps(report))
    sys.exit(0)
for name in sorted(n for n in dir(mod) if n.startswith("prop_")):
    fn = getattr(mod, name)
    if not callable(fn):
        continue
    report["count"] += 1
    try:
        fn()
    except Exception as err:  # noqa: BLE001 - a failing property can raise anything
        notes = "\n".join(getattr(err, "__notes__", []))
        last = traceback.format_exception_only(type(err), err)[-1].strip()
        report["failures"].append({"name": name, "error": (notes + "\n" + last).strip()[:1500]})
print(json.dumps(report))
