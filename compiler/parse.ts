// Klar lexer and parser: source text → AST. Syntax errors are thrown as KlarError.

export class KlarError extends Error {
  code: string;
  line: number;
  col: number;
  fix?: Record<string, string>;
  constructor(code: string, line: number, col: number, problem: string, fix?: Record<string, string>) {
    super(problem);
    this.code = code;
    this.line = line;
    this.col = col;
    if (fix) this.fix = fix;
  }
}

// ---------- lexer ----------

export type TokKind = "ident" | "upper" | "num" | "str" | "kw" | "op" | "eof";
export type Tok = { kind: TokKind; value: string; line: number; col: number; nl: boolean };

const KEYWORDS = new Set([
  "type", "fn", "let", "var", "return", "if", "else", "for", "in", "match", "uses", "requires", "ensures",
  "examples", "import", "pub", "true", "false",
]);
const OPS = ["...", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "{", "}", "(", ")", "[", "]", "<", ">", "=", "+", "-",
  "*", "/", "%", "!", "?", ",", ":", ".", "|"];
const OTHER_LANG: Record<string, string> = {
  while: "Klar has no `while`; walk a list with `for item in list` (see List.range)",
  const: "use `let` for a binding",
  function: "functions are declared with `fn`",
  null: "Klar has no null; use Option (`Some(x)` / `None`)",
  undefined: "Klar has no undefined; use Option (`Some(x)` / `None`)",
  throw: "Klar has no exceptions; return `Err(...)`",
  break: "Klar has no `break`; put the loop in a function and `return`",
  continue: "Klar has no `continue`; use `if` inside the loop",
  elif: "write `else if`",
  class: "Klar has no classes; use records and unions",
};

export function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  let nl = true;
  const err = (msg: string, fix?: Record<string, string>): never => {
    throw new KlarError("E-SYNTAX-01", line, i - lineStart + 1, msg, fix);
  };
  while (i < src.length) {
    const c = src[i]!;
    if (c === "\n") { line++; i++; lineStart = i; nl = true; continue; }
    if (c === " " || c === "\t" || c === "\r") { i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") err("Klar has no block comments; use `//` on each line");
    const col = i - lineStart + 1;
    const push = (kind: TokKind, value: string) => { toks.push({ kind, value, line, col, nl }); nl = false; };
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9_]/.test(src[j]!)) j++;
      const afterDot = toks.length > 0 && toks.at(-1)!.kind === "op" && toks.at(-1)!.value === ".";
      if (!afterDot && src[j] === "." && /[0-9]/.test(src[j + 1] ?? "")) {
        j++;
        while (j < src.length && /[0-9]/.test(src[j]!)) j++;
      }
      push("num", src.slice(i, j).replaceAll("_", ""));
      i = j;
      continue;
    }
    if (/[\p{L}_]/u.test(c)) {
      let j = i;
      while (j < src.length && /[\p{L}\p{N}_]/u.test(src[j]!)) j++;
      const word = src.slice(i, j);
      i = j;
      if (KEYWORDS.has(word)) push("kw", word);
      else push(/\p{Lu}/u.test(word[0]!) ? "upper" : "ident", word);
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let out = "";
      for (;;) {
        const d = src[j];
        if (d === undefined || d === "\n") err("unterminated string literal");
        if (d === '"') break;
        if (d === "\\") {
          const e = src[j + 1];
          const map: Record<string, string> = { '"': '"', "\\": "\\", n: "\n", t: "\t", r: "\r" };
          if (e === undefined || !(e in map)) err(`unknown escape \\${e ?? ""} (allowed: \\" \\\\ \\n \\t \\r)`);
          out += map[e!];
          j += 2;
          continue;
        }
        out += d;
        j++;
      }
      push("str", out);
      i = j + 1;
      continue;
    }
    if (c === ";") err("Klar has no semicolons; put one statement per line", { delete_at: `${line}:${col}` });
    if (c === "'") err("strings use double quotes");
    if (c === "`") err("Klar has no template strings; join text with `+`");
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) err(`unexpected character '${c}'`);
    push("op", op!);
    i += op!.length;
  }
  toks.push({ kind: "eof", value: "", line, col: i - lineStart + 1, nl: true });
  return toks;
}

