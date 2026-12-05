import fc from "fast-check";

const MIN_DIGITS = 12;
const MAX_DIGITS = 19;
const ZERO_CODE = 48;
const DIGIT_CHARS: readonly string[] = Object.freeze("0123456789".split(""));

/** Returns the input without spaces, or null if any other character remains. */
function digitsOnly(number: string): string | null {
  const digits = number.split(" ").join("");
  if (!/^[0-9]+$/.test(digits)) {
    return null;
  }
  return digits;
}

/** Sums the digits from the right, doubling every second one and subtracting 9 from results above 9. */
function luhnSum(digits: string): number {
  let sum = 0;
  for (let fromRight = 0; fromRight < digits.length; fromRight += 1) {
    const index = digits.length - 1 - fromRight;
    const digit = digits.charCodeAt(index) - ZERO_CODE;
    if (fromRight % 2 === 0) {
      sum += digit;
    } else {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    }
  }
  return sum;
}

/** Slower reference: doubles by writing the product out and summing its characters. */
function referenceDigitSum(digits: string): number {
  let total = 0;
  for (let index = 0; index < digits.length; index += 1) {
    const digit = Number(digits.charAt(digits.length - 1 - index));
    if (index % 2 === 0) {
      total += digit;
    } else {
      for (const part of String(digit * 2).split("")) {
        total += Number(part);
      }
    }
  }
  return total;
}

/** Returns true for 12 to 19 digits (spaces ignored) that pass the Luhn check. */
export function isValidCard(number: string): boolean {
  const digits = digitsOnly(number);
  if (digits === null) {
    return false;
  }
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) {
    return false;
  }
  return luhnSum(digits) % 10 === 0;
}

export function prop_matchesReferenceSum(): void {
  fc.assert(
    fc.property(fc.stringMatching(/^[0-9]{12,19}$/), (digits: string): boolean => {
      return isValidCard(digits) === (referenceDigitSum(digits) % 10 === 0);
    }),
  );
}

export function prop_exactlyOneCheckDigit(): void {
  fc.assert(
    fc.property(fc.stringMatching(/^[0-9]{11,18}$/), (payload: string): boolean => {
      const valid = DIGIT_CHARS.filter((check: string): boolean => isValidCard(payload + check));
      return valid.length === 1;
    }),
  );
}

export function prop_spacesDoNotChangeResult(): void {
  fc.assert(
    fc.property(fc.stringMatching(/^[0-9]{0,25}$/), (digits: string): boolean => {
      const spaced = " " + digits.split("").join("  ") + " ";
      return isValidCard(spaced) === isValidCard(digits);
    }),
  );
}

export function prop_lengthOutsideRangeRejected(): void {
  fc.assert(
    fc.property(
      fc.oneof(fc.stringMatching(/^[0-9]{0,11}$/), fc.stringMatching(/^[0-9]{20,30}$/)),
      (digits: string): boolean => !isValidCard(digits),
    ),
  );
}

export function prop_otherCharacterRejected(): void {
  fc.assert(
    fc.property(
      fc.stringMatching(/^[0-9]{12,19}$/),
      fc.constantFrom("-", "+", "a", "\t", "\n", ".", "٣"),
      (digits: string, bad: string): boolean => !isValidCard(digits + bad),
    ),
  );
}
