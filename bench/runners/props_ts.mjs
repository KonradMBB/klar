// Run the property tests (exported functions named prop_*) of a compiled TypeScript solution.
// Usage: node props_ts.mjs <compiled-dir> <module>. Prints {"count": n, "failures": [{"name", "error"}]} as JSON.
import fc from "fast-check";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// repeatable: the same inputs every run, like the Klar fuzzer's fixed seed
fc.configureGlobal({ seed: 42, numRuns: 300 });
const [dir, module] = process.argv.slice(2);
const report = { count: 0, failures: [] };
let mod;
try {
  mod = await import(pathToFileURL(join(dir, `${module}.js`)).href);
} catch (err) {
  report.failures.push({ name: "<import>", error: String(err?.message ?? err) });
  console.log(JSON.stringify(report));
  process.exit(0);
}
for (const name of Object.keys(mod).filter((n) => n.startsWith("prop_")).sort()) {
  if (typeof mod[name] !== "function") continue;
  report.count++;
  try {
    mod[name]();
  } catch (err) {
    report.failures.push({ name, error: String(err?.message ?? err).slice(0, 1500) });
  }
}
console.log(JSON.stringify(report));
