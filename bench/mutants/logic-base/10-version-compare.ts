import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type VersionError = "INVALID_VERSION";

type Ordering = -1 | 0 | 1;

// Parts are strictly below one billion; larger parts are rejected as invalid.
const MAX_PART_VALUE = 999_999_999;

function parsePart(text: string): number | null {
  if (!/^(0|[1-9][0-9]*)$/.test(text)) {
    return null;
  }
  const value = Number(text);
  if (value > MAX_PART_VALUE) {
    return null;
  }
  return value;
}

function parseVersion(text: string): number[] | null {
  const parts: number[] = [];
  for (const piece of text.split(".")) {
    const value = parsePart(piece);
    if (value === null) {
      return null;
    }
    parts.push(value);
  }
  return parts;
}

// A missing part is padded with 0, so "1.2" and "1.2.0" compare equal.
function compareParts(left: readonly number[], right: readonly number[]): Ordering {
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const x = left[i] ?? 0;
    const y = right[i] ?? 0;
    if (x < y) {
      return -1;
    }
    if (x > y) {
      return 1;
    }
  }
  return 0;
}

/** Returns -1, 0 or 1 comparing two dotted versions, or INVALID_VERSION for malformed input. */
export function compareVersions(a: string, b: string): Result<Ordering, VersionError> {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (left === null || right === null) {
    return { ok: false, error: "INVALID_VERSION" };
  }
  return { ok: true, value: compareParts(left, right) };
}

function orderingOf(a: string, b: string): Ordering | null {
  const result = compareVersions(a, b);
  if (!result.ok) {
    return null;
  }
  return result.value;
}

function versionArbitrary(): fc.Arbitrary<string> {
  const part: fc.Arbitrary<string> = fc
    .integer({ min: 0, max: MAX_PART_VALUE })
    .map((n: number): string => String(n));
  return fc
    .array(part, { minLength: 1, maxLength: 4 })
    .map((parts: string[]): string => parts.join("."));
}

export function prop_comparisonIsReflexive(): void {
  fc.assert(
    fc.property(versionArbitrary(), (v: string): boolean => orderingOf(v, v) === 0),
  );
}

export function prop_comparisonIsAntisymmetric(): void {
  fc.assert(
    fc.property(
      versionArbitrary(),
      versionArbitrary(),
      (a: string, b: string): boolean => {
        const forward = orderingOf(a, b);
        const backward = orderingOf(b, a);
        if (forward === null || backward === null) {
          return false;
        }
        return forward === -backward;
      },
    ),
  );
}

export function prop_trailingZeroPartsAreIgnored(): void {
  fc.assert(
    fc.property(
      versionArbitrary(),
      (v: string): boolean =>
        orderingOf(v, `${v}.0`) === 0 && orderingOf(v, `${v}.0.0`) === 0,
    ),
  );
}

export function prop_orderIsTransitive(): void {
  fc.assert(
    fc.property(
      versionArbitrary(),
      versionArbitrary(),
      versionArbitrary(),
      (a: string, b: string, c: string): boolean => {
        const ab = orderingOf(a, b);
        const bc = orderingOf(b, c);
        const ac = orderingOf(a, c);
        if (ab === null || bc === null || ac === null) {
          return false;
        }
        if (ab > 0 || bc > 0) {
          return true;
        }
        return ac <= 0;
      },
    ),
  );
}

export function prop_malformedVersionsAreRejected(): void {
  fc.assert(
    fc.property(
      versionArbitrary(),
      (v: string): boolean => {
        const malformed = [`${v}.`, `0${v}`, `${v} `];
        return malformed.every((text: string): boolean => orderingOf(v, text) === null);
      },
    ),
  );
}

export function prop_singlePartMatchesNumbers(): void {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: MAX_PART_VALUE }),
      fc.integer({ min: 0, max: MAX_PART_VALUE }),
      (x: number, y: number): boolean => orderingOf(String(x), String(y)) === Math.sign(x - y),
    ),
  );
}
