import { tokenize, type Result } from "./lexer.js";
import { parse, type Node } from "./parser.js";

type CalcError = string;

function ev(n: Node, env: Record<string, number>): number {
  switch (n.kind) {
    case "num":
      return n.value;
    case "var": {
      if (!Object.hasOwn(env, n.name)) throw "UNKNOWN_VARIABLE";
      return env[n.name]!;
    }
    case "neg":
      return -ev(n.arg, env) + 0;
    case "bin": {
      const a = ev(n.left, env);
      const b = ev(n.right, env);
      if (n.op === "+") return a + b;
      if (n.op === "-") return a - b;
      if (n.op === "*") return a * b;
      if (n.op === "/" || n.op === "%") {
        if (b === 0) throw "DIVISION_BY_ZERO";
        const q = Math.trunc(a / b) + 0;
        return n.op === "/" ? q : a - b * q + 0;
      }
      if (b <= 0) throw "NEGATIVE_EXPONENT";
      return a ** b;
    }
  }
}

export function evaluate(expr: string, vars: Record<string, number>): Result<number, CalcError> {
  const t = tokenize(expr);
  if (!t.ok) return t;
  const tree = parse(t.value);
  if (!tree.ok) return tree;
  try {
    return { ok: true, value: ev(tree.value, vars) };
  } catch (code) {
    return { ok: false, error: String(code) };
  }
}
