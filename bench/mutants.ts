// Planted bugs: the same mistake put into Python, TypeScript and Klar solutions.
// For each mutant and each checker: does it catch the bug before anything runs, do the tests catch it, or nobody?
// Checkers (columns): python (mypy --strict), python-a (mypy, more flags + ruff), typescript (tsc --strict),
// typescript-a (tsc, more flags + ESLint strictTypeChecked), klar (klarc). Configs: bench/lint/.
//   node bench/mutants.ts [--set mine|opus]   run a mutant set, print the table, save bench/results/<date>-mutants-<set>.jsonl
//   node bench/mutants.ts --base              only check that every base solution is clean for all checkers and passes the tests
// Bases: bench/mutants/base/<task>.<py|ts|klar>. Mutants: bench/mutants/mutants.json (set "mine") and
// mutants-opus.json (set "opus"), each with find → replace edits per language; null = no faithful version there.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { allPassed, BENCH, evaluate, finalTests, loadTasks, ROOT, VARIANTS, type Task } from "./lib/core.ts";

const exec = promisify(execFile);
const DIR = join(BENCH, "mutants");
const LINT = join(BENCH, "lint");
const WORK = join(BENCH, ".work");
const LANGS = ["python", "typescript", "klar"] as const;
type LangId = (typeof LANGS)[number];
const COLUMNS = ["python", "python-a", "typescript", "typescript-a", "klar"] as const;
type Column = (typeof COLUMNS)[number];
const langOf = (c: Column): LangId => (c === "python-a" ? "python" : c === "typescript-a" ? "typescript" : c);
const EXT: Record<LangId, string> = { python: "py", typescript: "ts", klar: "klar" };
export const CLASSES: Record<string, string> = {
  field: "literówka w nazwie pola",
  type: "zły typ wartości",
  case: "pominięty przypadek",
  swap: "zamienione argumenty tego samego typu",
  none: "brak obsługi braku wartości",
  numeric: "liczby całkowite a dziesiętne",
  return: "brak return na ścieżce",
  arity: "zła liczba argumentów",
  effect: "ukryty efekt",
};

type Edit = [string, string];
type Mutant = { id: string; task: string; class: string; note: string; edits: Record<LangId, Edit[] | null>; why?: Partial<Record<LangId, string>> };
type Outcome = "compiler" | "examples" | "tests" | "missed" | "n/a" | "invalid";

const tasks = loadTasks();
const taskOf = (id: string): Task => tasks.find((t) => t.id === id)!;
const fileName = (task: Task, l: LangId) => `${task.modules?.[0] ?? "solution"}.${EXT[l]}`;
const baseCode = (task: string, l: LangId) => readFileSync(join(DIR, "base", `${task}.${EXT[l]}`), "utf8");

function apply(code: string, edits: Edit[]): string | null {
  for (const [from, to] of edits) {
    if (code.split(from).length - 1 !== 1) return null; // must occur exactly once
    code = code.replace(from, to);
  }
  return code;
}

async function run(cmd: string, args: string[], cwd?: string): Promise<string> {
  try {
    await exec(cmd, args, { timeout: 180_000, cwd, maxBuffer: 10_000_000 });
    return "";
  } catch (e) {
    const out = `${(e as { stdout?: string }).stdout ?? ""}${(e as { stderr?: string }).stderr ?? ""}`.trim();
    return out || String(e);
  }
}

