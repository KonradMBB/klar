type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function mergeIntervals(intervals: readonly (readonly [number, number])[]): Result<[number, number][], "INVALID_INTERVAL"> {
  if (intervals.some(([s, e]) => s > e)) return { ok: false, error: "INVALID_INTERVAL" };
  const sorted = [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: [number, number][] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return { ok: true, value: out };
}