// ---------- AST ----------

export type Type =
  | { kind: "name"; name: string; args: Type[] }
  | { kind: "tuple"; items: Type[] }
  | { kind: "fn"; params: Type[]; ret: Type; uses?: Expr[] };

export type Pos = { line: number; col: number };
export type Field = { name: string; type: Type } & Pos;
export type Variant = { name: string; fields: Field[] } & Pos;
export type TypeDecl = Pos & {
  kind: "type"; name: string; params: string[];
  body: { kind: "record"; fields: Field[] } | { kind: "union"; variants: Variant[] } | { kind: "alias"; type: Type };
};
export type Param = { name: string; type: Type } & Pos;
export type Ensure = { pattern: Pattern; expr: Expr; text: string } & Pos;
export type FnDecl = Pos & {
  kind: "fn"; name: string; typeParams: string[]; params: Param[]; ret: Type | null;
  requires: { expr: Expr; text: string; line: number }[]; ensures: Ensure[]; uses: Expr[]; body: Stmt[]; endLine: number;
};
export type ExamplesDecl = Pos & { kind: "examples"; name: string; lines: { expr: Expr; text: string; line: number }[] };
export type ImportDecl = Pos & { kind: "import"; name: string };
export type Item = TypeDecl | FnDecl | ExamplesDecl | ImportDecl;

export type Stmt = Pos & (
  | { kind: "let"; mutable: boolean; name: string; type: Type | null; value: Expr }
  | { kind: "assign"; name: string; value: Expr }
  | { kind: "if"; cond: Expr; then: Stmt[]; else: Stmt[] | null }
  | { kind: "for"; name: string; iter: Expr; body: Stmt[] }
  | { kind: "match"; subject: Expr; arms: Arm[] }
  | { kind: "return"; value: Expr | null }
  | { kind: "expr"; expr: Expr }
);
export type Arm = { pattern: Pattern; body: Stmt[] } & Pos;

export type Arg = { name: string | null; value: Expr } & Pos;
export type Expr = Pos & (
  | { kind: "num"; value: string }
  | { kind: "str"; value: string }
  | { kind: "bool"; value: boolean }
  | { kind: "unit" }
  | { kind: "name"; name: string }
  | { kind: "ctor"; name: string }
  | { kind: "std"; module: string; fn: string }
  | { kind: "member"; object: Expr; field: string }
  | { kind: "index"; object: Expr; index: number }
  | { kind: "call"; callee: Expr; args: Arg[] }
  | { kind: "unary"; op: string; expr: Expr }
  | { kind: "binary"; op: string; left: Expr; right: Expr }
  | { kind: "try"; expr: Expr }
  | { kind: "record"; spread: Expr | null; fields: { name: string; value: Expr; line: number; col: number }[] }
  | { kind: "list"; items: Expr[] }
  | { kind: "tuple"; items: Expr[] }
  | { kind: "lambda"; params: Param[]; ret: Type | null; body: Stmt[] }
);

export type PatArg = { name: string | null; pattern: Pattern } & Pos;
export type Pattern = Pos & (
  | { kind: "wild" }
  | { kind: "bind"; name: string }
  | { kind: "lit"; value: Expr }
  | { kind: "variant"; name: string; args: PatArg[] | null }
  | { kind: "tuple"; items: Pattern[] }
);

// ---------- parser ----------

