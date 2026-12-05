// The live loop: the model writes code, gets compiler and public-test feedback, fixes it.
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { allPassed, baseFiles, changedLineCount, evaluate, finalTests, guideText, projectReadme, requiredFiles, type Task, type TestReport, type Variant } from "./core.ts";
import type { AttemptResult } from "./table.ts";

export type LiveOptions = { model: string; effort: string; maxRounds: number };

const FEEDBACK_LIMIT = 4000;
const KLAR_EFFECT_NOTE: Record<string, string> = {
  $clock: "Clock.now() returns, call by call",
  $rng: "Random.int returns, call by call",
};

const EFFECT_MARKER = /^\$(root|clock|rng|sleep|print)$/;
const isEffectArg = (a: unknown) =>
  a !== null && typeof a === "object" && !Array.isArray(a) && Object.keys(a).length === 1 && EFFECT_MARKER.test(Object.keys(a)[0]!);

export function taskPrompt(variant: Variant, task: Task): string {
  const files = requiredFiles(task, variant);
  // Klar has no imports: a task with one required module is one file, named after the module
  const multi = task.modules !== null && !(variant.lang === "klar" && task.modules.length === 1);
  const examples = task.publicCases
    .map((c) => {
      const f = task.functions[c.fn ?? Object.keys(task.functions)[0]!]!;
      // Klar gets effects from its runtime: the test's clock, randomness, files and console are not arguments
      const args = variant.lang === "klar" ? c.args.filter((a) => !isEffectArg(a)) : c.args;
      let line = `- ${f[variant.lang]}(${args.map((a) => JSON.stringify(a)).join(", ")}) → ${JSON.stringify(c.expected)}`;
      if (variant.lang === "klar") {
        const fx = c.args.filter(isEffectArg).map((a) => Object.entries(a as object)[0]!).filter(([k]) => k === "$clock" || k === "$rng");
        for (const [k, v] of fx) line += `\n  ${KLAR_EFFECT_NOTE[k]}: ${JSON.stringify(v)}`;
      }
      if (c.files) line += `\n  files before: ${JSON.stringify(c.files)}`;
      if (c.expected_files) line += `\n  files after: ${JSON.stringify(c.expected_files)}`;
      if (c.expected_calls) line += `\n  calls: ${JSON.stringify(c.expected_calls)}`;
      return line;
    })
    .join("\n");
  const signatures = Object.values(task.functions)
    .map((f) => (multi ? `${variant.comment} in ${f.module}${variant.ext}\n` : "") + f.signature[variant.lang])
    .join("\n\n");
  const project = task.base !== null;
  const answer = project
    ? [
      `Answer with one fenced code block tagged \`${variant.fence}\` per file you change or add. The first line of each block must be \`${variant.comment} file: <name>\`. Send every such file complete. Files you do not send stay exactly as they are in the project above.`,
      "When you get compiler or test feedback, answer again with every file you change compared with the original project, complete.",
    ].join(" ")
    : multi
    ? [
      `Answer with one fenced code block tagged \`${variant.fence}\` per file. The first line of each block must be \`${variant.comment} file: <name>\`. Required files: ${files.join(", ")}. You may add more files.`,
      variant.lang === "python"
        ? "Import between your files with plain imports, for example `from " + task.modules![0] + " import name`."
        : "Import between your files with relative imports that end in `.js`, for example `import { name } from \"./" + task.modules![0] + ".js\";`.",
      "When you get compiler or test feedback, answer with all files again, complete.",
    ].join(" ")
    : "Answer with exactly one fenced code block tagged `" + variant.fence +
      "` that contains the complete file. When you get compiler or test feedback, answer with the complete corrected file.";
  const effectsExtra = variant.lang === "klar"
    ? "This task has effects. In Klar they are not parameters: declare them with `uses` and use the standard library. The task's `root` directory is the program's working directory (`root/logs` is `logs/`), `clock()` is `Clock.now()`, `rng(lo, hi)` is `Random.int(from: lo, to: hi)`, `sleep(ms)` is `Clock.sleep(ms)` and printing (`out`, `print`) is `Console.print(text)`. The tests below list the values the clock and random numbers return, and the calls they expect."
    : "This task has effects (files, time, randomness or printing). Use them only through the parameters and paths described above; this replaces the rule that the public function is pure.";
  // Explicit overrides of style-guide rules that a task cannot follow (every language gets the same).
  const extras: string[] = [];
  if (project) extras.push("Keep the existing project's file structure, conventions and style; where they differ from the style guide above (one file, result types, ...), the project wins.");
  else if (multi) extras.push("This task is split into several files, as required above; this replaces the one-file rule of the style guide.");
  if (task.effects) extras.push(effectsExtra);
  if (variant.props && variant.lang === "typescript") extras.push("For this run you may import `fast-check` (and only it) for the property tests; this replaces the no-imports rule.");
  if (variant.props && variant.lang === "python") extras.push("For this run you may import `hypothesis` (and only it, beyond the standard library) for the property tests.");
  if (task.nodeModules && variant.lang === "typescript") {
    extras.push("For this task you may import `node:fs` and `node:path` (and only those); this replaces the no-imports rule.");
  }
  const existing = project
    ? [
      "## Existing project",
      `You are changing an existing project. Its documentation and every source file (${variant.lang === "python" ? "Python" : "TypeScript"}) follow.`,
      projectReadme(task).replace(/^#/gm, "###"),
      ...Object.entries(baseFiles(task, variant)).map(([name, code]) =>
        "```" + variant.fence + "\n" + `${variant.comment} file: ${name}\n` + code.replace(/\n$/, "") + "\n```"),
      "## Change to make",
    ]
    : [];
  return [
    `# Task: ${task.title}`,
    ...existing,
    task.description,
    project ? "## Public functions after the change" : multi ? "## Public functions" : "## Signature",
    project ? "These public functions must exist after the change." : "Implement exactly these public functions. Define every type they use yourself.",
    "```" + variant.fence + "\n" + signatures + "\n```",
    ...extras,
    "## Public tests",
    project
      ? "Arguments and expected return values, as JSON, for the new behaviour. Hidden tests check more cases, and everything the project did before must keep working."
      : "Arguments and expected return values, as JSON. Hidden tests check more cases.",
    examples,
    "## Answer format",
    answer,
  ].join("\n\n");
}

/** Pull the solution files out of a model answer. Returns null when it has no code block. */
export function extractFiles(text: string, variant: Variant, task: Task): Record<string, string> | null {
  const blocks = [...text.matchAll(/```([\w+-]*)[^\n]*\n([\s\S]*?)```/g)];
  if (blocks.length === 0) return null;
  const oneFile = task.modules === null || (variant.lang === "klar" && task.modules.length === 1);
  if (oneFile) {
    const tags = variant.lang === "python" ? ["python", "py"] : variant.lang === "klar" ? ["klar", "rust"] : ["ts", "typescript"];
    const tagged = blocks.filter((b) => tags.includes((b[1] ?? "").toLowerCase()));
    return { [`${task.modules?.[0] ?? "solution"}${variant.ext}`]: (tagged.at(-1) ?? blocks.at(-1))![2] ?? "" };
  }
  const files: Record<string, string> = {};
  const header = new RegExp(`^\\s*(?:#|//)\\s*file:\\s*([\\w./-]+)\\s*$`);
  for (const b of blocks) {
    const body = b[2] ?? "";
    const firstLine = body.split("\n", 1)[0] ?? "";
    const m = header.exec(firstLine);
    if (m) files[m[1]!.replace(/^\.\//, "")] = body;
  }
  return files;
}

// Same estimate as the manual mode, so code size compares across modes and languages.
export const estTokens = (text: string): number => Math.ceil(text.length / 3);
export const codeTokens = (files: Record<string, string>): number =>
  Object.values(files).reduce((n, f) => n + estTokens(f), 0);

export function clip(text: string): string {
  return text.length > FEEDBACK_LIMIT ? text.slice(0, FEEDBACK_LIMIT) + "\n[...truncated]" : text;
}

export function testFeedback(r: TestReport): string {
  if (r.load_error !== undefined) return clip(`The code failed to load:\n${r.load_error}`);
  const lines = [`Compilation passed. Public tests: ${r.passed}/${r.total} passed. Failures:`];
  for (const f of r.failures) {
    const call = `${f.fn ?? "call"} with args ${JSON.stringify(f.args)}`;
    if (f.error !== undefined) lines.push(`- ${call}: error: ${f.error}`);
    else if (f.actual !== undefined) lines.push(`- ${call}: expected ${JSON.stringify(f.expected)}, got ${JSON.stringify(f.actual)}`);
    if (f.actual_files !== undefined) lines.push(`- ${call}: expected files ${JSON.stringify(f.expected_files)}, got ${JSON.stringify(f.actual_files)}`);
    if (f.actual_calls !== undefined) lines.push(`- ${call}: expected calls ${JSON.stringify(f.expected_calls)}, got ${JSON.stringify(f.actual_calls)}`);
  }
  return clip(lines.join("\n"));
}

let client: Anthropic | null = null;

export async function runLiveAttempt(
  variant: Variant,
  task: Task,
  run: number,
  opts: LiveOptions,
): Promise<AttemptResult> {
  client ??= new Anthropic();
  const guide = guideText(variant);
  const result: AttemptResult = {
    task: task.id, variant: variant.id, run, model: opts.model, rounds: 0, solved: false,
    compileFailRounds: 0, testFailRounds: 0, noCodeRounds: 0, hiddenPassed: 0,
    hiddenTotal: 0, inputTokens: 0, outputTokens: 0,
  };
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: taskPrompt(variant, task) }];
  let lastEntry: string | null = null;
  let lastFiles: Record<string, string> | null = null;
  result.promptTokens = 0;
  result.codeTokens = 0;
  result.fixTokens = 0;

  try {
    while (result.rounds < opts.maxRounds) {
      result.rounds++;
      // No server-side fallbacks on purpose: a different model would contaminate the measurement.
      const response = await client.messages.create({
        model: opts.model,
        max_tokens: 16000,
        system: [{ type: "text", text: guide, cache_control: { type: "ephemeral" } }],
        messages,
        output_config: { effort: opts.effort },
      } as Anthropic.MessageCreateParamsNonStreaming);
      const u = response.usage;
      const inTotal = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      result.inputTokens += inTotal;
      result.outputTokens += u.output_tokens;
      if (result.rounds === 1) result.promptTokens = inTotal;
      else result.fixTokens += inTotal + u.output_tokens;
      if (response.stop_reason === "refusal") {
        result.error = "refusal";
        break;
      }
      messages.push({ role: "assistant", content: response.content });

      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
      const code = extractFiles(text, variant, task);
      if (code === null) {
        result.noCodeRounds++;
        messages.push({ role: "user", content: "Your answer contained no fenced code block. Send the complete file." });
        continue;
      }
      result.codeTokens = codeTokens(code);
      const ev = await evaluate(variant, task, code);
      if (ev.stage === "compile") {
        result.compileFailRounds++;
        messages.push({ role: "user", content: clip(`Compilation failed:\n${ev.errors}`) });
        continue;
      }
      lastEntry = ev.entry;
      lastFiles = code;
      if (allPassed(ev.publicReport)) {
        result.solved = true;
        break;
      }
      result.testFailRounds++;
      messages.push({ role: "user", content: testFeedback(ev.publicReport) });
    }
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
  }

  // Hidden tests run once, on the last code that compiled.
  if (lastEntry !== null) {
    const { hidden, regression } = await finalTests(variant, task, lastEntry);
    result.hiddenPassed = hidden.passed;
    result.hiddenTotal = hidden.total;
    if (regression !== undefined) {
      result.regressionPassed = regression.passed;
      result.regressionTotal = regression.total;
    }
  } else {
    const cases = JSON.parse(readFileSync(join(task.dir, "cases.json"), "utf8"));
    result.hiddenTotal = cases.hidden.length;
    if (task.hasRegression) {
      result.regressionPassed = 0;
      result.regressionTotal = cases.regression.length;
    }
  }
  if (task.base !== null && lastFiles !== null) result.changedLines = changedLineCount(task, variant, lastFiles);
  return result;
}
