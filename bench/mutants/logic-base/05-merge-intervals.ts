import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Interval = readonly [number, number];

function compareIntervals(a: Interval, b: Interval): number {
  if (a[0] !== b[0]) {
    return a[0] < b[0] ? -1 : 1;
  }
  if (a[1] !== b[1]) {
    return a[1] < b[1] ? -1 : 1;
  }
  return 0;
}

function hasReversedInterval(intervals: readonly Interval[]): boolean {
  for (const [start, end] of intervals) {
    if (start > end) {
      return true;
    }
  }
  return false;
}

/** Returns the merged intervals sorted by start; intervals that share a point are joined. */
export function mergeIntervals(
  intervals: readonly (readonly [number, number])[],
): Result<[number, number][], "INVALID_INTERVAL"> {
  if (hasReversedInterval(intervals)) {
    return { ok: false, error: "INVALID_INTERVAL" };
  }
  const sorted = [...intervals].sort(compareIntervals);
  const merged: [number, number][] = [];
  for (const [start, end] of sorted) {
    const lastIndex = merged.length - 1;
    // Touching intervals (start equal to the previous end) must merge too.
    if (lastIndex >= 0 && start <= merged[lastIndex][1]) {
      const previous = merged[lastIndex];
      merged[lastIndex] = [previous[0], Math.max(previous[1], end)];
    } else {
      merged.push([start, end]);
    }
  }
  return { ok: true, value: merged };
}

const MAX_COORD = 20;

function anyPairs(): fc.Arbitrary<[number, number][]> {
  return fc.array(
    fc.tuple(fc.integer({ min: 0, max: MAX_COORD }), fc.integer({ min: 0, max: MAX_COORD })),
    { maxLength: 8 },
  );
}

function validPairs(): fc.Arbitrary<[number, number][]> {
  return fc.array(
    fc
      .tuple(fc.integer({ min: 0, max: MAX_COORD }), fc.integer({ min: 0, max: MAX_COORD }))
      .filter(([start, end]) => start <= end),
    { maxLength: 8 },
  );
}

// Brute force: every integer point covered by some interval.
function pointsOf(intervals: readonly Interval[]): Set<number> {
  const points = new Set<number>();
  for (const [start, end] of intervals) {
    for (let point = start; point <= end; point += 1) {
      points.add(point);
    }
  }
  return points;
}

// Output must be sorted and disjoint with strict gaps, since touching pairs merge.
function isSortedWithGaps(merged: readonly Interval[]): boolean {
  for (let i = 1; i < merged.length; i += 1) {
    if (merged[i][0] <= merged[i - 1][1]) {
      return false;
    }
  }
  return true;
}

/** Property: the merged output covers exactly the same integer points as the input. */
export function prop_coversSamePoints(): void {
  fc.assert(
    fc.property(validPairs(), (intervals) => {
      const result = mergeIntervals(intervals);
      if (!result.ok) {
        return false;
      }
      const expected = pointsOf(intervals);
      const actual = pointsOf(result.value);
      return expected.size === actual.size && [...expected].every((point) => actual.has(point));
    }),
  );
}

/** Property: the merged output has valid pairs, sorted by start, with gaps between them. */
export function prop_outputSortedWithGaps(): void {
  fc.assert(
    fc.property(validPairs(), (intervals) => {
      const result = mergeIntervals(intervals);
      if (!result.ok) {
        return false;
      }
      const hasValidPairs = result.value.every(([start, end]) => start <= end);
      return hasValidPairs && isSortedWithGaps(result.value);
    }),
  );
}

/** Property: the error is returned exactly when some pair has start greater than end. */
export function prop_errorExactlyWhenReversed(): void {
  fc.assert(
    fc.property(anyPairs(), (intervals) => {
      const hasReversed = intervals.some(([start, end]) => start > end);
      const result = mergeIntervals(intervals);
      if (hasReversed) {
        return result.ok === false && result.error === "INVALID_INTERVAL";
      }
      return result.ok === true;
    }),
  );
}

/** Property: the result does not depend on the order of the input pairs. */
export function prop_orderIndependent(): void {
  fc.assert(
    fc.property(validPairs(), (intervals) => {
      const forward = JSON.stringify(mergeIntervals(intervals));
      const backward = JSON.stringify(mergeIntervals([...intervals].reverse()));
      return forward === backward;
    }),
  );
}

/** Property: the input array is left unchanged. */
export function prop_doesNotMutateInput(): void {
  fc.assert(
    fc.property(anyPairs(), (intervals) => {
      const before = JSON.stringify(intervals);
      mergeIntervals(intervals);
      return JSON.stringify(intervals) === before;
    }),
  );
}
