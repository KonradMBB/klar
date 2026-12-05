// One part: "0" or a digit string without leading zero, at most 9 digits (below one billion).
const PART_PATTERN = /^(0|[1-9][0-9]{0,8})$/;

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Comparison = -1 | 0 | 1;

function parseVersion(text: string): number[] | null {
  const parts = text.split(".");
  const numbers: number[] = [];
  for (const part of parts) {
    if (!PART_PATTERN.test(part)) {
      return null;
    }
    numbers.push(Number(part));
  }
  return numbers;
}

/** Returns -1, 0 or 1 as version a is lower than, equal to or higher than version b. */
export function compareVersions(a: string, b: string): Result<Comparison, "INVALID_VERSION"> {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (left === null || right === null) {
    return { ok: false, error: "INVALID_VERSION" };
  }
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index++) {
    // A missing part counts as 0.
    const leftPart = left[index] ?? 0;
    const rightPart = right[index] ?? 0;
    if (leftPart < rightPart) {
      return { ok: true, value: -1 };
    }
    if (leftPart > rightPart) {
      return { ok: true, value: 1 };
    }
  }
  return { ok: true, value: 0 };
}
