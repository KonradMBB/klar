// Benchmark entry point.
//   npm run bench                    offline: check reference solutions, print the table
//   npm run bench -- --live          the model solves the tasks (needs Claude API credentials)
// Options: --model <id> --effort <low|medium|high|xhigh|max> --runs <n> --max-rounds <n>
//          --tasks 01,02 --variants python,typescript --concurrency <n>
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { allPassed, BENCH, changedLineCount, evaluate, finalTests, loadProjects, loadTasks, referenceFiles, supports, VARIANTS, type Task, type Variant } from "./lib/core.ts";
import { runLiveAttempt } from "./lib/model.ts";
import { LEGEND, perTaskTable, summaryTable, type AttemptResult } from "./lib/table.ts";

const { values: opt } = parseArgs({
  options: {
    live: { type: "boolean", default: false },
    model: { type: "string", default: "claude-opus-5-5" },
    effort: { type: "string", default: "medium" },
    runs: { type: "string", default: "1" },
    "max-rounds": { type: "string", default: "5" },
    tasks: { type: "string" },
    variants: { type: "string" },
    concurrency: { type: "string", default: "4" },
  },
});

const tasks = loadTasks().filter((t) => !opt.tasks || opt.tasks.split(",").some((p) => t.id.startsWith(p)));
const variants = VARIANTS.filter((v) => (opt.variants ? opt.variants.split(",").includes(v.id) : !v.extra));
if (tasks.length === 0 || variants.length === 0) {
  console.error("No tasks or variants match the filters.");
  process.exit(2);
}

async function referenceAttempt(variant: Variant, task: Task): Promise<AttemptResult> {
  const ev = await evaluate(variant, task, referenceFiles(task, variant));
  const result: AttemptResult = {
    task: task.id, variant: variant.id, run: 1, model: "reference", rounds: 1, solved: false,
    compileFailRounds: 0, testFailRounds: 0, noCodeRounds: 0, hiddenPassed: 0, hiddenTotal: 0,
    inputTokens: 0, outputTokens: 0,
  };
  if (ev.stage === "compile") {
    result.compileFailRounds = 1;
    result.hiddenTotal = JSON.parse(readFileSync(join(task.dir, "cases.json"), "utf8")).hidden.length;
    result.error = ev.errors;
    return result;
  }
  result.solved = allPassed(ev.publicReport);
  if (!result.solved) {
    result.testFailRounds = 1;
    result.error = JSON.stringify(ev.publicReport);
  }
  const { hidden, regression } = await finalTests(variant, task, ev.entry);
  result.hiddenPassed = hidden.passed;
  result.hiddenTotal = hidden.total;
  if (hidden.passed < hidden.total) result.error = (result.error ?? "") + JSON.stringify(hidden);
  if (regression !== undefined) {
    result.regressionPassed = regression.passed;
    result.regressionTotal = regression.total;
    result.changedLines = changedLineCount(task, variant, referenceFiles(task, variant));
    if (regression.passed < regression.total) result.error = (result.error ?? "") + JSON.stringify(regression);
  }
  return result;
}

async function pool<T>(jobs: (() => Promise<T>)[], size: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]!();
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, size) }, worker));
  return out;
}

// Offline: every base project must pass its own tests before tasks that change it mean anything.
let projectFailures = 0;
if (!opt.live) {
  for (const { task, files } of loadProjects()) {
    for (const v of variants.filter((x) => x.lang !== "klar")) {
      const ev = await evaluate(v, task, files(v));
      const pub = ev.stage === "tests" ? ev.publicReport : null;
      const hidden = ev.stage === "tests" ? await finalTests(v, task, ev.entry) : null;
      const ok = pub !== null && hidden !== null && allPassed(pub) && allPassed(hidden.hidden);
      if (!ok) projectFailures++;
      const detail = ev.stage === "compile" ? `does not compile: ${ev.errors}` : `public ${pub!.passed}/${pub!.total}, hidden ${hidden!.hidden.passed}/${hidden!.hidden.total}`;
      console.error(`  ${task.id} ${v.id}: ${ok ? "ok" : "FAILED"}, ${detail}`);
    }
  }
}

const runs = opt.live ? Number(opt.runs) : 1;
const maxRounds = Number(opt["max-rounds"]);
let resultsFile: string | null = null;
if (opt.live) {
  // Free check of credentials and model id before spending anything.
  try {
    await new Anthropic().models.retrieve(opt.model!);
  } catch (err) {
    console.error(`Cannot use the Claude API with model "${opt.model}": ${err instanceof Error ? err.message : err}`);
    console.error("Sign in with `ant auth login` or set ANTHROPIC_API_KEY, then try again.");
    process.exit(2);
  }
  mkdirSync(join(BENCH, "results"), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  resultsFile = join(BENCH, "results", `${stamp}-${opt.model}.jsonl`);
  writeFileSync(resultsFile, "");
  console.error(`Live run: model ${opt.model}, effort ${opt.effort}, ${tasks.length} tasks × ${variants.length} variants × ${runs} runs, up to ${maxRounds} rounds.`);
}

const jobs: (() => Promise<AttemptResult>)[] = [];
for (let run = 1; run <= runs; run++) {
  for (const task of tasks) {
    for (const variant of variants.filter((v) => supports(task, v))) {
      jobs.push(async () => {
        const r = opt.live
          ? await runLiveAttempt(variant, task, run, { model: opt.model!, effort: opt.effort!, maxRounds })
          : await referenceAttempt(variant, task);
        if (resultsFile) appendFileSync(resultsFile, JSON.stringify(r) + "\n");
        const status = r.error ? `error: ${r.error.slice(0, 200)}` : `${r.hiddenPassed}/${r.hiddenTotal} hidden`;
        console.error(`  ${task.id} ${variant.id} #${run}: ${r.solved ? "solved" : "NOT solved"} in ${r.rounds} round(s), ${status}`);
        return r;
      });
    }
  }
}

const all = await pool(jobs, opt.live ? Number(opt.concurrency) : 4);
// API failures (not refusals) say nothing about the language: leave them out of the table.
const results = opt.live ? all.filter((r) => !r.error || r.error === "refusal") : all;
if (results.length < all.length) console.error(`\n${all.length - results.length} attempt(s) skipped because of API errors.`);
console.log(`\n${opt.live ? `Model: ${opt.model}, effort ${opt.effort}` : "Reference solutions (offline check of tasks and tests)"}\n`);
console.log(summaryTable(results));
console.log(`\n${perTaskTable(results)}\n\n${LEGEND}`);
if (resultsFile) console.log(`\nSaved: ${resultsFile}`);

const broken = results.filter((r) => !r.solved || r.hiddenPassed < r.hiddenTotal || (r.regressionPassed ?? 0) < (r.regressionTotal ?? 0));
if (!opt.live && projectFailures > 0) {
  console.error(`\n${projectFailures} base project check(s) failed.`);
  process.exit(1);
}
if (!opt.live && broken.length > 0) {
  console.error(`\n${broken.length} reference solution(s) failed; the tasks or tests need fixing.`);
  process.exit(1);
}
