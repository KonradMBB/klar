// Planted bugs: the same mistake put into Python, TypeScript and Klar solutions of tasks 01-10.
// For each mutant: does the compiler catch it before anything runs (mypy --strict / tsc --strict / klarc),
// do the tests catch it (public + hidden), or nobody?
//   node bench/mutants.ts            run everything, print the table, save bench/results/<date>-mutants.jsonl
//   node bench/mutants.ts --base     only check that the base solutions are clean
// Base solutions: bench/mutants/base/<task>.<py|ts|klar>. Mutants: bench/mutants/mutants.json, each with
// find → replace edits per language; "null" for a language means the bug has no faithful version there.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { allPassed, BENCH, evaluate, finalTests, loadTasks, ROOT, VARIANTS, type Variant } from "./lib/core.ts";

const exec = promisify(execFile);
const DIR = join(BENCH, "mutants");
const LANGS = ["python", "typescript", "klar"] as const;
type LangId = (typeof LANGS)[number];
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
};

type Edit = [string, string];
type Mutant = { id: string; task: string; class: string; note: string; edits: Record<LangId, Edit[] | null>; why?: Partial<Record<LangId, string>> };
type Outcome = "compiler" | "examples" | "tests" | "missed" | "n/a";

const tasks = loadTasks();
const variant = (l: LangId): Variant => VARIANTS.find((v) => v.id === l)!;
const base = (task: string, l: LangId) => readFileSync(join(DIR, "base", `${task}.${EXT[l]}`), "utf8");

function apply(code: string, edits: Edit[], label: string): string {
  for (const [from, to] of edits) {
    const n = code.split(from).length - 1;
    if (n !== 1) throw new Error(`${label}: "${from}" occurs ${n} times (must be exactly once)`);
    code = code.replace(from, to);
  }
  return code;
}

const WORK = join(BENCH, ".work");
/** Static check only: errors (non-empty) or "" when clean. */
async function staticCheck(l: LangId, code: string): Promise<{ errors: string; examplesOnly: boolean }> {
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, "mutant-"));
  const file = join(dir, `solution.${EXT[l]}`);
  writeFileSync(file, code);
  try {
    if (l === "python") {
      await exec("python3", ["-m", "mypy", "--strict", "--no-error-summary", "--cache-dir", join(WORK, "mypy-cache"), file], { timeout: 120_000 });
    } else if (l === "typescript") {
      await exec(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "--strict", "--noEmit", "--target", "es2023",
        "--lib", "es2023", "--module", "nodenext", "--moduleResolution", "nodenext", "--skipLibCheck", "--pretty", "false", file], { timeout: 120_000 });
    } else {
      await exec(process.execPath, [join(ROOT, "compiler", "klarc.ts"), "check", file], { timeout: 60_000 });
    }
    return { errors: "", examplesOnly: false };
  } catch (e) {
    const out = `${(e as { stdout?: string }).stdout ?? ""}${(e as { stderr?: string }).stderr ?? ""}`.trim() || String(e);
    const lines = out.split("\n").filter((x) => x.trim());
    const examplesOnly = l === "klar" && lines.length > 0 && lines.every((x) => x.includes('"E-EXAMPLE-'));
    return { errors: out.replaceAll(dir + "/", ""), examplesOnly };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function testsCatch(l: LangId, task: string, code: string): Promise<boolean> {
  const t = tasks.find((x) => x.id === task)!;
  const v = variant(l);
  const ev = await evaluate(v, t, { [`solution.${EXT[l]}`]: code });
  if (ev.stage === "compile") return true; // klar: a runtime-free compile failure is already counted above
  if (!allPassed(ev.publicReport)) return true;
  const { hidden } = await finalTests(v, t, ev.entry);
  return !allPassed(hidden);
}

async function main(): Promise<void> {
  const taskIds = [...new Set(tasks.filter((t) => /^(0\d|10)-/.test(t.id)).map((t) => t.id))];
  // 1. base solutions must be clean and correct, or the measurement means nothing
  let baseOk = true;
  for (const task of taskIds) {
    for (const l of LANGS) {
      const code = base(task, l);
      const s = await staticCheck(l, code);
      const caught = await testsCatch(l, task, code);
      if (s.errors || caught) { baseOk = false; console.error(`BASE ${task} ${l}: ${s.errors ? "static: " + s.errors.slice(0, 300) : "tests fail"}`); }
    }
  }
  if (!baseOk) process.exit(1);
  console.error("base solutions: clean and correct");
  if (process.argv.includes("--base")) return;

  // 2. mutants
  const mutants = JSON.parse(readFileSync(join(DIR, "mutants.json"), "utf8")) as Mutant[];
  const results: { id: string; task: string; class: string; lang: LangId; outcome: Outcome; detail: string }[] = [];
  for (const m of mutants) {
    if (!CLASSES[m.class]) throw new Error(`${m.id}: unknown class ${m.class}`);
    for (const l of LANGS) {
      const edits = m.edits[l];
      if (edits === null) { results.push({ id: m.id, task: m.task, class: m.class, lang: l, outcome: "n/a", detail: m.why?.[l] ?? "" }); continue; }
      const code = apply(base(m.task, l), edits, `${m.id} ${l}`);
      const s = await staticCheck(l, code);
      let outcome: Outcome;
      if (s.errors && !s.examplesOnly) outcome = "compiler";
      else if (s.errors) outcome = "examples";
      else outcome = (await testsCatch(l, m.task, code)) ? "tests" : "missed";
      results.push({ id: m.id, task: m.task, class: m.class, lang: l, outcome, detail: s.errors.split("\n")[0]!.slice(0, 200) });
      console.error(`  ${m.id} ${l}: ${outcome}${s.errors ? " — " + s.errors.split("\n")[0]!.slice(0, 120) : ""}`);
    }
  }

  // 3. table
  const cell = (rows: typeof results) => {
    const n = rows.filter((r) => r.outcome !== "n/a");
    const c = n.filter((r) => r.outcome === "compiler").length;
    const ex = n.filter((r) => r.outcome === "examples").length;
    const t = n.filter((r) => r.outcome === "tests").length;
    const miss = n.filter((r) => r.outcome === "missed").length;
    return n.length === 0 ? "–" : `${c}/${n.length}${ex ? ` (+${ex} ex.)` : ""} · t ${t} · ✗ ${miss}`;
  };
  console.log("\nCaught before running (compiler) / mutants · caught only by tests · missed by both\n");
  console.log(`| Class | ${LANGS.join(" | ")} |\n| --- | ${LANGS.map(() => "---").join(" | ")} |`);
  for (const cls of Object.keys(CLASSES)) {
    const rows = results.filter((r) => r.class === cls);
    if (rows.length === 0) continue;
    console.log(`| ${cls}: ${CLASSES[cls]} | ${LANGS.map((l) => cell(rows.filter((r) => r.lang === l))).join(" | ")} |`);
  }
  console.log(`| **all** | ${LANGS.map((l) => cell(results.filter((r) => r.lang === l))).join(" | ")} |`);
  console.log("\n\"ex.\" = Klar only: caught by an `examples` block at compilation, not by the type checker.");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const out = join(BENCH, "results", `${stamp}-mutants.jsonl`);
  writeFileSync(out, results.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`\nSaved: ${out}`);
}

await main();
