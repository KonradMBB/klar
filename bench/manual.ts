// Manual mode: an outside solver (e.g. a fresh Claude Code subagent) plays the model.
// Same prompt, feedback, round limit and result format as the live API mode.
//   node bench/manual.ts prepare <label> <dir> [--tasks 11,13] [--variants klar]  one prompt file per task × variant in <dir>
//   node bench/manual.ts check-all <label> <dir>                 check every new answer in <dir>
// The solver writes its answer for round N to <dir>/<task>-<variant>-rN.md (its reply text, with
// fenced code blocks). check-all writes feedback to <dir>/<task>-<variant>-rN.feedback.txt and
// finished attempts to bench/results/<date>-manual-<label>.jsonl. View with: npm run report -- <file>
// Optional: <dir>/<task>-<variant>-rN.usage.json with {"tokens": n, "ms": n}, the usage Claude Code
// reports for the subagent's round N; check-all adds it to the attempt (columns "Solver tokens/time").
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allPassed, BENCH, changedLineCount, evaluate, finalTests, guideText, loadTasks, supports, VARIANTS } from "./lib/core.ts";
import { clip, codeTokens, estTokens, extractFiles, taskPrompt, testFeedback } from "./lib/model.ts";
import type { AttemptResult } from "./lib/table.ts";

const MAX_ROUNDS = 5;
type Attempt = AttemptResult & { entry: string | null; files: Record<string, string> | null; chars: number; done: boolean };
type State = { resultsFile: string; attempts: Record<string, Attempt> };

const [cmd, label, dir, ...rest] = process.argv.slice(2);
if (!cmd || !label || !dir) {
  console.error("usage: node bench/manual.ts prepare|check-all <label> <dir> [--tasks 11,13]");
  process.exit(2);
}
const stateFile = join(BENCH, ".work", `manual-${label}.json`);
const tasks = loadTasks();

if (cmd === "prepare") {
  const flag = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? (rest[i + 1] ?? "").split(",") : null; };
  const filter = flag("--tasks");
  const variantFilter = flag("--variants");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(BENCH, ".work"), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const state: State = { resultsFile: join(BENCH, "results", `${stamp}-manual-${label}.jsonl`), attempts: {} };
  for (const task of tasks.filter((t) => !filter || filter.some((p) => t.id.startsWith(p)))) {
    for (const v of VARIANTS.filter((x) => supports(task, x) && (!variantFilter || variantFilter.includes(x.id)))) {
      const text = `${guideText(v)}\n\n---\n\n${taskPrompt(v, task)}\n`;
      writeFileSync(join(dir, `${task.id}-${v.id}.prompt.md`), text);
      state.attempts[`${task.id}-${v.id}`] = {
        task: task.id, variant: v.id, run: 1, model: `manual: ${label}`, rounds: 0, solved: false,
        compileFailRounds: 0, testFailRounds: 0, noCodeRounds: 0, hiddenPassed: 0, hiddenTotal: 0,
        inputTokens: 0, outputTokens: 0, promptTokens: estTokens(text), codeTokens: 0, fixTokens: 0,
        entry: null, files: null, chars: text.length, done: false,
      };
    }
  }
  writeFileSync(stateFile, JSON.stringify(state, null, 1));
  console.log(`${label}: wrote ${Object.keys(state.attempts).length} prompts to ${dir}`);
} else if (cmd === "check-all") {
  const state = JSON.parse(readFileSync(stateFile, "utf8")) as State;
  for (const [key, a] of Object.entries(state.attempts)) {
    if (a.done) continue;
    const answerPath = join(dir, `${key}-r${a.rounds + 1}.md`);
    if (!existsSync(answerPath)) continue;
    const task = tasks.find((t) => t.id === a.task)!;
    const variant = VARIANTS.find((v) => v.id === a.variant)!;
    a.rounds++;
    const answer = readFileSync(answerPath, "utf8");
    // Token estimate: the solver resends the whole conversation each round (like the API loop).
    a.inputTokens += Math.ceil(a.chars / 3);
    a.outputTokens += estTokens(answer);
    if (a.rounds > 1) a.fixTokens = (a.fixTokens ?? 0) + Math.ceil(a.chars / 3) + estTokens(answer);
    a.chars += answer.length;
    const usagePath = join(dir, `${key}-r${a.rounds}.usage.json`);
    if (existsSync(usagePath)) {
      const u = JSON.parse(readFileSync(usagePath, "utf8")) as { tokens: number; ms: number };
      a.solverTokens = (a.solverTokens ?? 0) + u.tokens;
      a.solverMs = (a.solverMs ?? 0) + u.ms;
    }
    // A one-file answer without fences is accepted as bare code.
    const files = answer.includes("```") ? extractFiles(answer, variant, task)
      : task.modules === null && answer.trim() !== "" ? { [`solution${variant.ext}`]: answer } : null;
    let feedback: string | null = null;
    if (files === null) {
      a.noCodeRounds++;
      feedback = "Your answer contained no fenced code block. Send the complete file(s).";
    } else {
      a.codeTokens = codeTokens(files);
      const ev = await evaluate(variant, task, files);
      if (ev.autoFixes) (a as Attempt & { autoFixes?: number }).autoFixes = ((a as Attempt & { autoFixes?: number }).autoFixes ?? 0) + ev.autoFixes;
      if (ev.stage === "compile") {
        a.compileFailRounds++;
        feedback = clip(`Compilation failed:\n${ev.errors}`);
      } else {
        a.entry = ev.entry;
        a.files = files;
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
      if (task.hasRegression) {
        a.regressionPassed = 0;
        a.regressionTotal = cases.regression.length;
      }
      if (a.entry !== null) {
        const { hidden, regression } = await finalTests(variant, task, a.entry);
        a.hiddenPassed = hidden.passed;
        a.hiddenFailures = hidden.failures;
        if (regression !== undefined) a.regressionPassed = regression.passed;
      }
      if (task.base !== null && a.files !== null) a.changedLines = changedLineCount(task, variant, a.files);
      const { entry, files: _files, chars, done, ...result } = a;
      appendFileSync(state.resultsFile, JSON.stringify(result) + "\n");
      const reg = a.regressionTotal !== undefined ? `, regression ${a.regressionPassed}/${a.regressionTotal}` : "";
      console.log(`DONE ${key}: ${a.solved ? "solved" : "NOT solved"} in ${a.rounds} round(s), hidden ${a.hiddenPassed}/${a.hiddenTotal}${reg}`);
    } else {
      writeFileSync(join(dir, `${key}-r${a.rounds}.feedback.txt`), feedback ?? "");
      console.log(`FEEDBACK ${key} r${a.rounds}: ${(feedback ?? "").split("\n")[0]}`);
    }
  }
  writeFileSync(stateFile, JSON.stringify(state, null, 1));
  const open = Object.values(state.attempts).filter((a) => !a.done).length;
  console.log(`${label}: ${open} attempt(s) still open. Results: ${state.resultsFile}`);
}
