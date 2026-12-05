// A whole encoding: groups of one lowercase letter and an optional count of at least 2
// without leading zeros (a single digit 2-9, or two or more digits starting with 1-9).
const ENCODING_PATTERN = /^(?:[a-z](?:[2-9]|[1-9][0-9]+)?)*$/;

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type DecodeError = "INVALID_FORMAT";

/** Returns the decoded string, or INVALID_FORMAT if the encoding breaks any rule. */
export function rleDecode(text: string): Result<string, DecodeError> {
  if (!ENCODING_PATTERN.test(text)) {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  const parts: string[] = [];
  let previousLetter = "";
  for (const match of text.matchAll(/([a-z])([0-9]*)/g)) {
    const letter = match[1] ?? "";
    const digits = match[2] ?? "";
    // Consecutive groups with the same letter should have been merged into one count.
    if (letter === previousLetter) {
      return { ok: false, error: "INVALID_FORMAT" };
    }
    const count = digits === "" ? 1 : Number(digits);
    parts.push(letter.repeat(count));
    previousLetter = letter;
  }
  return { ok: true, value: parts.join("") };
}
