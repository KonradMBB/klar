type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Interval = readonly [number, number];

function compareIntervals(a: Interval, b: Interval): number {
  if (a[0] !== b[0]) {
    return a[0] - b[0];
  }
  return a[1] - b[1];
}

/** Returns the merged closed intervals sorted by start, or INVALID_INTERVAL. */
export function mergeIntervals(
  intervals: readonly (readonly [number, number])[],
): Result<[number, number][], "INVALID_INTERVAL"> {
  for (const [start, end] of intervals) {
    if (start > end) {
      return { ok: false, error: "INVALID_INTERVAL" };
    }
  }
  const sorted = [...intervals].sort(compareIntervals);
  const merged: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    // Closed ranges sharing a single point (end === start) also merge.
    if (last !== undefined && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return { ok: true, value: merged };
}
