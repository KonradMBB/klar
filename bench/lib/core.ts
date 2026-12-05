// Tasks, variants and solution evaluation shared by run.ts, manual.ts and report.ts.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);

export const BENCH = dirname(dirname(fileURLToPath(import.meta.url)));
export const ROOT = dirname(BENCH);
const WORK = join(BENCH, ".work");
const TSC = join(ROOT, "node_modules", "typescript", "bin", "tsc");
const KLARC = join(ROOT, "compiler", "klarc.ts");
const TIMEOUT_MS = 20_000;

export type Lang = "python" | "typescript" | "klar";

export type Variant = {
  id: string;
  lang: Lang;
  guide: string; // path relative to bench/
  fence: string; // code block tag the model must use
  ext: string;
  comment: string; // line comment marker, used in "file:" headers
  tscFlags: string[]; // extra compiler flags (TypeScript variants only)
  appendix?: string; // extra guide text appended to the guide (path relative to bench/)
  props?: boolean; // Python/TS: run the solution's property tests (prop_*) in the compile step
  extra?: boolean; // not part of the default run (bench/run.ts without --variants)
};

// Path A (TS-strict) joins this list in stage 2. Klar (minimal transpiler, compiler/) covers tasks 01-10.
export const VARIANTS: Variant[] = [
  { id: "python", lang: "python", guide: "guides/python.md", fence: "python", ext: ".py", comment: "#", tscFlags: [] },
  { id: "typescript", lang: "typescript", guide: "guides/typescript.md", fence: "ts", ext: ".ts", comment: "//", tscFlags: [] },
  { id: "klar", lang: "klar", guide: "guides/klar.md", fence: "klar", ext: ".klar", comment: "//", tscFlags: [] },
  // contracts pilot (bench/SPEC-kontrakty.md): the same languages, asked to write checks of their own
  { id: "python-props", lang: "python", guide: "guides/python.md", appendix: "guides/props-python.md", fence: "python", ext: ".py", comment: "#", tscFlags: [], props: true, extra: true },
  { id: "typescript-props", lang: "typescript", guide: "guides/typescript.md", appendix: "guides/props-typescript.md", fence: "ts", ext: ".ts", comment: "//", tscFlags: [], props: true, extra: true },
  { id: "klar-contracts", lang: "klar", guide: "guides/klar.md", appendix: "guides/props-klar.md", fence: "klar", ext: ".klar", comment: "//", tscFlags: [], extra: true },
];

/** The text the model gets as its style guide. Klar: the core spec plus the benchmark appendix. */
export function guideText(variant: Variant): string {
  let guide = readFileSync(join(BENCH, variant.guide), "utf8");
  if (variant.lang === "klar") guide = `${readFileSync(join(ROOT, "spec", "klar-core.md"), "utf8").trimEnd()}\n\n${guide}`;
  if (variant.appendix) guide = `${guide.trimEnd()}\n\n${readFileSync(join(BENCH, variant.appendix), "utf8")}`;
  return guide;
}

/** Run the property tests of a compiled solution; "" when there are none or all pass, otherwise the failures. */
export async function runProps(variant: Variant, task: Task, entry: string): Promise<string> {
  const module = (task.modules ?? ["solution"])[0]!;
  const [cmd, args] = variant.lang === "python"
    ? ["python3", ["-I", join(BENCH, "runners", "props_py.py"), entry, module]]
    : [process.execPath, [join(BENCH, "runners", "props_ts.mjs"), entry, module]];
  try {
    const { stdout } = await exec(cmd, args as string[], { timeout: 120_000, maxBuffer: 10_000_000 });
    const r = JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}") as { failures?: { name: string; error: string }[] };
    return (r.failures ?? []).map((f) => `Property ${f.name} failed:\n${f.error}`).join("\n\n");
  } catch (err) {
    return `Property tests could not run: ${output(err).slice(0, 1500)}`;
  }
}

/** Klar exists only for tasks whose task.json has a Klar function name and signature. */
export function supports(task: Task, variant: Variant): boolean {
  return Object.values(task.functions).every((f) => f[variant.lang] !== undefined && f.signature[variant.lang] !== undefined);
}

export type PublicFunction = {
  module: string;
  python: string;
  typescript: string;
  klar?: string;
  signature: Partial<Record<Lang, string>>;
};

export type Case = {
  fn?: string;
  args: unknown[];
  expected: unknown;
  files?: Record<string, string>;
  expected_files?: Record<string, string>;
  expected_calls?: Record<string, unknown[]>;
};

export type Task = {
  id: string;
  dir: string;
  title: string;
  description: string;
  modules: string[] | null; // required files (without extension); null = one file named "solution"
  functions: Record<string, PublicFunction>; // the first one is the default for cases without "fn"
  nodeModules: boolean; // TypeScript may import node:fs / node:path
  effects: boolean; // the task reads files, a clock, randomness or prints (through its parameters)
  base: string | null; // existing project (bench/projects/<base>) the task changes; null = write from scratch
  publicCases: Case[];
  hasRegression: boolean; // cases.json has a "regression" group (old behaviour that must keep working)
};

