type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Entry = { name: string; tickets: number };

export function drawWinners(entries: readonly Entry[], k: number, rng: (lo: number, hi: number) => number): Result<string[], "INVALID_TICKETS" | "DUPLICATE_NAME" | "INVALID_K"> {
  if (entries.some((e) => e.tickets < 1)) return { ok: false, error: "INVALID_TICKETS" };
  if (new Set(entries.map((e) => e.name)).size !== entries.length) return { ok: false, error: "DUPLICATE_NAME" };
  if (k < 0 || k > entries.length) return { ok: false, error: "INVALID_K" };
  const left = [...entries];
  const winners: string[] = [];
  for (let d = 0; d < k; d++) {
    const r = rng(1, left.reduce((s, e) => s + e.tickets, 0));
    let acc = 0;
    const i = left.findIndex((e) => (acc += e.tickets) >= r);
    winners.push(left[i]!.name);
    left.splice(i, 1);
  }
  return { ok: true, value: winners };
}
