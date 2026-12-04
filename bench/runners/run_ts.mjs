// Run one compiled TypeScript solution against a set of JSON cases. Prints a JSON report.
// Usage: node run_ts.mjs <solution.js> <cases.json> <public|hidden> <function_name>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const MAX_FAILURES = 5;
const [solutionPath, casesPath, which, functionName] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(casesPath, "utf8"))[which];
const report = { passed: 0, total: cases.length, failures: [] };

let fn;
try {
  const mod = await import(pathToFileURL(solutionPath).href);
  fn = mod[functionName];
  if (typeof fn !== "function") throw new Error(`exported function "${functionName}" not found`);
} catch (err) {
  report.load_error = String(err?.message ?? err);
  console.log(JSON.stringify(report));
  process.exit(0);
}

for (const c of cases) {
  const args = JSON.parse(JSON.stringify(c.args));
  const failure = { args: c.args, expected: c.expected };
  try {
    const raw = fn(...args);
    // undefined is not JSON: report it instead of silently dropping it
    const actual = raw === undefined ? "<undefined>" : JSON.parse(JSON.stringify(raw));
    if (isDeepStrictEqual(actual, c.expected)) {
      report.passed++;
      continue;
    }
    failure.actual = actual;
  } catch (err) {
    failure.error = String(err?.message ?? err);
  }
  if (report.failures.length < MAX_FAILURES) report.failures.push(failure);
}
console.log(JSON.stringify(report));
