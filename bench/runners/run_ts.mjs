// Run compiled TypeScript solution modules against a set of JSON cases. Prints a JSON report.
// Usage: node run_ts.mjs <compiled-dir> <cases.json> <public|hidden> <function-map-json>
// Argument markers: see run_py.py.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const MAX_FAILURES = 5;
const [dir, casesPath, which, fnMapJson] = process.argv.slice(2);
const fnMap = JSON.parse(fnMapJson);
const cases = JSON.parse(readFileSync(casesPath, "utf8"))[which];
const report = { passed: 0, total: cases.length, failures: [] };

const functions = {};
const effectSetters = {};
const EFFECT_MARKERS = ["$root", "$clock", "$rng", "$sleep", "$print"];
const markerOf = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && EFFECT_MARKERS.includes(Object.keys(v)[0])
    ? Object.keys(v)[0]
    : null;
const missing = (what) => () => {
  throw new Error(`this test gives the program no ${what}`);
};
try {
  for (const [key, ref] of Object.entries(fnMap)) {
    const mod = await import(pathToFileURL(join(dir, `${ref.module}.js`)).href);
    if (typeof mod[ref.function] !== "function") {
      throw new Error(`exported function "${ref.function}" not found in ${ref.module}.ts`);
    }
    functions[key] = mod[ref.function];
    // Klar modules take effects (clock, randomness, files...) from their runtime, not from parameters
    if (typeof mod.$$setEffects === "function") effectSetters[key] = mod.$$setEffects;
  }
} catch (err) {
  report.load_error = String(err?.message ?? err);
  console.log(JSON.stringify(report));
  process.exit(0);
}

function makeArgs(c, root, calls) {
  return c.args.map((value) => {
    if (value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 1) {
      const [key, spec] = Object.entries(value)[0];
      if (key === "$root") return root;
      if (key === "$clock") {
        const values = [...spec];
        return () => {
          if (values.length === 0) throw new Error("clock() was called more times than the task allows");
          return values.shift();
        };
      }
      if (key === "$rng") {
        const values = [...spec];
        return (lo, hi) => {
          if (values.length === 0) throw new Error("rng() was called more times than the task allows");
          const v = values.shift();
          if (!Number.isInteger(lo) || !Number.isInteger(hi) || v < lo || v > hi) {
            throw new Error(`rng(${lo}, ${hi}) called with an unexpected range`);
          }
          return v;
        };
      }
      if (key === "$sleep" || key === "$print") {
        const name = key.slice(1);
        calls[name] = [];
        return (x) => {
          calls[name].push(x);
        };
      }
    }
    return JSON.parse(JSON.stringify(value));
  });
}

function readTree(root) {
  const out = {};
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) {
      const dir = join(entry.parentPath, entry.name);
      // an empty directory is listed as "path/" (same convention as the case files)
      if (readdirSync(dir).length === 0) out[relative(root, dir).split(sep).join("/") + "/"] = "";
      continue;
    }
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out[relative(root, path).split(sep).join("/")] = readFileSync(path, "utf8");
  }
  return out;
}

for (const c of cases) {
  const failure = { args: c.args, expected: c.expected };
  if (c.fn !== undefined) failure.fn = fnMap[c.fn].function;
  const root = mkdtempSync(join(tmpdir(), "klar-case-"));
  const calls = {};
  let ok = true;
  try {
    for (const [rel, text] of Object.entries(c.files ?? {})) {
      if (rel.endsWith("/")) {
        mkdirSync(join(root, rel), { recursive: true });
        continue;
      }
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), text);
    }
    let args = makeArgs(c, root, calls);
    const setEffects = effectSetters[c.fn ?? ""];
    if (setEffects) {
      // Klar: marker arguments become the program's working directory, clock, randomness, sleep and console
      const fx = { root, clock: missing("clock"), rng: missing("random numbers"), sleep: missing("sleep"), print: missing("console") };
      const keys = { $clock: "clock", $rng: "rng", $sleep: "sleep", $print: "print" };
      args = args.filter((a, i) => {
        const m = markerOf(c.args[i]);
        if (m && keys[m]) fx[keys[m]] = a;
        return m === null;
      });
      setEffects(fx);
    }
    const raw = functions[c.fn ?? ""](...args);
    // undefined is not JSON: report it instead of silently dropping it
    const actual = raw === undefined ? "<undefined>" : JSON.parse(JSON.stringify(raw));
    if (!isDeepStrictEqual(actual, c.expected)) {
      failure.actual = actual;
      ok = false;
    }
    if (c.expected_files !== undefined) {
      const tree = readTree(root);
      if (!isDeepStrictEqual(tree, c.expected_files)) {
        failure.expected_files = c.expected_files;
        failure.actual_files = tree;
        ok = false;
      }
    }
    if (c.expected_calls !== undefined && !isDeepStrictEqual(calls, c.expected_calls)) {
      failure.expected_calls = c.expected_calls;
      failure.actual_calls = calls;
      ok = false;
    }
  } catch (err) {
    failure.error = String(err?.message ?? err);
    ok = false;
  }
  rmSync(root, { recursive: true, force: true });
  if (ok) report.passed++;
  else if (report.failures.length < MAX_FAILURES) report.failures.push(failure);
}
console.log(JSON.stringify(report));
