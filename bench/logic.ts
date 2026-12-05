// Logic bugs vs. the solution's own checks (bench/SPEC-kontrakty.md, point 5).
// Bases: bench/mutants/logic-base/<task>.<py|ts|klar>, the final answers of the contracts pilot (Haiku wrote the
// solution together with property tests or contracts). Mutants: bench/mutants/logic-opus.json, bugs in function
// bodies only. For each mutant and column: caught before the task's tests run, caught only by the tests, or missed.
// Columns: python (mypy --strict), python-props (+ the solution's hypothesis properties), typescript (tsc --strict),
// typescript-props (+ fast-check properties), klar (types, effects, examples; no fuzzing), klar-fuzz (+ contract fuzzing).
//   node bench/logic.ts            run, print the table, save bench/results/<date>-logic.jsonl
//   node bench/logic.ts --base     only check the bases
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { allPassed, BENCH, evaluate, finalTests, loadTasks, ROOT, runProps, VARIANTS, type Task } from "./lib/core.ts";

const exec = promisify(execFile);
const DIR = join(BENCH, "mutants");
const WORK = join(BENCH, ".work");
const LANGS = ["python", "typescript", "klar"] as const;
type LangId = (typeof LANGS)[number];
const COLUMNS = ["python", "python-props", "typescript", "typescript-props", "klar", "klar-fuzz"] as const;
type Column = (typeof COLUMNS)[number];
const langOf = (c: Column): LangId => (c.startsWith("python") ? "python" : c.startsWith("typescript") ? "typescript" : "klar");
const EXT: Record<LangId, string> = { python: "py", typescript: "ts", klar: "klar" };
type Edit = [string, string];
type Mutant = { id: string; task: string; class: string; note: string; edits: Record<LangId, Edit[] | null>; why?: Partial<Record<LangId, string>> };
type Outcome = "checks" | "tests" | "missed" | "n/a" | "invalid";

const tasks = loadTasks();
const taskOf = (id: string): Task => tasks.find((t) => t.id === id)!;
const baseCode = (task: string, l: LangId) => readFileSync(join(DIR, "logic-base", `${task}.${EXT[l]}`), "utf8");

function apply(code: string, edits: Edit[]): string | null {
  for (const [from, to] of edits) {
    if (code.split(from).length - 1 !== 1) return null;
    code = code.replace(from, to);
  }
  return code;
}

async function run(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<string> {
  try {
    await exec(cmd, args, { timeout: 180_000, maxBuffer: 10_000_000, env: { ...process.env, ...env } });
    return "";
  } catch (e) {
    return `${(e as { stdout?: string }).stdout ?? ""}${(e as { stderr?: string }).stderr ?? ""}`.trim() || String(e);
  }
}

/** Diagnostics without file name, line and column, so new ones can be told from those the base already has. */
function keys(errors: string): string[] {
  const out: string[] = [];
  for (const raw of errors.split("\n")) {
    const m = /^(?:\S+?:\d+(?::\d+)?:|\S+?\(\d+,\d+\):)\s+(.*)$/.exec(raw.trim());
    if (m) out.push(m[1]!.replace(/\s+/g, " "));
  }
  return out;
}
const baseStatic = new Map<string, string[]>(); // "<task>:<lang>" -> diagnostics of the base
function fresh(base: string[], now: string[]): string[] {
  const left = new Map<string, number>();
  for (const k of base) left.set(k, (left.get(k) ?? 0) + 1);
  return now.filter((k) => { const n = left.get(k) ?? 0; if (n > 0) { left.set(k, n - 1); return false; } return true; });
}

/** Does this column's check report a problem before the task's tests run? Returns the first problem line or "". */
async function check(col: Column, task: Task, code: string, isBase = false): Promise<string> {
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, `logic-${col}-`));
  const l = langOf(col);
  const file = join(dir, `solution.${EXT[l]}`);
  writeFileSync(file, code);
  try {
    if (l === "klar") {
      const out = await run(process.execPath, [join(ROOT, "compiler", "klarc.ts"), "check", file], col === "klar" ? { KLAR_NO_FUZZ: "1" } : {});
      return out.split("\n").find((x) => x.trim()) ?? "";
    }
    // static check first (the plain column); the -props column also runs the solution's properties
    const stat = l === "python"
      ? await run("python3", ["-m", "mypy", "--strict", "--no-error-summary", "--cache-dir", join(WORK, "mypy-cache"), file])
      : await run(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "--strict", "--noEmit", "--target", "es2023",
        "--lib", "es2023", "--module", "nodenext", "--moduleResolution", "nodenext", "--skipLibCheck", "--pretty", "false", file]);
    // only diagnostics the base does not have count (the base's property code may already have type remarks)
    const k = `${task.id}:${l}`;
    if (isBase) baseStatic.set(k, keys(stat));
    const extra = fresh(baseStatic.get(k) ?? [], keys(stat));
    if (extra.length > 0) return extra[0]!;
    if (!col.endsWith("-props")) return "";
    const v = VARIANTS.find((x) => x.id === `${l}-props`)!;
    const ev = await evaluate(v, task, { [`solution.${EXT[l]}`]: code });
    return ev.stage === "compile" ? (ev.errors.split("\n").find((x) => x.trim()) ?? "property failed") : "";
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const testCache = new Map<string, boolean>();
async function testsCatch(l: LangId, task: Task, code: string): Promise<boolean> {
  const key = `${l}:${task.id}:${createHash("sha1").update(code).digest("hex")}`;
  if (testCache.has(key)) return testCache.get(key)!;
  // plain variants: no properties, no fuzzing, so only the task's own tests decide
  const v = VARIANTS.find((x) => x.id === l)!;
  const prev = process.env.KLAR_NO_FUZZ;
  process.env.KLAR_NO_FUZZ = "1";
  let caught: boolean;
  try {
    const ev = await evaluate(v, task, { [`solution.${EXT[l]}`]: code });
    caught = ev.stage === "compile" || !allPassed(ev.publicReport) || !allPassed((await finalTests(v, task, ev.entry)).hidden);
  } finally {
    if (prev === undefined) delete process.env.KLAR_NO_FUZZ; else process.env.KLAR_NO_FUZZ = prev;
  }
  testCache.set(key, caught);
  return caught;
}

