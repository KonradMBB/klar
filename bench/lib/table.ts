// One result per attempt (task × variant × run) and the summary table.

export type AttemptResult = {
  task: string;
  variant: string;
  run: number;
  model: string; // "reference" for the offline mode
  rounds: number; // model answers used (1..maxRounds)
  solved: boolean; // compiled and passed all public tests
  compileFailRounds: number; // rounds stopped by the compiler (errors caught before running)
  testFailRounds: number; // rounds that compiled but failed public tests (errors found by running)
  noCodeRounds: number; // answers without a code block
  hiddenPassed: number;
  hiddenTotal: number;
  inputTokens: number; // includes cached input
  outputTokens: number;
  promptTokens?: number; // first request: style guide + task (manual mode: estimate)
  codeTokens?: number; // final code files, estimate (chars / 3) in both modes
  fixTokens?: number; // input + output tokens of rounds 2..n (fix rounds)
  solverTokens?: number; // manual mode: tokens the subagent reported (includes Claude Code overhead)
  solverMs?: number; // manual mode: subagent wall time
  regressionPassed?: number; // tasks that change a project: old behaviour that still works
  regressionTotal?: number;
  changedLines?: number; // tasks that change a project: lines of the final answer not in the base project
  error?: string; // API error, refusal, ...
  hiddenFailures?: unknown[]; // first failing hidden cases, for reviewing results
};

type Row = {
  variant: string;
  attempts: number;
  solved: number;
  hiddenPassed: number;
  hiddenTotal: number;
  allHidden: number;
  rounds: number;
  compileFails: number;
  runtimeFails: number;
  tokens: number;
  prompt: number;
  code: number;
  fix: number;
  breakdownRuns: number; // attempts that carry the token breakdown (older result files do not)
  solverTokens: number;
  solverMs: number;
  solverRuns: number;
  regressionPassed: number;
  regressionTotal: number;
  regressionBroken: number; // attempts that broke at least one regression test
  regressionRuns: number;
  changed: number;
  changedRuns: number;
};

const pct = (a: number, b: number): string => (b === 0 ? "–" : `${Math.round((100 * a) / b)}%`);

