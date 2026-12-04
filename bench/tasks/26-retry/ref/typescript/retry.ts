type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function fetchWithRetry(outcomes: readonly string[], max_attempts: number, base_ms: number, max_ms: number, budget_ms: number, sleep: (ms: number) => void): Result<number, "INVALID_CONFIG" | "FATAL" | "GAVE_UP"> {
  if (max_attempts < 1 || base_ms < 0 || max_ms < base_ms || budget_ms < 0) return { ok: false, error: "INVALID_CONFIG" };
  let slept = 0;
  for (let n = 1; ; n++) {
    const outcome = outcomes[n - 1] ?? "timeout";
    if (outcome === "ok") return { ok: true, value: n };
    if (outcome === "error") return { ok: false, error: "FATAL" };
    if (n === max_attempts) return { ok: false, error: "GAVE_UP" };
    const delay = Math.min(max_ms, base_ms * 2 ** (n - 1));
    if (slept + delay > budget_ms) return { ok: false, error: "GAVE_UP" };
    sleep(delay);
    slept += delay;
  }
}
