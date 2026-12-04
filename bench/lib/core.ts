// Tasks, variants and solution evaluation shared by run.ts and report.ts.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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
  tscFlags: string[]; // extra compiler flags (TypeScript variants only)
};

// Path A (TS-strict) and Klar join this list in stages 2 and 4.
export const VARIANTS: Variant[] = [
  { id: "python", lang: "python", guide: "guides/python.md", fence: "python", ext: ".py", tscFlags: [] },
  { id: "typescript", lang: "typescript", guide: "guides/typescript.md", fence: "ts", ext: ".ts", tscFlags: [] },
];

export type Task = {
  id: string;
  dir: string;
  title: string;
  description: string;
  fn: Record<Lang, string>;
  signature: Record<Lang, string>;
  publicCases: { args: unknown[]; expected: unknown }[];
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
      return {
        id,
        dir,
        title: meta.title,
        description: readFileSync(join(dir, "task.md"), "utf8").trim(),
        fn: meta.function,
        signature: meta.signature,
        publicCases: cases.public,
      };
    });
}

export type Failure = { args: unknown[]; expected: unknown; actual?: unknown; error?: string };
export type TestReport = { passed: number; total: number; failures: Failure[]; load_error?: string };

export type Evaluation =
  | { stage: "compile"; errors: string; errorCount: number }
  | { stage: "tests"; publicReport: TestReport; dir: string; entry: string };

function output(err: unknown): string {
  const e = err as { stdout?: string; stderr?: string; message?: string; killed?: boolean };
  if (e.killed) return "Timed out.";
  return `${e.stdout ?? ""}${e.stderr ?? ""}`.trim() || String(e.message ?? err);
}

/** Compile (or syntax-check) the code, then run the public tests. */
export async function evaluate(variant: Variant, task: Task, code: string): Promise<Evaluation> {
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, `${task.id}-${variant.id}-`));
  const file = join(dir, `solution${variant.ext}`);
  writeFileSync(file, code);

  let entry = file;
  try {
    if (variant.lang === "python") {
      await exec("python3", ["-I", "-m", "py_compile", file], { timeout: TIMEOUT_MS });
    } else {
      writeFileSync(join(dir, "package.json"), '{ "type": "module" }\n');
      await exec(
        process.execPath,
        [TSC, "--strict", "--target", "es2023", "--lib", "es2023", "--module", "es2022",
          "--skipLibCheck", "--pretty", "false", "--outDir", join(dir, "out"),
          ...variant.tscFlags, file],
        { timeout: 60_000 },
      );
      entry = join(dir, "out", "solution.js");
    }
  } catch (err) {
    const errors = output(err);
    const count = variant.lang === "python" ? 1 : (errors.match(/error TS\d+/g) ?? []).length || 1;
    return { stage: "compile", errors: errors.replace(/[^\s(]*solution\.(ts|py)/g, "solution.$1"), errorCount: count };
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
  const [cmd, args] = variant.lang === "python"
    ? ["python3", ["-I", join(BENCH, "runners", "run_py.py"), entry, cases, which, task.fn.python]]
    : [process.execPath, [join(BENCH, "runners", "run_ts.mjs"), entry, cases, which, task.fn.typescript]];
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
