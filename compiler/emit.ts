// Klar AST → JavaScript module, with the checks that need no type inference:
// names, the call rule, assignments, returns, patterns, type names.
import type { Arg, Expr, FnDecl, Item, Param, Pattern, Stmt, Type, TypeDecl } from "./parse.ts";
import { KlarError } from "./parse.ts";
import { STD_PARAM_NAMES } from "./types.ts";
import { parseUses } from "./effects.ts";

export const STD = STD_PARAM_NAMES;
const EFFECT_MODULES = new Set(["Net", "Env"]);
const BUILTIN_TYPES = new Set(["Int", "Dec", "Str", "Bool", "List", "Map", "Option", "Result"]);
const BUILTIN_CTORS: Record<string, { fields: string[]; js: string }> = {
  Some: { fields: ["value"], js: "R.Some" },
  Ok: { fields: ["value"], js: "R.Ok" },
  Err: { fields: ["error"], js: "R.Err" },
  None: { fields: [], js: "R.None" },
};
const TYPE_HINTS: Record<string, string> = {
  String: "Str", Integer: "Int", Number: "Int or Dec", Float: "Dec", Boolean: "Bool", Array: "List", Vec: "List",
  Dict: "Map", HashMap: "Map", Record: "Map", Maybe: "Option", Either: "Result", Unit: "()",
};

type Var = { js: string; mutable: boolean; fnLevel: number };
type Scope = { vars: Map<string, Var>; parent: Scope | null };
type FnCtx = { isUnit: boolean; hasTry: boolean; level: number; name: string };

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length]![b.length]!;
}
function closest(name: string, options: Iterable<string>): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const o of options) {
    const dd = distance(name.toLowerCase(), o.toLowerCase());
    if (dd < bestD) { bestD = dd; best = o; }
  }
  return best !== null && bestD <= Math.max(name.length >= 3 ? 1 : 0, Math.floor(name.length / 3)) ? best : null;
}

const isUnitType = (t: Type | null) => t === null || (t.kind === "tuple" && t.items.length === 0);

/** A mechanical correction `klarc fix` can apply: delete text, or insert text, at a source position. */
export type FixEdit = { line: number; col: number; delete?: string; insert?: string };

