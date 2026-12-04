type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
const TABLE: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

export function romanToInt(text: string): Result<number, "INVALID_NUMERAL"> {
  // Try every value: the canonical form is unique, so a lookup table is exact.
  for (let n = 1; n <= 3999; n++) {
    let rest = n;
    let s = "";
    for (const [v, sym] of TABLE) {
      while (rest >= v) {
        s += sym;
        rest -= v;
      }
    }
    if (s === text) return { ok: true, value: n };
  }
  return { ok: false, error: "INVALID_NUMERAL" };
}