const BINARY: string[][] = [["||"], ["&&"], ["==", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*", "/", "%"]];

export function parse(src: string): Item[] {
  const toks = lex(src);
  const lines = src.split("\n");
  let p = 0;
  const peek = (k = 0): Tok => toks[Math.min(p + k, toks.length - 1)]!;
  const describe = (t: Tok): string => (t.kind === "eof" ? "end of file" : t.kind === "str" ? `"${t.value}"` : `'${t.value}'`);
  const fail = (msg: string, t: Tok = peek(), fix?: Record<string, string>): never => {
    throw new KlarError("E-SYNTAX-01", t.line, t.col, msg, fix);
  };
  const is = (value: string, k = 0): boolean => {
    const t = peek(k);
    return (t.kind === "op" || t.kind === "kw") && t.value === value;
  };
  const next = (): Tok => toks[p++]!;
  const expect = (value: string, what?: string): Tok => {
    if (!is(value)) fail(`expected '${value}'${what ? ` ${what}` : ""}, found ${describe(peek())}`);
    return next();
  };
  const ident = (what: string): Tok => {
    const t = peek();
    if (t.kind !== "ident") {
      if (t.kind === "kw") fail(`'${t.value}' is a keyword and cannot be used as ${what}`);
      fail(`expected ${what}, found ${describe(t)}`);
    }
    return next();
  };
  const upper = (what: string): Tok => {
    const t = peek();
    if (t.kind !== "upper") fail(`expected ${what} (UpperCamel name), found ${describe(t)}`);
    return next();
  };
  const lineText = (line: number): string => (lines[line - 1] ?? "").trim();

  // comma-separated list until `close`; newlines are free inside brackets
  function commaList<T>(close: string, item: () => T): T[] {
    const out: T[] = [];
    while (!is(close)) {
      out.push(item());
      if (!is(close)) expect(",", `or '${close}'`);
    }
    next();
    return out;
  }

  // ----- types -----
  function parseType(): Type {
    if (is("(")) {
      next();
      return { kind: "tuple", items: commaList(")", parseType) };
    }
    if (is("fn")) {
      next();
      expect("(");
      const params = commaList(")", parseType);
      let ret: Type = { kind: "tuple", items: [] };
      if (is("->")) { next(); ret = parseType(); }
      // effects of a function type are written on the same line: fn(Str) -> () uses [Console]
      if (is("uses") && !peek().nl) {
        next();
        expect("[");
        return { kind: "fn", params, ret, uses: commaList("]", () => parseExpr(false)) };
      }
      return { kind: "fn", params, ret };
    }
    const t = peek();
    if (t.kind !== "upper") {
      const hint: Record<string, string> = { number: "Int or Dec", string: "Str", boolean: "Bool", int: "Int", str: "Str", bool: "Bool" };
      fail(`expected a type, found ${describe(t)}${hint[t.value] ? ` (use ${hint[t.value]})` : ""}`);
    }
    next();
    let args: Type[] = [];
    if (is("<")) { next(); args = commaList(">", parseType); }
    return { kind: "name", name: t.value, args };
  }

  function typeParams(): string[] {
    if (!is("<")) return [];
    next();
    return commaList(">", () => upper("type parameter").value);
  }

  function fieldList(close: string, what: string): Field[] {
    return commaList(close, () => {
      const n = ident(`${what} name`);
      expect(":", `after ${what} name`);
      return { name: n.value, type: parseType(), line: n.line, col: n.col };
    });
  }

  // ----- top level -----
  function item(): Item {
    if (is("pub")) next();
    const t = peek();
    if (is("type")) {
      next();
      const name = upper("type name");
      const params = typeParams();
      expect("=", "after type name");
      if (is("{")) {
        next();
        return { kind: "type", name: name.value, params, body: { kind: "record", fields: fieldList("}", "field") }, line: t.line, col: t.col };
      }
      if (is("|") || (peek().kind === "upper" && (is("(", 1) || is("|", 1)))) {
        const variants: Variant[] = [];
        if (is("|")) next();
        for (;;) {
          const v = upper("variant name");
          let fields: Field[] = [];
          if (is("(")) { next(); fields = fieldList(")", "variant field"); }
          variants.push({ name: v.value, fields, line: v.line, col: v.col });
          if (!is("|")) break;
          next();
        }
        return { kind: "type", name: name.value, params, body: { kind: "union", variants }, line: t.line, col: t.col };
      }
      return { kind: "type", name: name.value, params, body: { kind: "alias", type: parseType() }, line: t.line, col: t.col };
    }
    if (is("fn")) return fnDecl();
    if (is("examples")) {
      next();
      const name = ident("function name");
      expect("{");
      const out: ExamplesDecl["lines"] = [];
      while (!is("}")) {
        if (peek().kind === "eof") fail("missing '}' at the end of the examples block");
        const start = peek();
        const expr = parseExpr(false);
        endOfLine();
        const text = lines.slice(start.line - 1, toks[p - 1]!.line).map((l) => l.trim()).join(" ");
        out.push({ expr, text, line: start.line });
      }
      next();
      return { kind: "examples", name: name.value, lines: out, line: t.line, col: t.col };
    }
    if (is("import")) {
      next();
      const name = ident("module name");
      return { kind: "import", name: name.value, line: t.line, col: t.col };
    }
    if (is("let") || is("var")) fail("top level holds only `type`, `fn`, `examples` and `import`; there are no global variables or constants (use a function that returns the value)");
    return fail(`expected \`type\`, \`fn\`, \`examples\` or \`import\` at top level, found ${describe(t)}`);
  }

  function params(): Param[] {
    expect("(");
    return commaList(")", () => {
      const n = ident("parameter name");
      if (!is(":")) fail(`parameter '${n.value}' needs a type: ${n.value}: Type`);
      next();
      return { name: n.value, type: parseType(), line: n.line, col: n.col };
    });
  }

  function fnDecl(): FnDecl {
    const t = expect("fn");
    const name = ident("function name");
    const tps = typeParams();
    const ps = params();
    let ret: Type | null = null;
    if (is("->")) { next(); ret = parseType(); }
    const requires: FnDecl["requires"] = [];
    const ensures: Ensure[] = [];
    const uses: Expr[] = [];
    for (;;) {
      if (is("requires")) {
        const r = next();
        requires.push({ expr: parseExpr(false), text: lineText(r.line), line: r.line });
      } else if (is("ensures")) {
        const e = next();
        const pattern = parsePattern();
        expect("=>", "after the ensures pattern");
        ensures.push({ pattern, expr: parseExpr(false), text: lineText(e.line), line: e.line, col: e.col });
      } else if (is("uses")) {
        next();
        expect("[");
        uses.push(...commaList("]", () => parseExpr(false)));
      } else break;
    }
    if (!is("{")) fail(`expected '{' to start the body of ${name.value}, found ${describe(peek())}`);
    const body = block();
    return {
      kind: "fn", name: name.value, typeParams: tps, params: ps, ret, requires, ensures, uses, body,
      line: t.line, col: t.col, endLine: toks[p - 1]!.line,
    };
  }

  // ----- statements -----
  function endOfLine(): void {
    const t = peek();
    if (t.kind === "eof" || is("}") || t.nl) return;
    fail(`expected a new line after the statement, found ${describe(t)} (one statement per line)`);
  }

  function block(): Stmt[] {
    expect("{");
    const out: Stmt[] = [];
    while (!is("}")) {
      if (peek().kind === "eof") fail("missing '}' at the end of a block");
      out.push(statement());
      endOfLine();
    }
    next();
    return out;
  }

  function statement(): Stmt {
    const t = peek();
    const pos = { line: t.line, col: t.col };
    if (is("let") || is("var")) {
      next();
      const n = ident("variable name");
      let type: Type | null = null;
      if (is(":")) { next(); type = parseType(); }
      expect("=", `after 'let ${n.value}'`);
      return { kind: "let", mutable: t.value === "var", name: n.value, type, value: parseExpr(false), ...pos };
    }
    if (is("return")) {
      next();
      if (peek().nl || is("}") || peek().kind === "eof") return { kind: "return", value: null, ...pos };
      return { kind: "return", value: parseExpr(false), ...pos };
    }
    if (is("if")) return ifStmt();
    if (is("for")) {
      next();
      const n = ident("loop variable name");
      expect("in", "after the loop variable");
      const iter = parseExpr(true);
      return { kind: "for", name: n.value, iter, body: block(), ...pos };
    }
    if (is("match")) {
      next();
      const subject = parseExpr(true);
      expect("{", "to start the match arms");
      const arms: Arm[] = [];
      while (!is("}")) {
        if (peek().kind === "eof") fail("missing '}' at the end of match");
        const a = peek();
        const pattern = parsePattern();
        if (is("if")) fail("match arms have no guards; use `if` inside the arm");
        expect("=>", "after the pattern");
        if (!is("{")) fail("the body of a match arm must be in braces: pattern => { ... }");
        arms.push({ pattern, body: block(), line: a.line, col: a.col });
        if (is(",")) next();
        endOfLine();
      }
      next();
      return { kind: "match", subject, arms, ...pos };
    }
    if (is("while") || (t.kind === "ident" && OTHER_LANG[t.value] && !is("=", 1) && !is("(", 1))) {
      fail(OTHER_LANG[t.value] ?? `unexpected ${describe(t)}`);
    }
    if (t.kind === "ident" && ["+", "-", "*", "/"].some((o) => is(o, 1)) && is("=", 2)) {
      fail(`Klar has no compound assignment; write ${t.value} = ${t.value} ${peek(1).value} ...`);
    }
    if (t.kind === "ident" && is("=", 1)) {
      next();
      next();
      return { kind: "assign", name: t.value, value: parseExpr(false), ...pos };
    }
    const expr = parseExpr(false);
    if (is("=")) {
      if (expr.kind === "member" || expr.kind === "index") fail("values are immutable; build a new record with { ...r, field: value }");
      fail("only a `var` name can be assigned");
    }
    return { kind: "expr", expr, ...pos };
  }

  function ifStmt(): Stmt {
    const t = expect("if");
    const cond = parseExpr(true);
    if (!is("{")) fail("`if` needs braces: if condition { ... }");
    const then = block();
    let els: Stmt[] | null = null;
    if (is("else")) {
      next();
      if (is("if")) els = [ifStmt()];
      else els = block();
    }
    return { kind: "if", cond, then, else: els, line: t.line, col: t.col };
  }

  // ----- patterns -----
  function parsePattern(): Pattern {
    const t = peek();
    const pos = { line: t.line, col: t.col };
    if (t.kind === "ident") {
      next();
      return t.value === "_" ? { kind: "wild", ...pos } : { kind: "bind", name: t.value, ...pos };
    }
    if (t.kind === "num" || t.kind === "str" || is("true") || is("false")) {
      return { kind: "lit", value: primary(true), ...pos };
    }
    if (is("-") && peek(1).kind === "num") {
      next();
      const n = next();
      return { kind: "lit", value: { kind: "num", value: "-" + n.value, ...pos }, ...pos };
    }
    if (is("(")) {
      next();
      const items = commaList(")", parsePattern);
      if (items.length === 0) return { kind: "lit", value: { kind: "unit", ...pos }, ...pos };
      if (items.length === 1) return items[0]!;
      return { kind: "tuple", items, ...pos };
    }
    if (t.kind === "upper") {
      next();
      if (is(".")) fail("patterns use the variant name alone, without the type name: `Circle(r)`, not `Shape.Circle(r)`");
      if (!is("(") || peek().nl) return { kind: "variant", name: t.value, args: null, ...pos };
      next();
      const args = commaList(")", (): PatArg => {
        const a = peek();
        if (a.kind === "ident" && is(":", 1)) {
          next();
          next();
          return { name: a.value, pattern: parsePattern(), line: a.line, col: a.col };
        }
        return { name: null, pattern: parsePattern(), line: a.line, col: a.col };
      });
      return { kind: "variant", name: t.value, args, ...pos };
    }
    return fail(`expected a pattern, found ${describe(t)}`);
  }

  // ----- expressions -----
  // noRecord: `{` ends the expression (conditions of if / for / match)
  function parseExpr(noRecord: boolean): Expr {
    return binary(0, noRecord);
  }

  function binary(level: number, noRecord: boolean): Expr {
    if (level === BINARY.length) return unary(noRecord);
    let left = binary(level + 1, noRecord);
    for (;;) {
      const t = peek();
      if (t.kind !== "op" || !BINARY[level]!.includes(t.value)) break;
      if (t.nl && t.value === "-") break; // a line that starts with '-' is a new expression (negative number)
      next();
      const right = binary(level + 1, noRecord);
      left = { kind: "binary", op: t.value, left, right, line: t.line, col: t.col };
    }
    return left;
  }

  function unary(noRecord: boolean): Expr {
    const t = peek();
    if (is("!") || is("-")) {
      next();
      return { kind: "unary", op: t.value, expr: unary(noRecord), line: t.line, col: t.col };
    }
    return postfix(noRecord);
  }

  function postfix(noRecord: boolean): Expr {
    let e = primary(noRecord);
    for (;;) {
      const t = peek();
      if (is("(") && !t.nl) {
        next();
        const args = commaList(")", (): Arg => {
          const a = peek();
          if (a.kind === "ident" && is(":", 1)) {
            next();
            next();
            return { name: a.value, value: parseExpr(false), line: a.line, col: a.col };
          }
          if (a.kind === "ident" && is("=", 1)) fail(`named arguments use ':' — write ${a.value}: value`);
          return { name: null, value: parseExpr(false), line: a.line, col: a.col };
        });
        e = { kind: "call", callee: e, args, line: e.line, col: e.col };
      } else if (is("?") && !t.nl) {
        next();
        e = { kind: "try", expr: e, line: t.line, col: t.col };
      } else if (is(".")) {
        next();
        const f = peek();
        if (f.kind === "num") {
          next();
          if (!/^\d+$/.test(f.value)) fail("tuple fields are numbers: t.0, t.1");
          e = { kind: "index", object: e, index: Number(f.value), line: f.line, col: f.col };
        } else if (f.kind === "ident") {
          next();
          e = { kind: "member", object: e, field: f.value, line: f.line, col: f.col };
        } else {
          fail(`expected a field name after '.', found ${describe(f)}`);
        }
      } else if (is("[") && !t.nl) {
        fail("Klar has no [] indexing; use List.get(list: xs, index: i), which returns an Option");
      } else break;
    }
    return e;
  }

  function primary(noRecord: boolean): Expr {
    const t = peek();
    const pos = { line: t.line, col: t.col };
    if (t.kind === "num") { next(); return { kind: "num", value: t.value, ...pos }; }
    if (t.kind === "str") { next(); return { kind: "str", value: t.value, ...pos }; }
    if (is("true") || is("false")) { next(); return { kind: "bool", value: t.value === "true", ...pos }; }
    if (t.kind === "ident") {
      if (OTHER_LANG[t.value] && ["null", "undefined", "throw"].includes(t.value)) fail(OTHER_LANG[t.value]!);
      next();
      return { kind: "name", name: t.value, ...pos };
    }
    if (t.kind === "upper") {
      next();
      if (is(".") && peek(1).kind === "ident") {
        next();
        const f = next();
        return { kind: "std", module: t.value, fn: f.value, ...pos };
      }
      return { kind: "ctor", name: t.value, ...pos };
    }
    if (is("(")) {
      next();
      if (is(")")) { next(); return { kind: "unit", ...pos }; }
      const first = parseExpr(false);
      if (is(")")) { next(); return first; }
      expect(",", "or ')'");
      const rest = commaList(")", () => parseExpr(false));
      return { kind: "tuple", items: [first, ...rest], ...pos };
    }
    if (is("[")) {
      next();
      return { kind: "list", items: commaList("]", () => parseExpr(false)), ...pos };
    }
    if (is("{") && !noRecord) {
      next();
      let spread: Expr | null = null;
      if (is("...")) {
        next();
        spread = parseExpr(false);
        if (!is("}")) expect(",", "after the spread");
      }
      const fields = commaList("}", () => {
        const n = peek();
        if (n.kind !== "ident") fail(`expected a field name, found ${describe(n)}`);
        next();
        if (!is(":")) fail(`record fields are written name: value (no shorthand); write ${n.value}: ${n.value}`);
        next();
        return { name: n.value, value: parseExpr(false), line: n.line, col: n.col };
      });
      return { kind: "record", spread, fields, ...pos };
    }
    if (is("fn")) {
      next();
      const ps = params();
      let ret: Type | null = null;
      if (is("->")) { next(); ret = parseType(); }
      if (is("=>")) fail("lambdas use the function syntax: fn(x: Int) -> Int { return x * 2 }");
      return { kind: "lambda", params: ps, ret, body: block(), ...pos };
    }
    if (is("if") || is("match")) fail(`\`${t.value}\` is a statement, not an expression; assign a \`var\` in each branch or return from a helper function`);
    if (is("|") || is("=>")) fail("lambdas use the function syntax: fn(x: Int) -> Int { return x * 2 }");
    return fail(`expected an expression, found ${describe(t)}`);
  }

  const items: Item[] = [];
  while (peek().kind !== "eof") {
    items.push(item());
    if (!peek().nl && peek().kind !== "eof") fail(`expected a new line, found ${describe(peek())}`);
  }
  return items;
}
