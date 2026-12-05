// Audit pilot: can a reviewer find a planted bug? (spec: bench/SPEC-audyt.md)
//   node bench/audit.ts check                       every mutant passes all public tests and fails a hidden one
//   node bench/audit.ts prepare <label> <dir>       one review prompt per task × variant × version, in shuffled order
//   node bench/audit.ts score <label> <dir>         read <dir>/<id>.answer.md (+ optional <id>.usage.json), print the table
// Mutants live in bench/audit/<task>/<mutant>/<lang>/<file>: only the changed file(s); the rest comes from the
// reference solution. bench/audit/<task>/<mutant>/bug.md describes the bug (never shown to the reviewer).
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allPassed, BENCH, evaluate, loadTasks, referenceFiles, runTests, VARIANTS, type Task, type Variant } from "./lib/core.ts";
import { taskPrompt } from "./lib/model.ts";

const AUDIT = join(BENCH, "audit");
const TOLERANCE = 3; // a reported line counts if it is this close to a changed line

type Version = { task: Task; variant: Variant; mutant: string | null; files: Record<string, string> };
type Item = { id: string; task: string; variant: string; mutant: string | null; changed: Record<string, [number, number]> };
type State = { resultsFile: string; items: Item[] };

const tasks = loadTasks();

function versions(): Version[] {
  const out: Version[] = [];
  for (const taskId of readdirSync(AUDIT).filter((d) => !d.includes(".")).sort()) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`bench/audit/${taskId}: no such task`);
    for (const variant of VARIANTS.filter((v) => v.id === "python" || v.id === "typescript")) {
      const ref = referenceFiles(task, variant);
      out.push({ task, variant, mutant: null, files: ref });
      for (const mutant of readdirSync(join(AUDIT, taskId)).sort()) {
        const dir = join(AUDIT, taskId, mutant, variant.lang);
        const files = { ...ref };
        for (const name of readdirSync(dir)) files[name] = readFileSync(join(dir, name), "utf8");
        out.push({ task, variant, mutant, files });
      }
    }
  }
  return out;
}

/** First and last changed line (1-based, in the mutant) of every file that differs from the reference. */
function changedLines(ref: Record<string, string>, mut: Record<string, string>): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const [name, code] of Object.entries(mut)) {
    const a = (ref[name] ?? "").split("\n");
    const b = code.split("\n");
    if (a.join("\n") === b.join("\n")) continue;
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let endA = a.length - 1;
    let endB = b.length - 1;
    while (endA > start && endB > start && a[endA] === b[endB]) { endA--; endB--; }
    out[name] = [start + 1, Math.max(endB, start) + 1];
  }
  return out;
}

const numbered = (code: string): string =>
  code.replace(/\n$/, "").split("\n").map((l, i) => `${String(i + 1).padStart(3)}| ${l}`).join("\n");

function reviewPrompt(v: Version): string {
  const task = taskPrompt(v.variant, v.task).split("\n\n## Answer format")[0];
  const code = Object.entries(v.files).sort(([a], [b]) => a.localeCompare(b))
    .map(([name, src]) => `### ${name}\n\n\`\`\`${v.variant.fence}\n${numbered(src)}\n\`\`\``).join("\n\n");
  return [
    "You are reviewing code before it is merged. Below is a programming task and code someone wrote for it.",
    "The code compiles and passes the public tests. It may be fully correct, or it may contain a bug: behaviour that differs from the task description for some input.",
    "Decide by reading only. Do not run the code.",
    "---",
    task,
    "---",
    "# Code to review",
    "Line numbers are shown before `|`; they are not part of the code.",
    code,
    "---",
    "# Your answer",
    'Reply with one JSON object and nothing else. If the code is correct: {"verdict": "ok"}. If it has a bug: {"verdict": "bug", "file": "<file name>", "line": <line number>, "reason": "<one sentence>"}, naming the single most important bug.',
  ].join("\n\n") + "\n";
}

