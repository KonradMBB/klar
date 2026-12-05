const MIN_VALUE = 1;
const MAX_VALUE = 3999;

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type RomanSymbol = "I" | "V" | "X" | "L" | "C" | "D" | "M";
type RomanPart = { readonly numeral: string; readonly value: number };

// Largest first, including the six subtractive pairs, as the standard conversion uses them.
const ROMAN_PARTS: readonly RomanPart[] = Object.freeze([
  Object.freeze({ numeral: "M", value: 1000 }),
  Object.freeze({ numeral: "CM", value: 900 }),
  Object.freeze({ numeral: "D", value: 500 }),
  Object.freeze({ numeral: "CD", value: 400 }),
  Object.freeze({ numeral: "C", value: 100 }),
  Object.freeze({ numeral: "XC", value: 90 }),
  Object.freeze({ numeral: "L", value: 50 }),
  Object.freeze({ numeral: "XL", value: 40 }),
  Object.freeze({ numeral: "X", value: 10 }),
  Object.freeze({ numeral: "IX", value: 9 }),
  Object.freeze({ numeral: "V", value: 5 }),
  Object.freeze({ numeral: "IV", value: 4 }),
  Object.freeze({ numeral: "I", value: 1 }),
]);

function symbolValue(symbol: RomanSymbol): number {
  switch (symbol) {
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
    default: {
      const unreachable: never = symbol;
      return unreachable;
    }
  }
}

function toSymbol(character: string): RomanSymbol | null {
  switch (character) {
    case "I":
    case "V":
    case "X":
    case "L":
    case "C":
    case "D":
    case "M":
      return character;
    default:
      return null;
  }
}

// Standard conversion of a value in 1..3999 to its canonical numeral.
function intToRoman(number: number): string {
  const parts: string[] = [];
  let remaining = number;
  for (const part of ROMAN_PARTS) {
    while (remaining >= part.value) {
      parts.push(part.numeral);
      remaining -= part.value;
    }
  }
  return parts.join("");
}

// Lenient additive/subtractive reading; canonical form is checked afterwards by round trip.
function readValue(symbols: readonly RomanSymbol[]): number {
  let total = 0;
  for (let i = 0; i < symbols.length; i++) {
    const current = symbols[i];
    if (current === undefined) {
      continue;
    }
    const currentValue = symbolValue(current);
    const next = symbols[i + 1];
    if (next !== undefined && symbolValue(next) > currentValue) {
      total -= currentValue;
    } else {
      total += currentValue;
    }
  }
  return total;
}

/** Returns the integer value of a canonical Roman numeral (1 to 3999), or INVALID_NUMERAL. */
export function romanToInt(text: string): Result<number, "INVALID_NUMERAL"> {
  const symbols: RomanSymbol[] = [];
  for (const character of text) {
    const symbol = toSymbol(character);
    if (symbol === null) {
      return { ok: false, error: "INVALID_NUMERAL" };
    }
    symbols.push(symbol);
  }
  const value = readValue(symbols);
  if (value < MIN_VALUE || value > MAX_VALUE) {
    return { ok: false, error: "INVALID_NUMERAL" };
  }
  // Canonical means exactly the string the standard conversion would produce.
  if (intToRoman(value) !== text) {
    return { ok: false, error: "INVALID_NUMERAL" };
  }
  return { ok: true, value };
}
