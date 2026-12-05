const MIN_DIGITS = 12;
const MAX_DIGITS = 19;

// Sums the digits right to left, doubling every second one (Luhn).
function luhnSum(digits: string): number {
  let sum = 0;
  for (let offset = 0; offset < digits.length; offset++) {
    const digit = Number(digits.charAt(digits.length - 1 - offset));
    const isDoubled = offset % 2 === 1;
    if (isDoubled) {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    } else {
      sum += digit;
    }
  }
  return sum;
}

/** Returns true when the card number has 12-19 digits (spaces ignored) and passes Luhn. */
export function isValidCard(number: string): boolean {
  // Only the plain space character is removed; tabs and other whitespace stay and fail below.
  const digits = number.split(" ").join("");
  if (!/^[0-9]+$/.test(digits)) {
    return false;
  }
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) {
    return false;
  }
  return luhnSum(digits) % 10 === 0;
}
