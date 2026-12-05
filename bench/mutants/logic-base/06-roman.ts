import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type RomanPair = { symbol: string; value: number };

const MAX_ROMAN = 3999;

// Largest first, subtractive pairs included, so greedy encoding gives the canonical form.
const ROMAN_PAIRS: readonly RomanPair[] = Object.freeze([
  { symbol: "M", value: 1000 },
  { symbol: "CM", value: 900 },
  { symbol: "D", value: 500 },
  { symbol: "CD", value: 400 },
  { symbol: "C", value: 100 },
  { symbol: "XC", value: 90 },
  { symbol: "L", value: 50 },
  { symbol: "XL", value: 40 },
  { symbol: "X", value: 10 },
  { symbol: "IX", value: 9 },
  { symbol: "V", value: 5 },
  { symbol: "IV", value: 4 },
  { symbol: "I", value: 1 },
]);

// Independent description of canonical numerals 1 to 3999, used only by the property tests.
const CANONICAL_PATTERN = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

function symbolValue(ch: string): number | null {
  switch (ch) {
    case "I":
      return 1;
    case "V":
      return 5;
    case "X":
      return 10;
    case "L":
      return 50;
    case "C":
      return 100;
    case "D":
      return 500;
    case "M":
      return 1000;
    default:
      return null;
  }
}

// Returns null for any character outside the seven symbols. Empty input gives 0.
function parseRoman(text: string): number | null {
  const values: number[] = [];
  for (const ch of text) {
    const value = symbolValue(ch);
    if (value === null) {
      return null;
    }
    values.push(value);
  }
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    const current = values[i];
    // A smaller symbol before a larger one is subtracted; the last symbol is never subtracted.
    const isSubtractive = i + 1 < values.length && current < values[i + 1];
    total += isSubtractive ? -current : current;
  }
  return total;
}

function toRoman(value: number): string {
  const parts: string[] = [];
  let rest = value;
  for (const pair of ROMAN_PAIRS) {
    while (rest >= pair.value) {
      parts.push(pair.symbol);
      rest -= pair.value;
    }
  }
  return parts.join("");
}

/** Returns the integer value of a canonical Roman numeral from 1 to 3999. */
export function romanToInt(text: string): Result<number, "INVALID_NUMERAL"> {
  const value = parseRoman(text);
  if (value === null || value < 1 || value > MAX_ROMAN) {
    return { ok: false, error: "INVALID_NUMERAL" };
  }
  // The canonical form of a value is unique, so the input is canonical exactly when
  // encoding its value gives the input back. This rejects "IIII", "VX", "IC" and similar.
  if (toRoman(value) !== text) {
    return { ok: false, error: "INVALID_NUMERAL" };
  }
  return { ok: true, value };
}

export function prop_encodeThenParseRoundTrips(): void {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: MAX_ROMAN }), (n) => {
      const parsed = romanToInt(toRoman(n));
      return parsed.ok && parsed.value === n;
    }),
  );
}

export function prop_acceptsExactlyCanonicalNumerals(): void {
  const letters = fc.constantFrom("I", "V", "X", "L", "C", "D", "M");
  fc.assert(
    fc.property(
      fc.array(letters, { maxLength: 12 }).map((chars) => chars.join("")),
      (text) => {
        const expected = text.length > 0 && CANONICAL_PATTERN.test(text);
        return romanToInt(text).ok === expected;
      },
    ),
  );
}