export function emit(items: Item[], runtimeUrl: string): { js: string; errors: KlarError[]; fixes: FixEdit[] } {
  const fixes: FixEdit[] = [];
  const errors: KlarError[] = [];
  const err = (code: string, pos: { line: number; col: number }, problem: string, fix?: Record<string, string>) => {
    errors.push(new KlarError(code, pos.line, pos.col, problem, fix));
  };

  // ----- globals -----
  const fns = new Map<string, FnDecl>();
  const types = new Map<string, TypeDecl>();
  const variants = new Map<string, { fields: string[]; type: string }>();
  for (const it of items) {
    if (it.kind === "fn") {
      if (fns.has(it.name)) err("E-NAME-02", it, `function '${it.name}' is defined twice`);
      fns.set(it.name, it);
    } else if (it.kind === "type") {
      if (types.has(it.name) || BUILTIN_TYPES.has(it.name)) err("E-NAME-02", it, `type '${it.name}' is already defined`);
      types.set(it.name, it);
      if (it.body.kind === "union") {
        for (const v of it.body.variants) {
          if (variants.has(v.name) || v.name in BUILTIN_CTORS) err("E-NAME-02", v, `variant '${v.name}' is already defined`);
          variants.set(v.name, { fields: v.fields.map((f) => f.name), type: it.name });
        }
      }
    } else if (it.kind === "import") {
      err("E-IMPORT-01", it, "modules and `import` are not supported in this version; put everything in one file");
    }
  }

  // ----- type names -----
  function checkType(t: Type, tparams: Set<string>): void {
    if (t.kind === "tuple") { t.items.forEach((x) => checkType(x, tparams)); return; }
    if (t.kind === "fn") { t.params.forEach((x) => checkType(x, tparams)); checkType(t.ret, tparams); return; }
    if (!BUILTIN_TYPES.has(t.name) && !types.has(t.name) && !tparams.has(t.name)) {
      const hint = TYPE_HINTS[t.name] ?? closest(t.name, [...BUILTIN_TYPES, ...types.keys()]);
      err("E-TYPE-01", posOf(t), `unknown type '${t.name}'${hint ? ` (did you mean ${hint}?)` : ""}`);
    }
    t.args.forEach((x) => checkType(x, tparams));
  }
  let typePos = { line: 0, col: 0 };
  const posOf = (_t: Type) => typePos;
  const checkTypeAt = (t: Type | null, pos: { line: number; col: number }, tparams: Set<string>) => {
    if (!t) return;
    typePos = pos;
    checkType(t, tparams);
  };
  for (const t of types.values()) {
    const tp = new Set(t.params);
    if (t.body.kind === "record") t.body.fields.forEach((f) => checkTypeAt(f.type, f, tp));
    else if (t.body.kind === "union") t.body.variants.forEach((v) => v.fields.forEach((f) => checkTypeAt(f.type, f, tp)));
    else checkTypeAt(t.body.type, t, tp);
  }

  // ----- scopes -----
  let scope: Scope = { vars: new Map(), parent: null };
  let fnCtx: FnCtx = { isUnit: true, hasTry: false, level: 0, name: "" };
  let tparams = new Set<string>();
  let counter = 0;
  const lookup = (name: string): Var | null => {
    for (let s: Scope | null = scope; s; s = s.parent) {
      const v = s.vars.get(name);
      if (v) return v;
    }
    return null;
  };
  const visibleNames = (): string[] => {
    const out = new Set<string>(fns.keys());
    for (let s: Scope | null = scope; s; s = s.parent) for (const k of s.vars.keys()) out.add(k);
    return [...out];
  };
  function declare(name: string, mutable: boolean, pos: { line: number; col: number }): string {
    if (name === "_") return `$$_${++counter}`;
    if (scope.vars.has(name)) err("E-NAME-02", pos, `'${name}' is already defined in this block; use another name, or \`var\` and assignment`);
    const js = lookup(name) || fns.has(name) ? `$${name}_${++counter}` : `$${name}`;
    scope.vars.set(name, { js, mutable, fnLevel: fnCtx.level });
    return js;
  }
  function withScope<T>(f: () => T): T {
    scope = { vars: new Map(), parent: scope };
    try { return f(); } finally { scope = scope.parent!; }
  }

  // ----- calls -----
  /** Orders the arguments by `params`, checking the call rule. Returns null after reporting an error. */
  function orderArgs(what: string, params: string[], args: Arg[], pos: { line: number; col: number }): Expr[] | null {
    const sig = `${what}(${params.join(", ")})`;
    if (args.length !== params.length) {
      err("E-CALL-03", pos, `${what} takes ${params.length} argument${params.length === 1 ? "" : "s"}: ${sig}, got ${args.length}`);
      return null;
    }
    if (params.length === 1) {
      const a = args[0]!;
      if (a.name !== null) {
        err("E-CALL-05", a, `a call with one argument does not name it: write ${what}(...) without '${a.name}:'`, { delete_at: `${a.line}:${a.col}`, text: `${a.name}: ` });
        fixes.push({ line: a.line, col: a.col, delete: `${a.name}:` });
        return null;
      }
      return [a.value];
    }
    if (args.some((a) => a.name === null)) {
      err("E-CALL-01", pos, `a call with 2 or more arguments names every argument: ${what}(${params.map((p) => `${p}: ...`).join(", ")})`);
      // all positional: the names follow the parameter order
      if (args.every((a) => a.name === null)) args.forEach((a, i) => fixes.push({ line: a.line, col: a.col, insert: `${params[i]}: ` }));
      return null;
    }
    const byName = new Map<string, Expr>();
    for (const a of args) {
      if (byName.has(a.name!)) { err("E-CALL-02", a, `argument '${a.name}' is given twice`); return null; }
      if (!params.includes(a.name!)) {
        const c = closest(a.name!, params);
        err("E-CALL-02", a, `${what} has no parameter '${a.name}': ${sig}`, c ? { replace_at: `${a.line}:${a.col}`, text: c } : undefined);
        return null;
      }
      byName.set(a.name!, a.value);
    }
    return params.map((p) => byName.get(p)!);
  }

  function stdLookup(e: { module: string; fn: string; line: number; col: number }): string[] | null {
    if (EFFECT_MODULES.has(e.module)) {
      err("E-EFFECT-01", e, `${e.module}.${e.fn}: effects are not supported in this version`);
      return null;
    }
    const mod = STD[e.module];
    if (!mod) {
      if (variants.has(e.module) || types.has(e.module)) err("E-SYNTAX-01", e, `'${e.module}.${e.fn}': types have no members; use the variant name alone or match`);
      else err("E-NAME-01", e, `unknown module '${e.module}' (standard library modules: ${Object.keys(STD).join(", ")})`);
      return null;
    }
    const params = mod[e.fn];
    if (!params) {
      const c = closest(e.fn, Object.keys(mod));
      err("E-CALL-04", e, `${e.module} has no function '${e.fn}'${c ? ` (did you mean ${e.module}.${c}?)` : ""}; available: ${Object.keys(mod).join(", ")}`,
        c ? { replace_at: `${e.line}:${e.col}`, text: `${e.module}.${c}` } : undefined);
      return null;
    }
    return params;
  }

  function ctorInfo(name: string): { fields: string[]; js: string | null } | null {
    if (name in BUILTIN_CTORS) return BUILTIN_CTORS[name]!;
    const v = variants.get(name);
    return v ? { fields: v.fields, js: null } : null;
  }

  function unknownCtor(e: { name: string; line: number; col: number }): void {
    if (types.has(e.name) || BUILTIN_TYPES.has(e.name)) {
      err("E-NAME-01", e, `'${e.name}' is a type, not a value${types.get(e.name)?.body.kind === "record" ? "; write a record literal { field: value, ... }" : ""}`);
    } else if (e.name in STD || EFFECT_MODULES.has(e.name)) {
      err("E-NAME-01", e, `'${e.name}' is a module; call one of its functions, for example ${e.name}.${Object.keys(STD[e.name] ?? { f: 0 })[0]}(...)`);
    } else {
      const c = closest(e.name, [...variants.keys(), ...Object.keys(BUILTIN_CTORS)]);
      err("E-NAME-01", e, `unknown variant '${e.name}'${c ? ` (did you mean ${c}?)` : ""}`, c ? { replace_at: `${e.line}:${e.col}`, text: c } : undefined);
    }
  }

  // ----- expressions -----
  function expr(e: Expr): string {
    const ln = e.line;
    switch (e.kind) {
      case "num": return e.value.startsWith("-") ? `(${e.value})` : e.value;
      case "str": return JSON.stringify(e.value);
      case "bool": return String(e.value);
      case "unit": return "null";
      case "name": {
        if (e.name === "_") { err("E-NAME-01", e, "'_' is only a pattern, not a value"); return "null"; }
        const v = lookup(e.name);
        if (v) return v.js;
        if (fns.has(e.name)) return `$${e.name}`;
        const c = closest(e.name, visibleNames());
        err("E-NAME-01", e, `unknown name '${e.name}'${c ? ` (did you mean ${c}?)` : ""}`, c ? { replace_at: `${e.line}:${e.col}`, text: c } : undefined);
        return "null";
      }
      case "ctor": {
        const info = ctorInfo(e.name);
        if (!info) { unknownCtor(e); return "null"; }
        if (info.fields.length > 0) {
          err("E-CALL-03", e, `${e.name} needs ${info.fields.length === 1 ? "a value" : "fields"}: ${e.name}(${info.fields.join(", ")})`);
          return "null";
        }
        return info.js ?? `R.variant(${JSON.stringify(e.name)}, {})`;
      }
      case "std": {
        const params = stdLookup(e);
        if (!params) return "null";
        const ps = params.map((_, i) => `a${i}`).join(", ");
        return `R.fn(${JSON.stringify(params)}, (${ps}) => R.std.${e.module}_${e.fn}(${ps}${ps ? ", " : ""}${ln}))`;
      }
      case "member": return `R.field(${expr(e.object)}, ${JSON.stringify(e.field)}, ${ln})`;
      case "index": return `R.index(${expr(e.object)}, ${e.index}, ${ln})`;
      case "call": return call(e as Extract<Expr, { kind: "call" }>);
      case "unary":
        return e.op === "-" ? `R.neg(${expr(e.expr)}, ${ln})` : `(!R.bool(${expr(e.expr)}, ${ln}))`;
      case "binary": {
        const l = expr(e.left);
        const r = expr(e.right);
        switch (e.op) {
          case "+": return `R.add(${l}, ${r}, ${ln})`;
          case "-": return `R.sub(${l}, ${r}, ${ln})`;
          case "*": return `R.mul(${l}, ${r}, ${ln})`;
          case "/": return `R.div(${l}, ${r}, ${ln})`;
          case "%": return `R.mod(${l}, ${r}, ${ln})`;
          case "==": return `R.eq(${l}, ${r})`;
          case "!=": return `(!R.eq(${l}, ${r}))`;
          case "&&": return `(R.bool(${l}, ${ln}) && R.bool(${r}, ${ln}))`;
          case "||": return `(R.bool(${l}, ${ln}) || R.bool(${r}, ${ln}))`;
          default: return `(R.lt(${l}, ${r}, ${JSON.stringify(e.op)}, ${ln}) ${e.op} 0)`;
        }
      }
      case "try":
        fnCtx.hasTry = true;
        if (fnCtx.level === 0) err("E-SYNTAX-01", e, "'?' can only be used inside a function");
        return `R.tryOp(${expr(e.expr)}, ${ln})`;
      case "record": {
        const seen = new Set<string>();
        for (const f of e.fields) {
          if (seen.has(f.name)) err("E-NAME-02", f, `field '${f.name}' is given twice`);
          seen.add(f.name);
        }
        const parts = e.fields.map((f) => `${JSON.stringify(f.name)}: ${expr(f.value)}`);
        if (e.spread) parts.unshift(`...R.spread(${expr(e.spread)}, ${ln})`);
        return `({ ${parts.join(", ")} })`;
      }
      case "list": return `[${e.items.map(expr).join(", ")}]`;
      case "tuple": return `[${e.items.map(expr).join(", ")}]`;
      case "lambda": return func(null, e.params, e.ret, e.body, [], [], e);
    }
  }

  function call(e: Extract<Expr, { kind: "call" }>): string {
    const c = e.callee;
    const ln = e.line;
    if (c.kind === "ctor") {
      const info = ctorInfo(c.name);
      if (!info) { unknownCtor(c); e.args.forEach((a) => expr(a.value)); return "null"; }
      if (info.fields.length === 0) {
        err("E-CALL-03", e, `${c.name} has no fields; write ${c.name} without parentheses`);
        return "null";
      }
      const ordered = orderArgs(c.name, info.fields, e.args, e);
      if (!ordered) { e.args.forEach((a) => expr(a.value)); return "null"; }
      const vals = ordered.map(expr);
      if (info.js) return `${info.js}(${vals[0]})`;
      return `R.variant(${JSON.stringify(c.name)}, { ${info.fields.map((f, i) => `${JSON.stringify(f)}: ${vals[i]}`).join(", ")} })`;
    }
    if (c.kind === "std") {
      const params = stdLookup(c);
      if (!params) { e.args.forEach((a) => expr(a.value)); return "null"; }
      const ordered = orderArgs(`${c.module}.${c.fn}`, params, e.args, e);
      if (!ordered) { e.args.forEach((a) => expr(a.value)); return "null"; }
      return `R.std.${c.module}_${c.fn}(${[...ordered.map(expr), String(ln)].join(", ")})`;
    }
    if (c.kind === "name" && !lookup(c.name) && fns.has(c.name)) {
      const f = fns.get(c.name)!;
      const ordered = orderArgs(c.name, f.params.map((p) => p.name), e.args, e);
      if (!ordered) { e.args.forEach((a) => expr(a.value)); return "null"; }
      return `$${c.name}(${ordered.map(expr).join(", ")})`;
    }
    // a function value (lambda, parameter, expression)
    const callee = expr(c);
    if (e.args.length >= 2) {
      if (e.args.some((a) => a.name === null)) {
        err("E-CALL-01", e, "a call with 2 or more arguments names every argument: f(a: ..., b: ...)");
        e.args.forEach((a) => expr(a.value));
        return "null";
      }
      return `R.callNamed(${callee}, { ${e.args.map((a) => `${JSON.stringify(a.name)}: ${expr(a.value)}`).join(", ")} }, ${ln})`;
    }
    return `R.call(${callee}, [${e.args.map((a) => expr(a.value)).join(", ")}], ${ln})`;
  }

  // ----- patterns -----
  function pattern(p: Pattern, acc: string, conds: string[], binds: [string, string, Pattern][]): void {
    switch (p.kind) {
      case "wild": return;
      case "bind": binds.push([p.name, acc, p]); return;
      case "lit": conds.push(`R.eq(${acc}, ${expr(p.value)})`); return;
      case "tuple":
        conds.push(`R.isTuple(${acc}, ${p.items.length})`);
        p.items.forEach((x, i) => pattern(x, `${acc}[${i}]`, conds, binds));
        return;
      case "variant": {
        const builtin: Record<string, [string, string]> = {
          Some: ["R.isSome", "value"], Ok: ["R.isOk", "value"], Err: ["R.isErr", "error"], None: ["R.isNone", ""],
        };
        const info = ctorInfo(p.name);
        if (!info) {
          const c = closest(p.name, [...variants.keys(), ...Object.keys(BUILTIN_CTORS)]);
          err("E-PATTERN-01", p, `unknown variant '${p.name}' in pattern${c ? ` (did you mean ${c}?)` : ""}`);
          conds.push("false");
          return;
        }
        const b = builtin[p.name];
        conds.push(b ? `${b[0]}(${acc})` : `R.isVariant(${acc}, ${JSON.stringify(p.name)})`);
        if (p.args === null) return;
        if (info.fields.length === 0) {
          err("E-PATTERN-01", p, `${p.name} has no fields; write ${p.name} without parentheses`);
          return;
        }
        const access = (f: string) => (b ? `${acc}.${b[1]}` : `${acc}.fields[${JSON.stringify(f)}]`);
        if (info.fields.length === 1) {
          if (p.args.length !== 1) { err("E-PATTERN-01", p, `${p.name} has one field: ${p.name}(${info.fields[0]})`); return; }
          const a = p.args[0]!;
          if (a.name !== null) {
            err("E-PATTERN-01", a, `a variant with one field is matched without the field name: ${p.name}(x), not ${p.name}(${a.name}: x)`, { delete_at: `${a.line}:${a.col}`, text: `${a.name}: ` });
            fixes.push({ line: a.line, col: a.col, delete: `${a.name}:` });
          }
          pattern(a.pattern, access(info.fields[0]!), conds, binds);
          return;
        }
        for (const a of p.args) {
          if (a.name === null) {
            err("E-PATTERN-01", a, `a pattern for a variant with 2 or more fields names them: ${p.name}(${info.fields.map((f) => `${f}: ...`).join(", ")})`);
            return;
          }
          if (!info.fields.includes(a.name)) {
            err("E-PATTERN-01", a, `${p.name} has no field '${a.name}' (fields: ${info.fields.join(", ")})`);
            continue;
          }
          pattern(a.pattern, access(a.name), conds, binds);
        }
      }
    }
  }

  /** Condition and binding statements for a pattern; declares the bound names in the current scope. */
  function patternCode(p: Pattern, acc: string): { cond: string; binds: string } {
    const conds: string[] = [];
    const binds: [string, string, Pattern][] = [];
    pattern(p, acc, conds, binds);
    const seen = new Set<string>();
    const code = binds.map(([name, a, pp]) => {
      if (seen.has(name)) err("E-NAME-02", pp, `'${name}' is bound twice in one pattern`);
      seen.add(name);
      return `const ${declare(name, false, pp)} = ${a};`;
    });
    return { cond: conds.length ? conds.join(" && ") : "true", binds: code.join(" ") };
  }

  // ----- statements -----
  function alwaysReturns(stmts: Stmt[]): boolean {
    const last = stmts.at(-1);
    if (!last) return false;
    if (last.kind === "return") return true;
    if (last.kind === "if") return last.else !== null && alwaysReturns(last.then) && alwaysReturns(last.else);
    if (last.kind === "match") return last.arms.every((a) => alwaysReturns(a.body));
    return false;
  }

  function stmts(list: Stmt[], indent: string): string {
    return list.map((s) => stmt(s, indent)).join("\n");
  }

  function stmt(s: Stmt, ind: string): string {
    const ln = s.line;
    switch (s.kind) {
      case "let": {
        checkTypeAt(s.type, s, tparams);
        const value = expr(s.value);
        const js = declare(s.name, s.mutable, s);
        return `${ind}${s.mutable ? "let" : "const"} ${js} = ${value};`;
      }
      case "assign": {
        const v = lookup(s.name);
        const value = expr(s.value);
        if (!v) {
          err("E-NAME-01", s, fns.has(s.name) ? `'${s.name}' is a function and cannot be assigned` : `unknown name '${s.name}'; declare it first with \`var ${s.name} = ...\``);
          return "";
        }
        if (!v.mutable) {
          err("E-ASSIGN-01", s, `'${s.name}' is immutable; declare it with \`var\` to reassign it`);
          return "";
        }
        if (v.fnLevel !== fnCtx.level) {
          err("E-ASSIGN-02", s, `a lambda cannot assign to '${s.name}' from the enclosing function; use List.fold or a for loop`);
          return "";
        }
        return `${ind}${v.js} = ${value};`;
      }
      case "if": {
        const cond = expr(s.cond);
        const then = withScope(() => stmts(s.then, ind + "  "));
        let out = `${ind}if (R.bool(${cond}, ${ln})) {\n${then}\n${ind}}`;
        if (s.else) {
          const els = withScope(() => stmts(s.else!, ind + "  "));
          out += ` else {\n${els}\n${ind}}`;
        }
        return out;
      }
      case "for": {
        const iter = expr(s.iter);
        return withScope(() => {
          const v = declare(s.name, false, s);
          return `${ind}for (const ${v} of R.list(${iter}, ${ln})) {\n${stmts(s.body, ind + "  ")}\n${ind}}`;
        });
      }
      case "match": {
        const m = `$$m${++counter}`;
        let out = `${ind}{\n${ind}  const ${m} = ${expr(s.subject)};\n`;
        const arms = s.arms.map((a) =>
          withScope(() => {
            const pc = patternCode(a.pattern, m);
            return `if (${pc.cond}) {\n${ind}    ${pc.binds}\n${stmts(a.body, ind + "    ")}\n${ind}  }`;
          })
        );
        const catchAll = s.arms.some((a) => a.pattern.kind === "wild" || a.pattern.kind === "bind");
        out += `${ind}  ${arms.join(" else ")}${catchAll ? "" : ` else R.noMatch(${m}, ${ln});`}\n${ind}}`;
        return out;
      }
      case "return": {
        if (s.value === null) {
          if (!fnCtx.isUnit) err("E-RETURN-02", s, `'return' needs a value: ${fnCtx.name} has a return type`);
          return `${ind}return null;`;
        }
        if (fnCtx.isUnit && s.value.kind !== "unit") err("E-RETURN-02", s, `${fnCtx.name} returns () — add a return type to return a value`);
        return `${ind}return ${expr(s.value)};`;
      }
      case "expr":
        return `${ind}${expr(s.expr)};`;
    }
  }

  // ----- functions -----
  function func(name: string | null, params: Param[], ret: Type | null, body: Stmt[], requires: FnDecl["requires"], ensures: FnDecl["ensures"],
    pos: { line: number; col: number; endLine?: number }): string {
    const outerCtx = fnCtx;
    const label = name ?? "the lambda";
    fnCtx = { isUnit: isUnitType(ret), hasTry: false, level: outerCtx.level + 1, name: label };
    checkTypeAt(ret, pos, tparams);
    try {
      return withScope(() => {
        const ps = params.map((p) => {
          checkTypeAt(p.type, p, tparams);
          return declare(p.name, false, p);
        });
        const req = requires.map((r) => `  if (!R.bool(${expr(r.expr)}, ${r.line})) R.contractFail("requires", ${JSON.stringify(r.text)}, ${r.line}, "", ${JSON.stringify(label)});`);
        let code = stmts(body, "  ");
        if (!fnCtx.isUnit && !alwaysReturns(body)) {
          err("E-RETURN-01", { line: (pos as { endLine?: number }).endLine ?? pos.line, col: 1 }, `${label} must end every path with \`return\``);
        }
        if (fnCtx.isUnit) code += "\n  return null;";
        if (fnCtx.hasTry) code = `  try {\n${code}\n  } catch ($$e) {\n    if ($$e instanceof R.Early) return $$e.value;\n    throw $$e;\n  }`;
        let full = [...req, code].join("\n");
        if (ensures.length > 0) {
          const checks = ensures.map((en) =>
            withScope(() => {
              const pc = patternCode(en.pattern, "$$r");
              return `  if (${pc.cond}) { ${pc.binds} if (!R.bool(${expr(en.expr)}, ${en.line})) R.contractFail("ensures", ${JSON.stringify(en.text)}, ${en.line}, " (result: " + R.show($$r) + ")", ${JSON.stringify(label)}); }`;
            })
          );
          full = [...req, `  const $$r = (() => {\n${code}\n  })();`, ...checks, "  return $$r;"].join("\n");
        }
        const names = JSON.stringify(params.map((p) => p.name));
        if (name === null) return `R.fn(${names}, function (${ps.join(", ")}) {\n${full}\n})`;
        return `function $${name}(${ps.join(", ")}) {\n${full}\n}\nR.fn(${names}, $${name});`;
      });
    } finally {
      fnCtx = outerCtx;
    }
  }

  // ----- module -----
  const out: string[] = [`import * as R from ${JSON.stringify(runtimeUrl)};`];
  for (const it of items) {
    if (it.kind !== "fn") continue;
    tparams = new Set(it.typeParams);
    out.push(func(it.name, it.params, it.ret, it.body, it.requires, it.ensures, it));
    out.push(`export { $${it.name} as ${JSON.stringify("$klar_" + it.name)} };`);
    const grants = parseUses(it, () => {}).map((g) => ({ kind: g.kind, path: g.path }));
    const sig = { params: it.params.map((p) => p.type), ret: it.ret ?? { kind: "tuple", items: [] } };
    out.push(`const $$x_${it.name} = R.exported($${it.name}, ${JSON.stringify(grants)}, ${JSON.stringify(sig)}, $$types);\nexport { $$x_${it.name} as ${JSON.stringify(it.name)} };`);
  }
  // type declarations for the JSON boundary (records, unions, aliases), by name
  const typeTable: Record<string, unknown> = {};
  for (const it of items) {
    if (it.kind !== "type") continue;
    const b = it.body;
    typeTable[it.name] = b.kind === "record" ? { kind: "record", params: it.params, fields: b.fields.map((f) => [f.name, f.type]) }
      : b.kind === "union" ? { kind: "union", params: it.params, variants: b.variants.map((v) => [v.name, v.fields.map((f) => [f.name, f.type])]) }
      : { kind: "alias", params: it.params, type: b.type };
  }
  out.splice(1, 0, `const $$types = ${JSON.stringify(typeTable)};`);
  tparams = new Set();
  const examples: string[] = [];
  for (const it of items) {
    if (it.kind !== "examples") continue;
    if (!fns.has(it.name)) err("E-NAME-01", it, `examples for unknown function '${it.name}'`);
    for (const l of it.lines) {
      fnCtx = { isUnit: false, hasTry: false, level: 0, name: "examples" };
      const e = l.expr;
      const run = e.kind === "binary" && e.op === "=="
        ? `null, [() => ${expr(e.left)}, () => ${expr(e.right)}]`
        : `() => ${expr(e)}`;
      examples.push(`  R.example(${l.line}, ${JSON.stringify(l.text)}, ${run}),`);
    }
  }
  out.push("export function $$setEffects(e) {\n  R.setEffects(e);\n}");
  out.push(`export function $$examples() {\n  return [\n${examples.join("\n")}\n  ];\n}`);
  return { js: out.join("\n\n") + "\n", errors, fixes };
}