export function loadTasks(): Task[] {
  const tasksDir = join(BENCH, "tasks");
  return readdirSync(tasksDir)
    .filter((name) => /^\d\d-/.test(name))
    .sort()
    .map((id) => {
      const dir = join(tasksDir, id);
      const meta = JSON.parse(readFileSync(join(dir, "task.json"), "utf8"));
      const cases = JSON.parse(readFileSync(join(dir, "cases.json"), "utf8"));
      // Tasks 01-10 use the original one-function, one-file format.
      const functions: Record<string, PublicFunction> = meta.functions ?? {
        main: { module: "solution", ...meta.function, signature: meta.signature },
      };
      return {
        id,
        dir,
        title: meta.title,
        description: readFileSync(join(dir, "task.md"), "utf8").trim(),
        modules: meta.files ?? null,
        functions,
        nodeModules: meta.node_modules === true,
        effects: meta.effects === true,
        base: meta.base ?? null,
        publicCases: cases.public,
        hasRegression: Array.isArray(cases.regression),
      };
    });
}

/** Base projects (bench/projects/<name>) as tasks whose reference is the project itself, for the offline check. */
export function loadProjects(): { task: Task; files: (v: Variant) => Record<string, string> }[] {
  const dir = join(BENCH, "projects");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort().map((name) => {
    const pdir = join(dir, name);
    const meta = JSON.parse(readFileSync(join(pdir, "task.json"), "utf8"));
    const cases = JSON.parse(readFileSync(join(pdir, "cases.json"), "utf8"));
    const task: Task = {
      id: `project:${name}`, dir: pdir, title: meta.title, description: "", modules: [], functions: meta.functions,
      nodeModules: false, effects: false, base: null, publicCases: cases.public, hasRegression: false,
    };
    const files = (v: Variant): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const f of readdirSync(join(pdir, v.lang))) if (f.endsWith(v.ext)) out[f] = readFileSync(join(pdir, v.lang, f), "utf8");
      return out;
    };
    return { task, files };
  });
}

/** Map of case "fn" keys to the module and function name for one language. */
function functionMap(task: Task, lang: Lang): Record<string, { module: string; function: string }> {
  const map: Record<string, { module: string; function: string }> = {};
  for (const [key, f] of Object.entries(task.functions)) map[key] = { module: f.module, function: f[lang] ?? "" };
  map[""] = map[Object.keys(task.functions)[0]!]!;
  return map;
}

/** The project a task changes, as it is before the change (README.md plus the code of one language). */
export function baseFiles(task: Task, variant: Variant): Record<string, string> {
  if (task.base === null) return {};
  const dir = join(BENCH, "projects", task.base, variant.lang);
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir).sort()) if (name.endsWith(variant.ext)) out[name] = readFileSync(join(dir, name), "utf8");
  return out;
}

export function projectReadme(task: Task): string {
  return task.base === null ? "" : readFileSync(join(BENCH, "projects", task.base, "README.md"), "utf8").trim();
}

/** Lines of `files` that are not in the base project (added or changed), via a longest common subsequence. */
export function changedLineCount(task: Task, variant: Variant, files: Record<string, string>): number {
  const base = baseFiles(task, variant);
  let n = 0;
  for (const [name, code] of Object.entries(files)) {
    const a = (base[name] ?? "").split("\n");
    const b = code.split("\n");
    if (base[name] === undefined) { n += b.length; continue; }
    const dp: number[] = new Array(b.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) {
      let prev = 0;
      for (let j = 1; j <= b.length; j++) {
        const tmp = dp[j]!;
        dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j]!, dp[j - 1]!);
        prev = tmp;
      }
    }
    n += b.length - dp[b.length]!;
  }
  return n;
}

export function requiredFiles(task: Task, variant: Variant): string[] {
  return (task.modules ?? ["solution"]).map((m) => m + variant.ext);
}

export type Failure = {
  fn?: string;
  args: unknown[];
  expected: unknown;
  actual?: unknown;
  error?: string;
  expected_files?: unknown;
  actual_files?: unknown;
  expected_calls?: unknown;
  actual_calls?: unknown;
};
export type TestReport = { passed: number; total: number; failures: Failure[]; load_error?: string };

export type Evaluation =
  | { stage: "compile"; errors: string; errorCount: number; autoFixes?: number }
  | { stage: "tests"; publicReport: TestReport; dir: string; entry: string; autoFixes?: number };

function output(err: unknown): string {
  const e = err as { stdout?: string; stderr?: string; message?: string; killed?: boolean };
  if (e.killed) return "Timed out.";
  return `${e.stdout ?? ""}${e.stderr ?? ""}`.trim() || String(e.message ?? err);
}

