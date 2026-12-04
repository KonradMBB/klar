// Manual mode: any outside solver (e.g. a fresh Claude Code subagent) plays the model.
// Same prompt, feedback, round limit and result format as the live API mode.
//   node bench/manual.ts prepare <dir> [--runs-label name]   write one prompt file per task × variant
//   node bench/manual.ts check <task> <variant> <code-file>  evaluate one answer, print the feedback
// Results go to bench/results/<date>-manual.jsonl; view them with: npm run report
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allPassed, BENCH, evaluate, loadTasks, runTests, VARIANTS } from "./lib/core.ts";
import { clip, extractFiles, taskPrompt, testFeedback } from "./lib/model.ts";
import type { AttemptResult } from "./lib/table.ts";

const MAX_ROUNDS = 5;
const STATE = join(BENCH, ".work", "manual-state.json");
type Attempt = AttemptResult & { entry: string | null; chars: number; done: boolean };
type State = { resultsFile: string; attempts: Record<string, Attempt> };

const [cmd, ...args] = process.argv.slice(2);
const tasks = loadTasks();

if (cmd === "prepare") {
  const dir = args[0];
  if (!dir) throw new Error("usage: prepare <dir>");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const state: State = { resultsFile: join(BENCH, "results", `${stamp}-manual.jsonl`), attempts: {} };
  for (const task of tasks) {
    for (const v of VARIANTS) {
      const guide = readFileSync(join(BENCH, v.guide), "utf8");
      const text = `${guide}\n\n---\n\n${taskPrompt(v, task)}\n`;
      writeFileSync(join(dir, `${task.id}-${v.id}.md`), text);
      state.attempts[`${task.id}/${v.id}`] = {
        task: task.id, variant: v.id, run: 1, model: "manual: Claude Code subagent", rounds: 0,
        solved: false, compileFailRounds: 0, testFailRounds: 0, noCodeRounds: 0, hiddenPassed: 0,
        hiddenTotal: 0, inputTokens: 0, outputTokens: 0, entry: null, chars: text.length, done: false,
      };
    }
  }
  mkdirSync(join(BENCH, ".work"), { recursive: true });
  writeFileSync(STATE, JSON.stringify(state, null, 1));
  console.log(`Wrote ${Object.keys(state.attempts).length} prompts to ${dir}`);
} else if (cmd === "check") {
  const [taskId, variantId, file] = args;
  const state = JSON.parse(readFileSync(STATE, "utf8")) as State;
  const a = state.attempts[`${taskId}/${variantId}`];
  const task = tasks.find((t) => t.id === taskId);
  const variant = VARIANTS.find((v) => v.id === variantId);
  if (!a || !task || !variant || !file) throw new Error("usage: check <task> <variant> <code-file>");
  if (a.done) throw new Error("attempt already finished");
  a.rounds++;
  const code = existsSync(file) ? readFileSync(file, "utf8") : "";
  // An answer is either the model's text with fenced blocks or, for one-file tasks, bare code.
  const files = code.includes("```") ? extractFiles(code, variant, task)
    : task.modules === null && code.trim() !== "" ? { [`solution${variant.ext}`]: code } : null;
  // Token estimate: the solver resends the whole conversation each round (like the API loop).
  a.inputTokens += Math.ceil(a.chars / 3);
  a.outputTokens += Math.ceil(code.length / 3);
  a.chars += code.length;
  let feedback: string | null = null;
  if (files === null) {
    a.noCodeRounds++;
    feedback = "Your answer contained no code. Send the complete file(s).";
  } else {
    const ev = await evaluate(variant, task, files);
    if (ev.stage === "compile") {
      a.compileFailRounds++;
      feedback = clip(`Compilation failed:\n${ev.errors}`);
    } else {
      a.entry = ev.entry;
      if (allPassed(ev.publicReport)) a.solved = true;
      else {
        a.testFailRounds++;
        feedback = testFeedback(ev.publicReport);
      }
    }
  }
  if (feedback !== null) a.chars += feedback.length;
  if (a.solved || a.rounds >= MAX_ROUNDS) {
    a.done = true;
    const cases = JSON.parse(readFileSync(join(task.dir, "cases.json"), "utf8"));
    a.hiddenTotal = cases.hidden.length;
    if (a.entry !== null) {
      const hidden = await runTests(variant, task, a.entry, "hidden");
      a.hiddenPassed = hidden.passed;
      a.hiddenFailures = hidden.failures;
    }
    const { entry, chars, done, ...result } = a;
    appendFileSync(state.resultsFile, JSON.stringify(result) + "\n");
    console.log(`DONE ${taskId} ${variantId}: ${a.solved ? "solved" : "NOT solved"} in ${a.rounds} round(s), hidden ${a.hiddenPassed}/${a.hiddenTotal}`);
  } else {
    console.log(`FEEDBACK (round ${a.rounds}/${MAX_ROUNDS}):\n${feedback}`);
  }
  writeFileSync(STATE, JSON.stringify(state, null, 1));
} else {
  console.error("usage: node bench/manual.ts prepare <dir> | check <task> <variant> <code-file>");
  process.exit(2);
}
