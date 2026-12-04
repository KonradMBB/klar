export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export type Token = { type: "number" | "name" | "op" | "lparen" | "rparen"; text: string };

export function tokenize(expr: string): Result<Token[], "INVALID_CHARACTER" | "INVALID_NUMBER"> {
  const tokens: Token[] = [];
  const re = / +|[0-9]+|[a-z]+|[-+*/%^]|[()]|[\s\S]/g;
  for (const [text] of expr.matchAll(re)) {
    if (text.startsWith(" ")) continue;
    if (/^[0-9]/.test(text)) {
      if (text.length > 1 && text.startsWith("0")) return { ok: false, error: "INVALID_NUMBER" };
      tokens.push({ type: "number", text });
    } else if (/^[a-z]/.test(text)) tokens.push({ type: "name", text });
    else if ("+-*/%^".includes(text)) tokens.push({ type: "op", text });
    else if (text === "(") tokens.push({ type: "lparen", text });
    else if (text === ")") tokens.push({ type: "rparen", text });
    else return { ok: false, error: "INVALID_CHARACTER" };
  }
  return { ok: true, value: tokens };
}