/** Compile (or syntax-check) the files, then run the public tests. Keys of `files` are file names. */
export async function evaluate(variant: Variant, task: Task, answer: Record<string, string>): Promise<Evaluation> {
  // A change to an existing project: the answer holds only the files it changes or adds.
  const files = { ...baseFiles(task, variant), ...answer };
  const missing = requiredFiles(task, variant).filter((f) => !(f in files));
  if (missing.length > 0) {
    return { stage: "compile", errors: `Missing file(s): ${missing.join(", ")}`, errorCount: missing.length };
  }
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, `${task.id}-${variant.id}-`));
  const paths = Object.entries(files).map(([name, code]) => {
    const path = join(dir, name);
    writeFileSync(path, code);
    return path;
  });

  let entry = dir;
  let autoFixes = 0;
  try {
    if (variant.lang === "python") {
      for (const p of paths) await exec("python3", ["-I", "-m", "py_compile", p], { timeout: TIMEOUT_MS });
    } else if (variant.lang === "klar") {
      // klarc prints one JSON object per error (examples included) and exits with code 1
      mkdirSync(join(dir, "out"));
      writeFileSync(join(dir, "out", "package.json"), '{ "type": "module" }\n');
      for (const p of paths) {
        // klar fmt first: the call rule (argument names) is fixed mechanically, like gofmt
        const { stdout } = await exec(process.execPath, [KLARC, "fix", p], { timeout: TIMEOUT_MS });
        autoFixes += (JSON.parse(stdout.trim() || "{}") as { applied?: number }).applied ?? 0;
        await exec(process.execPath, [KLARC, "build", p, join(dir, "out", basename(p, ".klar") + ".js")], { timeout: TIMEOUT_MS });
      }
      entry = join(dir, "out");
    } else {
      writeFileSync(join(dir, "package.json"), '{ "type": "module" }\n');
      await exec(
        process.execPath,
        [TSC, "--strict", "--target", "es2023", "--lib", "es2023", "--module", "nodenext",
          "--moduleResolution", "nodenext", "--skipLibCheck", "--pretty", "false",
          "--outDir", join(dir, "out"), "--rootDir", dir, ...variant.tscFlags, ...paths],
        { timeout: 60_000 },
      );
      entry = join(dir, "out");
    }
  } catch (err) {
    const errors = output(err).replaceAll(dir + "/", "").replace(/[^\s(]*\.work\/[^/]+\//g, "");
    const count = variant.lang === "python" ? 1
      : variant.lang === "klar" ? errors.split("\n").filter((l) => l.startsWith('{"code"')).length || 1
      : (errors.match(/error TS\d+/g) ?? []).length || 1;
    return { stage: "compile", errors, errorCount: count, ...(autoFixes ? { autoFixes } : {}) };
  }
  if (variant.props) {
    // the solution's own property tests run like a compiler check
    const failed = await runProps(variant, task, variant.lang === "python" ? dir : entry);
    if (failed) return { stage: "compile", errors: failed, errorCount: (failed.match(/^Property /gm) ?? []).length || 1 };
  }
  const publicReport = await runTests(variant, task, entry, "public");
  return { stage: "tests", publicReport, dir, entry, ...(autoFixes ? { autoFixes } : {}) };
}

export async function runTests(
  variant: Variant,
  task: Task,
  entry: string,
  which: "public" | "hidden" | "regression",
): Promise<TestReport> {
  const cases = join(task.dir, "cases.json");
  const fnMap = JSON.stringify(functionMap(task, variant.lang));
  const [cmd, args] = variant.lang === "python"
    ? ["python3", ["-I", join(BENCH, "runners", "run_py.py"), entry, cases, which, fnMap]]
    : [process.execPath, [join(BENCH, "runners", "run_ts.mjs"), entry, cases, which, fnMap]];
  try {
    const { stdout } = await exec(cmd, args as string[], { timeout: TIMEOUT_MS, maxBuffer: 10_000_000 });
    return JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}") as TestReport;
  } catch (err) {
    const total = (JSON.parse(readFileSync(cases, "utf8"))[which] as unknown[]).length;
    return { passed: 0, total, failures: [], load_error: output(err).slice(0, 2000) };
  }
}

/** Hidden tests, and the regression group when the task has one, on the final code. */
export async function finalTests(variant: Variant, task: Task, entry: string) {
  const hidden = await runTests(variant, task, entry, "hidden");
  const out: { hidden: TestReport; regression?: TestReport } = { hidden };
  if (task.hasRegression) out.regression = await runTests(variant, task, entry, "regression");
  return out;
}

export function allPassed(r: TestReport): boolean {
  return r.passed === r.total && r.load_error === undefined;
}

/** Reference solution files: tasks/<id>/ref<ext> (one file) or tasks/<id>/ref/<lang>/*. */
export function referenceFiles(task: Task, variant: Variant): Record<string, string> {
  const single = join(task.dir, `ref${variant.ext}`);
  if (existsSync(single)) return { [`solution${variant.ext}`]: readFileSync(single, "utf8") };
  const dir = join(task.dir, "ref", variant.lang);
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir)) if (name.endsWith(variant.ext)) out[name] = readFileSync(join(dir, name), "utf8");
  return out;
}