async function main(): Promise<void> {
  const ids = [...new Set(readdirSync(join(DIR, "logic-base")).map((f) => f.replace(/\.(py|ts|klar)$/, "")))].sort();
  // a base that fails its own checks or the task's tests cannot measure anything: its mutants count as n/a
  const broken = new Map<string, string>();
  for (const id of ids) {
    const task = taskOf(id);
    for (const col of COLUMNS) {
      const problem = await check(col, task, baseCode(id, langOf(col)), true);
      if (problem) { broken.set(`${id}:${col}`, `base fails this check: ${problem.slice(0, 120)}`); console.error(`BASE ${id} ${col}: ${problem.slice(0, 200)}`); }
    }
    for (const l of LANGS) {
      if (await testsCatch(l, task, baseCode(id, l))) {
        for (const col of COLUMNS) if (langOf(col) === l) broken.set(`${id}:${col}`, "base fails the task's tests");
        console.error(`BASE ${id} ${l}: tests fail`);
      }
    }
  }
  console.error(`bases checked: ${broken.size} task/column pair(s) excluded`);
  if (process.argv.includes("--base")) return;

  const mutants = JSON.parse(readFileSync(join(DIR, "logic-opus.json"), "utf8")) as Mutant[];
  type Row = { id: string; task: string; class: string; column: Column; outcome: Outcome; detail: string };
  const rows: Row[] = [];
  for (const m of mutants) {
    const task = taskOf(m.task);
    for (const col of COLUMNS) {
      const l = langOf(col);
      const edits = m.edits[l];
      const why = broken.get(`${m.task}:${col}`);
      if (why) { rows.push({ id: m.id, task: m.task, class: m.class, column: col, outcome: "n/a", detail: why }); continue; }
      if (!edits) { rows.push({ id: m.id, task: m.task, class: m.class, column: col, outcome: "n/a", detail: m.why?.[l] ?? "" }); continue; }
      const code = apply(baseCode(m.task, l), edits);
      if (code === null) { rows.push({ id: m.id, task: m.task, class: m.class, column: col, outcome: "invalid", detail: "find text not found exactly once" }); continue; }
      const problem = await check(col, task, code);
      const outcome: Outcome = problem ? "checks" : (await testsCatch(l, task, code)) ? "tests" : "missed";
      rows.push({ id: m.id, task: m.task, class: m.class, column: col, outcome, detail: problem.slice(0, 200) });
      console.error(`  ${m.id} ${col}: ${outcome}${problem ? " — " + problem.slice(0, 110) : ""}`);
    }
  }
  // a mutant the task's tests do not catch in a language may be equivalent (no behaviour change): count it apart
  const cell = (rs: Row[]) => {
    const n = rs.filter((r) => r.outcome !== "n/a" && r.outcome !== "invalid");
    const c = n.filter((r) => r.outcome === "checks").length;
    const t = n.filter((r) => r.outcome === "tests").length;
    const miss = n.filter((r) => r.outcome === "missed").length;
    return n.length ? `${c}/${n.length} (${Math.round((100 * c) / n.length)}%)${t ? ` · t ${t}` : ""}${miss ? ` · ✗ ${miss}` : ""}` : "–";
  };
  console.log("\nCaught by the solution's own checks before the task's tests / mutants · t = only the task's tests · ✗ = nobody\n");
  console.log(`| Class | ${COLUMNS.join(" | ")} |\n| --- | ${COLUMNS.map(() => "---").join(" | ")} |`);
  for (const cls of [...new Set(rows.map((r) => r.class))]) {
    console.log(`| ${cls} | ${COLUMNS.map((c) => cell(rows.filter((r) => r.class === cls && r.column === c))).join(" | ")} |`);
  }
  console.log(`| **all** | ${COLUMNS.map((c) => cell(rows.filter((r) => r.column === c))).join(" | ")} |`);
  const invalid = rows.filter((r) => r.outcome === "invalid");
  if (invalid.length) console.log(`\nNot applicable as written: ${[...new Set(invalid.map((r) => `${r.id} ${r.column}`))].join(", ")}`);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const out = join(BENCH, "results", `${stamp}-logic.jsonl`);
  writeFileSync(out, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`\nSaved: ${out}`);
}

await main();
