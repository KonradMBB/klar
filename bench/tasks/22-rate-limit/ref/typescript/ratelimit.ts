type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function allowRequests(clients: readonly string[], capacity: number, refill_ms: number, clock: () => number): Result<boolean[], "INVALID_CONFIG"> {
  if (capacity < 1 || refill_ms < 1) return { ok: false, error: "INVALID_CONFIG" };
  const buckets = new Map<string, { tokens: number; last: number }>();
  const out: boolean[] = [];
  for (const c of clients) {
    const t = clock();
    let b = buckets.get(c);
    if (b === undefined) {
      b = { tokens: capacity, last: t };
      buckets.set(c, b);
    } else {
      const gained = Math.floor((t - b.last) / refill_ms);
      if (gained > 0) {
        b.tokens = Math.min(capacity, b.tokens + gained);
        b.last += gained * refill_ms;
      }
      if (b.tokens === capacity) b.last = t;
    }
    if (b.tokens >= 1) {
      b.tokens--;
      out.push(true);
    } else out.push(false);
  }
  return { ok: true, value: out };
}
