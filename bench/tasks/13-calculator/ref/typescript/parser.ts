import type { Result, Token } from "./lexer.js";

export type Node =
  | { kind: "num"; value: number }
  | { kind: "var"; name: string }
  | { kind: "neg"; arg: Node }
  | { kind: "bin"; op: string; left: Node; right: Node };

export function parse(tokens: Token[]): Result<Node, "UNEXPECTED_TOKEN" | "UNEXPECTED_END"> {
  let i = 0;
  const isOp = (ops: string): boolean => {
    const t = tokens[i];
    return t !== undefined && t.type === "op" && ops.includes(t.text);
  };
  const fail = (code: "UNEXPECTED_TOKEN" | "UNEXPECTED_END"): never => {
    throw code;
  };
  const expr = (): Node => {
    let n = term();
    while (isOp("+-")) {
      const op = tokens[i++]!.text;
      n = { kind: "bin", op, left: n, right: term() };
    }
    return n;
  };
  const term = (): Node => {
    let n = unary();
    while (isOp("*/%")) {
      const op = tokens[i++]!.text;
      n = { kind: "bin", op, left: n, right: unary() };
    }
    return n;
  };
  const unary = (): Node => {
    if (isOp("-")) {
      i++;
      return { kind: "neg", arg: unary() };
    }
    const base = atom();
    if (isOp("^")) {
      i++;
      return { kind: "bin", op: "^", left: base, right: unary() };
    }
    return base;
  };
  const atom = (): Node => {
    const t = tokens[i++];
    if (t === undefined) return fail("UNEXPECTED_END");
    if (t.type === "number") return { kind: "num", value: Number(t.text) };
    if (t.type === "name") return { kind: "var", name: t.text };
    if (t.type === "lparen") {
      const n = expr();
      const close = tokens[i++];
      if (close === undefined) return fail("UNEXPECTED_END");
      if (close.type !== "rparen") return fail("UNEXPECTED_TOKEN");
      return n;
    }
    return fail("UNEXPECTED_TOKEN");
  };
  try {
    const n = expr();
    if (i < tokens.length) fail("UNEXPECTED_TOKEN");
    return { ok: true, value: n };
  } catch (code) {
    return { ok: false, error: code as "UNEXPECTED_TOKEN" | "UNEXPECTED_END" };
  }
}