/** Static check by one checker: "" when clean, otherwise the first error lines. */
async function staticCheck(col: Column, task: Task, code: string): Promise<{ errors: string; examplesOnly: boolean }> {
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, `mutant-${col}-`));
  const name = fileName(task, langOf(col));
  const file = join(dir, name);
  writeFileSync(file, code);
  let errors = "";
  try {
    const mypy = ["-m", "mypy", "--strict", "--no-error-summary", "--cache-dir", join(WORK, "mypy-cache")];
    if (col === "python") errors = await run("python3", [...mypy, file]);
    else if (col === "python-a") {
      errors = await run("python3", [...mypy, "--warn-unreachable", "--extra-checks", file]);
      if (!errors) errors = await run("ruff", ["check", "--config", join(LINT, "ruff.toml"), "--output-format", "concise", "--no-cache", file]);
    } else if (col === "typescript") {
      writeFileSync(join(dir, "package.json"), '{ "type": "module" }\n');
      errors = await run(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "--strict", "--noEmit", "--target", "es2023",
        "--lib", "es2023", "--module", "nodenext", "--moduleResolution", "nodenext", "--skipLibCheck", "--pretty", "false", file]);
    } else if (col === "typescript-a") {
      writeFileSync(join(dir, "package.json"), '{ "type": "module" }\n');
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
        extends: join(LINT, "tsconfig.base.json"), compilerOptions: { typeRoots: [join(ROOT, "node_modules", "@types")] }, files: [name],
      }));
      errors = await run(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "-p", "tsconfig.json", "--pretty", "false"], dir);
      if (!errors) errors = await run(process.execPath, [join(ROOT, "node_modules", "eslint", "bin", "eslint.js"), "--config", join(LINT, "eslint.config.mjs"), name], dir);
    } else {
      errors = await run(process.execPath, [join(ROOT, "compiler", "klarc.ts"), "check", file]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  errors = errors.replaceAll(dir + "/", "");
  const lines = errors.split("\n").filter((x) => x.trim());
  const examplesOnly = col === "klar" && lines.length > 0 && lines.every((x) => x.includes('"E-EXAMPLE-'));
  return { errors, examplesOnly };
}

const testCache = new Map<string, boolean>();
/** Do the public or hidden tests fail? Cached by code, so the -a columns reuse the plain ones. */
async function testsCatch(l: LangId, task: Task, code: string): Promise<boolean> {
  const key = `${l}:${task.id}:${createHash("sha1").update(code).digest("hex")}`;
  const hit = testCache.get(key);
  if (hit !== undefined) return hit;
  const v = VARIANTS.find((x) => x.id === l)!;
  const ev = await evaluate(v, task, { [fileName(task, l)]: code });
  let caught: boolean;
  if (ev.stage === "compile") caught = true;
  else if (!allPassed(ev.publicReport)) caught = true;
  else caught = !allPassed((await finalTests(v, task, ev.entry)).hidden);
  testCache.set(key, caught);
  return caught;
}

function baseTasks(): string[] {
  return [...new Set(readdirSync(join(DIR, "base")).map((f) => f.replace(/\.(py|ts|klar)$/, "")))].sort();
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const setName = args[args.indexOf("--set") + 1] && args.includes("--set") ? args[args.indexOf("--set") + 1]! : "mine";

  // 1. every base must be clean for every checker and pass the tests, or the measurement means nothing
  let baseOk = true;
  for (const id of baseTasks()) {
    const task = taskOf(id);
    for (const col of COLUMNS) {
      const code = baseCode(id, langOf(col));
      const s = await staticCheck(col, task, code);
      if (s.errors) { baseOk = false; console.error(`BASE ${id} ${col}: ${s.errors.split("\n").slice(0, 4).join(" | ")}`); }
    }
    for (const l of LANGS) if (await testsCatch(l, task, baseCode(id, l))) { baseOk = false; console.error(`BASE ${id} ${l}: tests fail`); }
  }
  if (!baseOk) process.exit(1);
  console.error("base solutions: clean for every checker and correct");
  if (args.includes("--base")) return;

  // 2. mutants
  const file = join(DIR, setName === "mine" ? "mutants.json" : `mutants-${setName}.json`);
  if (!existsSync(file)) throw new Error(`no mutant set ${file}`);
  const mutants = JSON.parse(readFileSync(file, "utf8")) as Mutant[];
  type Row = { id: string; task: string; class: string; column: Column; outcome: Outcome; detail: string };
  const results: Row[] = [];
  for (const m of mutants) {
    if (!CLASSES[m.class]) { console.error(`  ${m.id}: unknown class ${m.class}, skipped`); continue; }
    const task = taskOf(m.task);
    for (const col of COLUMNS) {
      const l = langOf(col);
      const edits = m.edits[l];
      if (edits === null || edits === undefined) { results.push({ id: m.id, task: m.task, class: m.class, column: col, outcome: "n/a", detail: m.why?.[l] ?? "" }); continue; }
      const code = apply(baseCode(m.task, l), edits);
      if (code === null) { results.push({ id: m.id, task: m.task, class: m.class, column: col, outcome: "invalid", detail: "a find text does not occur exactly once" }); continue; }
      const s = await staticCheck(col, task, code);
      let outcome: Outcome;
      if (s.errors && !s.examplesOnly) outcome = "compiler";
      else if (s.errors) outcome = "examples";
      else outcome = (await testsCatch(l, task, code)) ? "tests" : "missed";
      // the first line that says something (ESLint starts with a line holding only the file path)
      const first = s.errors.split("\n").map((x) => x.trim()).find((x) => x && !/^[\w./-]+\.(py|ts|klar)$/.test(x)) ?? "";
      results.push({ id: m.id, task: m.task, class: m.class, column: col, outcome, detail: first.slice(0, 200) });
      console.error(`  ${m.id} ${col}: ${outcome}${first ? " — " + first.slice(0, 110) : ""}`);
    }
  }

  // 3. table
  const cell = (rows: Row[]) => {
    const n = rows.filter((r) => r.outcome !== "n/a" && r.outcome !== "invalid");
    const c = n.filter((r) => r.outcome === "compiler").length;
    const ex = n.filter((r) => r.outcome === "examples").length;
    const t = n.filter((r) => r.outcome === "tests").length;
    const miss = n.filter((r) => r.outcome === "missed").length;
    return n.length === 0 ? "–" : `${c}/${n.length}${ex ? ` (+${ex} ex.)` : ""}${t ? ` · t ${t}` : ""}${miss ? ` · ✗ ${miss}` : ""}`;
  };
  console.log(`\nMutant set: ${setName}. Caught before running / mutants · t = caught only by tests · ✗ = missed by both\n`);
  console.log(`| Class | ${COLUMNS.join(" | ")} |\n| --- | ${COLUMNS.map(() => "---").join(" | ")} |`);
  for (const cls of Object.keys(CLASSES)) {
    const rows = results.filter((r) => r.class === cls);
    if (rows.length === 0) continue;
    console.log(`| ${cls}: ${CLASSES[cls]} | ${COLUMNS.map((c) => cell(rows.filter((r) => r.column === c))).join(" | ")} |`);
  }
  const pct = (c: Column) => {
    const n = results.filter((r) => r.column === c && r.outcome !== "n/a" && r.outcome !== "invalid");
    return n.length ? `${Math.round((100 * n.filter((r) => r.outcome === "compiler").length) / n.length)}%` : "–";
  };
  console.log(`| **all** | ${COLUMNS.map((c) => `${cell(results.filter((r) => r.column === c))} (${pct(c)})`).join(" | ")} |`);
  const invalid = results.filter((r) => r.outcome === "invalid");
  if (invalid.length) console.log(`\nNot applicable as written (find text not found exactly once): ${[...new Set(invalid.map((r) => `${r.id} ${r.column}`))].join(", ")}`);
  console.log("\n\"ex.\" = Klar only: caught by an `examples` block at compilation, not by the type or effect checker.");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const out = join(BENCH, "results", `${stamp}-mutants-${setName}.jsonl`);
  writeFileSync(out, results.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`\nSaved: ${out}`);
}

await main();
