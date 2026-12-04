// Tasks, variants and solution evaluation shared by run.ts, manual.ts and report.ts.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);

export const BENCH = dirname(dirname(fileURLToPath(import.meta.url)));
export const ROOT = dirname(BENCH);
const WORK = join(BENCH, ".work");
const TSC = join(ROOT, "node_modules", "typescript", "bin", "tsc");
const TIMEOUT_MS = 20_000;

export type Lang = "python" | "typescript";

export type Variant = {
  id: string;
  lang: Lang;
  guide: string; // path relative to bench/
  fence: string; // code block tag the model must use
  ext: string;
  comment: string; // line comment marker, used in "file:" headers
  tscFlags: string[]; // extra compiler flags (TypeScript variants only)
};

// Path A (TS-strict) and Klar join this list in stages 2 and 4.
export const VARIANTS: Variant[] = [
  { id: "python", lang: "python", guide: "guides/python.md", fence: "python", ext: ".py", comment: "#", tscFlags: [] },
  { id: "typescript", lang: "typescript", guide: "guides/typescript.md", fence: "ts", ext: ".ts", comment: "//", tscFlags: [] },
];

export type PublicFunction = {
  module: string;
  python: string;
  typescript: string;
  signature: Record<Lang, string>;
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
  publicCases: Case[];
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
        publicCases: cases.public,
      };
    });
}

/** Map of case "fn" keys to the module and function name for one language. */
function functionMap(task: Task, lang: Lang): Record<string, { module: string; function: string }> {
  const map: Record<string, { module: string; function: string }> = {};
  for (const [key, f] of Object.entries(task.functions)) map[key] = { module: f.module, function: f[lang] };
  map[""] = map[Object.keys(task.functions)[0]!]!;
  return map;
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
  | { stage: "compile"; errors: string; errorCount: number }
  | { stage: "tests"; publicReport: TestReport; dir: string; entry: string };

function output(err: unknown): string {
  const e = err as { stdout?: string; stderr?: string; message?: string; killed?: boolean };
  if (e.killed) return "Timed out.";
  return `${e.stdout ?? ""}${e.stderr ?? ""}`.trim() || String(e.message ?? err);
}

/** Compile (or syntax-check) the files, then run the public tests. Keys of `files` are file names. */
export async function evaluate(variant: Variant, task: Task, files: Record<string, string>): Promise<Evaluation> {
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
  try {
    if (variant.lang === "python") {
      for (const p of paths) await exec("python3", ["-I", "-m", "py_compile", p], { timeout: TIMEOUT_MS });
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
    const count = variant.lang === "python" ? 1 : (errors.match(/error TS\d+/g) ?? []).length || 1;
    return { stage: "compile", errors, errorCount: count };
  }
  const publicReport = await runTests(variant, task, entry, "public");
  return { stage: "tests", publicReport, dir, entry };
}

export async function runTests(
  variant: Variant,
  task: Task,
  entry: string,
  which: "public" | "hidden",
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