export function summaryTable(results: AttemptResult[]): string {
  const rows = new Map<string, Row>();
  for (const r of results) {
    const row = rows.get(r.variant) ?? {
      variant: r.variant, attempts: 0, solved: 0, hiddenPassed: 0, hiddenTotal: 0,
      allHidden: 0, rounds: 0, compileFails: 0, runtimeFails: 0, tokens: 0,
      prompt: 0, code: 0, fix: 0, breakdownRuns: 0, solverTokens: 0, solverMs: 0, solverRuns: 0,
      regressionPassed: 0, regressionTotal: 0, regressionBroken: 0, regressionRuns: 0, changed: 0, changedRuns: 0,
    };
    row.attempts++;
    row.solved += r.solved ? 1 : 0;
    row.hiddenPassed += r.hiddenPassed;
    row.hiddenTotal += r.hiddenTotal;
    row.allHidden += r.hiddenTotal > 0 && r.hiddenPassed === r.hiddenTotal ? 1 : 0;
    row.rounds += r.rounds;
    row.compileFails += r.compileFailRounds;
    // Errors found only by running: failed public test rounds + a final answer that fails hidden tests.
    row.runtimeFails += r.testFailRounds + (r.hiddenPassed < r.hiddenTotal || (r.regressionPassed ?? 0) < (r.regressionTotal ?? 0) ? 1 : 0);
    row.tokens += r.inputTokens + r.outputTokens;
    if (r.promptTokens !== undefined) row.breakdownRuns++;
    row.prompt += r.promptTokens ?? 0;
    row.code += r.codeTokens ?? 0;
    row.fix += r.fixTokens ?? 0;
    if (r.regressionTotal !== undefined) {
      row.regressionPassed += r.regressionPassed ?? 0;
      row.regressionTotal += r.regressionTotal;
      row.regressionBroken += (r.regressionPassed ?? 0) < r.regressionTotal ? 1 : 0;
      row.regressionRuns++;
    }
    if (r.changedLines !== undefined) {
      row.changed += r.changedLines;
      row.changedRuns++;
    }
    if (r.solverTokens !== undefined) {
      row.solverTokens += r.solverTokens;
      row.solverMs += r.solverMs ?? 0;
      row.solverRuns++;
    }
    rows.set(r.variant, row);
  }
  const header = [
    "Variant", "Attempts", "Solved (public)", "All hidden passed", "Hidden tests passed",
    "Avg rounds", "Errors caught before run", "Avg tokens / task",
    "Prompt tokens", "Code tokens", "Fix-round tokens",
  ];
  const solver = [...rows.values()].some((r) => r.solverRuns > 0);
  if (solver) header.push("Solver tokens (CC)", "Solver time");
  const project = [...rows.values()].some((r) => r.regressionTotal > 0);
  if (project) header.push("Regression tests passed", "Attempts that broke old behaviour", "Avg changed lines");
  const lines = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`];
  const avg = (n: number, d: number): string => (d === 0 ? "–" : Math.round(n / d).toLocaleString("en-US"));
  for (const row of rows.values()) {
    const cells = [
      row.variant,
      String(row.attempts),
      pct(row.solved, row.attempts),
      pct(row.allHidden, row.attempts),
      pct(row.hiddenPassed, row.hiddenTotal),
      (row.rounds / row.attempts).toFixed(2),
      pct(row.compileFails, row.compileFails + row.runtimeFails),
      avg(row.tokens, row.attempts),
      avg(row.prompt, row.breakdownRuns),
      avg(row.code, row.breakdownRuns),
      avg(row.fix, row.breakdownRuns),
    ];
    if (solver) {
      cells.push(avg(row.solverTokens, row.solverRuns));
      cells.push(row.solverRuns === 0 ? "–" : `${(row.solverMs / row.solverRuns / 1000).toFixed(0)} s`);
    }
    if (project) {
      cells.push(pct(row.regressionPassed, row.regressionTotal));
      cells.push(`${row.regressionBroken}/${row.regressionRuns}`);
      cells.push(avg(row.changed, row.changedRuns));
    }
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

export function perTaskTable(results: AttemptResult[]): string {
  const variants = [...new Set(results.map((r) => r.variant))];
  const tasks = [...new Set(results.map((r) => r.task))].sort();
  const lines = [
    `| Task | ${variants.join(" | ")} |`,
    `| --- | ${variants.map(() => "---").join(" | ")} |`,
  ];
  for (const task of tasks) {
    const cells = variants.map((v) => {
      const rs = results.filter((r) => r.task === task && r.variant === v);
      const hidden = rs.reduce((s, r) => s + r.hiddenPassed, 0);
      const total = rs.reduce((s, r) => s + r.hiddenTotal, 0);
      const rounds = rs.reduce((s, r) => s + r.rounds, 0) / Math.max(rs.length, 1);
      const regTotal = rs.reduce((s, r) => s + (r.regressionTotal ?? 0), 0);
      const reg = regTotal > 0 ? `, ${rs.reduce((s, r) => s + (r.regressionPassed ?? 0), 0)}/${regTotal} regression` : "";
      return `${hidden}/${total} hidden${reg}, ${rounds.toFixed(1)} rounds`;
    });
    lines.push(`| ${task} | ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

export const LEGEND = [
  "Solved (public): compiled and passed all public tests within the round limit.",
  "All hidden passed: share of attempts whose final code passed every hidden test.",
  "Errors caught before run: compiler-stopped rounds / (compiler-stopped + failed-test rounds + final hidden failures).",
  "Avg tokens / task: input (incl. cached) + output tokens per attempt (the whole conversation, all rounds).",
  "Prompt tokens: the first request (style guide + task). Code tokens: final code, estimated as characters / 3.",
  "Fix-round tokens: input + output of rounds 2..n. Manual mode estimates every token count as characters / 3.",
  "Regression tests (tasks that change a project): old behaviour that must keep working; a broken one also counts as an error found only by running.",
  "Avg changed lines: lines of the final answer that are not in the base project.",
  "Solver tokens / time (manual mode only): what the subagent reported, incl. the fixed Claude Code overhead.",
].join("\n");