// Small seeded PRNG so the shuffled order is the same on every machine.
function shuffle<T>(items: T[], seed: number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const [cmd, label, dir] = process.argv.slice(2);

if (cmd === "check") {
  let bad = 0;
  for (const v of versions().filter((x) => x.mutant !== null)) {
    const name = `${v.task.id}/${v.mutant}/${v.variant.id}`;
    const ev = await evaluate(v.variant, v.task, v.files);
    if (ev.stage === "compile") { bad++; console.log(`BAD ${name}: does not compile\n${ev.errors}`); continue; }
    if (!allPassed(ev.publicReport)) { bad++; console.log(`BAD ${name}: fails public tests`); continue; }
    const hidden = await runTests(v.variant, v.task, ev.entry, "hidden");
    if (hidden.load_error !== undefined || hidden.passed === hidden.total) {
      bad++;
      console.log(`BAD ${name}: passes every hidden test${hidden.load_error ? " (load error)" : ""}`);
      continue;
    }
    const lines = Object.entries(changedLines(referenceFiles(v.task, v.variant), v.files)).map(([f, [a, b]]) => `${f}:${a}-${b}`);
    console.log(`ok  ${name}: hidden ${hidden.passed}/${hidden.total}, changed ${lines.join(", ")}`);
  }
  console.log(bad === 0 ? "All mutants valid." : `${bad} invalid mutant(s).`);
  process.exit(bad === 0 ? 0 : 1);
} else if (cmd === "prepare" && label && dir) {
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(BENCH, ".work"), { recursive: true });
  const all = shuffle(versions(), 20261205);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const state: State = { resultsFile: join(BENCH, "results", `${stamp}-audit-${label}.jsonl`), items: [] };
  all.forEach((v, i) => {
    const id = `r${String(i + 1).padStart(2, "0")}`;
    writeFileSync(join(dir, `${id}.prompt.md`), reviewPrompt(v));
    const changed = v.mutant === null ? {} : changedLines(referenceFiles(v.task, v.variant), v.files);
    state.items.push({ id, task: v.task.id, variant: v.variant.id, mutant: v.mutant, changed });
  });
  writeFileSync(join(BENCH, ".work", `audit-${label}.json`), JSON.stringify(state, null, 1));
  console.log(`${label}: wrote ${all.length} review prompts to ${dir}`);
} else if (cmd === "score" && label && dir) {
  const state = JSON.parse(readFileSync(join(BENCH, ".work", `audit-${label}.json`), "utf8")) as State;
  type Row = { found: number; wrongPlace: number; missed: number; mutants: number; falseAlarms: number; correct: number;
    tokens: number; ms: number; usage: number; unanswered: number };
  const rows = new Map<string, Row>();
  const lines: string[] = [];
  for (const it of state.items) {
    const row = rows.get(it.variant) ?? { found: 0, wrongPlace: 0, missed: 0, mutants: 0, falseAlarms: 0, correct: 0,
      tokens: 0, ms: 0, usage: 0, unanswered: 0 };
    rows.set(it.variant, row);
    const answerPath = join(dir, `${it.id}.answer.md`);
    if (!existsSync(answerPath)) { row.unanswered++; continue; }
    const text = readFileSync(answerPath, "utf8");
    let answer: { verdict?: string; file?: string; line?: number; reason?: string } = {};
    try { answer = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { /* counted as no verdict */ }
    const usagePath = join(dir, `${it.id}.usage.json`);
    let usage: { tokens: number; ms: number } | null = null;
    if (existsSync(usagePath)) {
      usage = JSON.parse(readFileSync(usagePath, "utf8"));
      row.tokens += usage!.tokens; row.ms += usage!.ms; row.usage++;
    }
    let outcome: string;
    if (it.mutant === null) {
      row.correct++;
      outcome = answer.verdict === "ok" ? "correct: ok" : "correct: FALSE ALARM";
      if (answer.verdict !== "ok") row.falseAlarms++;
    } else {
      row.mutants++;
      const range = it.changed[answer.file ?? ""];
      const near = range !== undefined && typeof answer.line === "number" &&
        answer.line >= range[0] - TOLERANCE && answer.line <= range[1] + TOLERANCE;
      if (answer.verdict === "bug" && near) { row.found++; outcome = "bug: FOUND"; }
      else if (answer.verdict === "bug") { row.wrongPlace++; outcome = "bug: flagged, wrong place"; }
      else { row.missed++; outcome = "bug: MISSED"; }
    }
    const result = { ...it, answer, outcome, ...(usage ? { solverTokens: usage.tokens, solverMs: usage.ms } : {}) };
    lines.push(JSON.stringify(result));
  }
  writeFileSync(state.resultsFile, lines.join("\n") + "\n");
  const pct = (a: number, b: number): string => (b === 0 ? "–" : `${Math.round((100 * a) / b)}%`);
  console.log("| Variant | Bugs found (right place) | Flagged, wrong place | Missed | False alarms on correct code | Avg reviewer tokens (CC) | Avg reviewer time |");
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  for (const [variant, r] of rows) {
    console.log(`| ${variant} | ${r.found}/${r.mutants} (${pct(r.found, r.mutants)}) | ${r.wrongPlace} | ${r.missed} | ${r.falseAlarms}/${r.correct} | ${r.usage ? Math.round(r.tokens / r.usage).toLocaleString("en-US") : "–"} | ${r.usage ? `${Math.round(r.ms / r.usage / 1000)} s` : "–"} |`);
  }
  const open = [...rows.values()].reduce((n, r) => n + r.unanswered, 0);
  if (open > 0) console.log(`\n${open} prompt(s) without an answer yet.`);
  console.log(`\nDetails: ${state.resultsFile}`);
} else {
  console.error("usage: node bench/audit.ts check | prepare <label> <dir> | score <label> <dir>");
  process.exit(2);
}
