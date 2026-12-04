type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function rleDecode(text: string): Result<string, "INVALID_FORMAT"> {
  if (!/^([a-z]([2-9]|[1-9][0-9]+)?)*$/.test(text)) return { ok: false, error: "INVALID_FORMAT" };
  let out = "";
  let prev = "";
  for (const [, letter, count] of text.matchAll(/([a-z])([0-9]*)/g)) {
    if (letter === undefined || letter === prev) return { ok: false, error: "INVALID_FORMAT" };
    out += letter.repeat(count === undefined || count === "" ? 1 : Number(count));
    prev = letter;
  }
  return { ok: true, value: out };
}
