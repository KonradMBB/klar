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
};

const pct = (a: number, b: number): string => (b === 0 ? "–" : `${Math.round((100 * a) / b)}%`);

export function summaryTable(results: AttemptResult[]): string {
  const rows = new Map<string, Row>();
  for (const r of results) {
    const row = rows.get(r.variant) ?? {
      variant: r.variant, attempts: 0, solved: 0, hiddenPassed: 0, hiddenTotal: 0,
      allHidden: 0, rounds: 0, compileFails: 0, runtimeFails: 0, tokens: 0,
    };
    row.attempts++;
    row.solved += r.solved ? 1 : 0;
    row.hiddenPassed += r.hiddenPassed;
    row.hiddenTotal += r.hiddenTotal;
    row.allHidden += r.hiddenTotal > 0 && r.hiddenPassed === r.hiddenTotal ? 1 : 0;
    row.rounds += r.rounds;
    row.compileFails += r.compileFailRounds;
    // Errors found only by running: failed public test rounds + a final answer that fails hidden tests.
    row.runtimeFails += r.testFailRounds + (r.hiddenPassed < r.hiddenTotal ? 1 : 0);
    row.tokens += r.inputTokens + r.outputTokens;
    rows.set(r.variant, row);
  }
  const header = [
    "Variant", "Attempts", "Solved (public)", "All hidden passed", "Hidden tests passed",
    "Avg rounds", "Errors caught before run", "Avg tokens / task",
  ];
  const lines = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`];
  for (const row of rows.values()) {
    lines.push(`| ${[
      row.variant,
      String(row.attempts),
      pct(row.solved, row.attempts),
      pct(row.allHidden, row.attempts),
      pct(row.hiddenPassed, row.hiddenTotal),
      (row.rounds / row.attempts).toFixed(2),
      pct(row.compileFails, row.compileFails + row.runtimeFails),
      Math.round(row.tokens / row.attempts).toLocaleString("en-US"),
    ].join(" | ")} |`);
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
      return `${hidden}/${total} hidden, ${rounds.toFixed(1)} rounds`;
    });
    lines.push(`| ${task} | ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
}

export const LEGEND = [
  "Solved (public): compiled and passed all public tests within the round limit.",
  "All hidden passed: share of attempts whose final code passed every hidden test.",
  "Errors caught before run: compiler-stopped rounds / (compiler-stopped + failed-test rounds + final hidden failures).",
  "Avg tokens / task: input (incl. cached) + output tokens per attempt.",
].join("\n");
