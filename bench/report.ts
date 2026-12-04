// Print the results table from saved live runs.
//   npm run report                 the newest file in bench/results/
//   npm run report -- <file>...    one or more files (e.g. several runs to combine)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCH } from "./lib/core.ts";
import { LEGEND, perTaskTable, summaryTable, type AttemptResult } from "./lib/table.ts";

const dir = join(BENCH, "results");
let files = process.argv.slice(2);
if (files.length === 0) {
  const newest = readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort().at(-1);
  if (newest === undefined) {
    console.error("No results yet. Run: npm run bench -- --live");
    process.exit(1);
  }
  files = [join(dir, newest)];
}
const all: AttemptResult[] = files.flatMap((f) =>
  readFileSync(f, "utf8").split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l) as AttemptResult),
);
const results = all.filter((r) => !r.error || r.error === "refusal");
const models = [...new Set(results.map((r) => r.model))].join(", ");
console.log(`Files: ${files.join(", ")}\nModel: ${models}\n`);
console.log(summaryTable(results));
console.log(`\n${perTaskTable(results)}\n\n${LEGEND}`);
if (results.length < all.length) console.log(`\n${all.length - results.length} attempt(s) skipped because of API errors.`);
