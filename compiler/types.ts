// Klar type checker: bidirectional checking with unification, plus exhaustive `match`.
// Name and call-rule errors are reported by emit.ts; here unresolved names get the error type,
// which unifies with everything, so one mistake gives one error.
import type { Arg, Expr, Item, Param, Pattern, Stmt, Type, TypeDecl } from "./parse.ts";
import { KlarError } from "./parse.ts";

// ---------- types ----------

export type Ty =
  | { k: "con"; name: string; args: Ty[] }
  | { k: "tuple"; items: Ty[] }
  | { k: "fn"; params: Ty[]; ret: Ty; names?: string[] }
  | { k: "var"; id: number; ref: Ty | null; num: boolean }
  | { k: "param"; name: string }
  | { k: "err" };

const con = (name: string, ...args: Ty[]): Ty => ({ k: "con", name, args });
const INT = con("Int");
const DEC = con("Dec");
const STR = con("Str");
const BOOL = con("Bool");
const UNIT: Ty = { k: "tuple", items: [] };
const ERR: Ty = { k: "err" };
const fnT = (params: Ty[], ret: Ty): Ty => ({ k: "fn", params, ret });

let nextVar = 0;
const fresh = (num = false): Ty => ({ k: "var", id: nextVar++, ref: null, num });

function prune(t: Ty): Ty {
  while (t.k === "var" && t.ref) t = t.ref;
  return t;
}

export function show(t: Ty): string {
  t = prune(t);
  switch (t.k) {
    case "con": return t.args.length ? `${t.name}<${t.args.map(show).join(", ")}>` : t.name;
    case "tuple": return `(${t.items.map(show).join(", ")})`;
    case "fn": return `fn(${t.params.map(show).join(", ")}) -> ${show(t.ret)}`;
    case "var": return t.num ? "Int" : "_";
    case "param": return t.name;
    case "err": return "?";
  }
}

function occurs(v: Ty & { k: "var" }, t: Ty): boolean {
  t = prune(t);
  if (t === v) return true;
  if (t.k === "con") return t.args.some((a) => occurs(v, a));
  if (t.k === "tuple") return t.items.some((a) => occurs(v, a));
  if (t.k === "fn") return t.params.some((a) => occurs(v, a)) || occurs(v, t.ret);
  return false;
}

/** Makes a and b equal; returns false when they cannot be. */
function unify(a: Ty, b: Ty): boolean {
  a = prune(a);
  b = prune(b);
  if (a === b) return true;
  if (a.k === "err" || b.k === "err") return true;
  if (a.k === "var" || b.k === "var") {
    const v = (a.k === "var" ? a : b) as Ty & { k: "var" };
    const o = a.k === "var" ? b : a;
    if (o.k === "var") {
      if (v.num) o.num = true;
      v.ref = o;
      return true;
    }
    if (v.num && !(o.k === "con" && (o.name === "Int" || o.name === "Dec"))) return false;
    if (occurs(v, o)) return false;
    v.ref = o;
    return true;
  }
  if (a.k === "con" && b.k === "con") {
    return a.name === b.name && a.args.length === b.args.length && a.args.every((x, i) => unify(x, b.args[i]!));
  }
  if (a.k === "tuple" && b.k === "tuple") {
    return a.items.length === b.items.length && a.items.every((x, i) => unify(x, b.items[i]!));
  }
  if (a.k === "fn" && b.k === "fn") {
    return a.params.length === b.params.length && a.params.every((x, i) => unify(x, b.params[i]!)) && unify(a.ret, b.ret);
  }
  if (a.k === "param" && b.k === "param") return a.name === b.name;
  return false;
}

/** Unify a copy-free trial: undo the bindings when it fails. */
function tryUnify(a: Ty, b: Ty): boolean {
  const log: { v: Ty & { k: "var" }; num: boolean }[] = [];
  const vars = new Set<Ty & { k: "var" }>();
  const collect = (t: Ty) => {
    t = prune(t);
    if (t.k === "var") vars.add(t);
    else if (t.k === "con") t.args.forEach(collect);
    else if (t.k === "tuple") t.items.forEach(collect);
    else if (t.k === "fn") { t.params.forEach(collect); collect(t.ret); }
  };
  collect(a);
  collect(b);
  for (const v of vars) log.push({ v, num: v.num });
  if (unify(a, b)) return true;
  for (const { v, num } of log) { v.ref = null; v.num = num; }
  return false;
}

function subst(t: Ty, m: Map<string, Ty>): Ty {
  t = prune(t);
  switch (t.k) {
    case "param": return m.get(t.name) ?? t;
    case "con": return t.args.length ? con(t.name, ...t.args.map((a) => subst(a, m))) : t;
    case "tuple": return { k: "tuple", items: t.items.map((a) => subst(a, m)) };
    case "fn": return { k: "fn", params: t.params.map((a) => subst(a, m)), ret: subst(t.ret, m), ...(t.names ? { names: t.names } : {}) };
    default: return t;
  }
}

type Scheme = { params: string[]; ty: Ty };
const instantiate = (s: Scheme): Ty => (s.params.length ? subst(s.ty, new Map(s.params.map((p) => [p, fresh()]))) : s.ty);

// ---------- standard library signatures ----------

const P = (name: string): Ty => ({ k: "param", name });
const [T, U, A, K, V] = ["T", "U", "A", "K", "V"].map(P) as [Ty, Ty, Ty, Ty, Ty];
const L = (t: Ty) => con("List", t);
const O = (t: Ty) => con("Option", t);
const M = (k: Ty, v: Ty) => con("Map", k, v);
const IOERR = con("IoError");
const JSON_T = con("Json");

const STD_TYPES: Record<string, Record<string, Scheme>> = {
  List: {
    len: { params: ["T"], ty: fnT([L(T)], INT) },
    get: { params: ["T"], ty: fnT([L(T), INT], O(T)) },
    push: { params: ["T"], ty: fnT([L(T), T], L(T)) },
    concat: { params: ["T"], ty: fnT([L(T), L(T)], L(T)) },
    map: { params: ["T", "U"], ty: fnT([L(T), fnT([T], U)], L(U)) },
    filter: { params: ["T"], ty: fnT([L(T), fnT([T], BOOL)], L(T)) },
    fold: { params: ["T", "A"], ty: fnT([L(T), A, fnT([A, T], A)], A) },
    sortBy: { params: ["T", "K"], ty: fnT([L(T), fnT([T], K)], L(T)) },
    reverse: { params: ["T"], ty: fnT([L(T)], L(T)) },
    range: { params: [], ty: fnT([INT, INT], L(INT)) },
    contains: { params: ["T"], ty: fnT([L(T), T], BOOL) },
  },
  Map: {
    empty: { params: ["K", "V"], ty: fnT([], M(K, V)) },
    get: { params: ["K", "V"], ty: fnT([M(K, V), K], O(V)) },
    set: { params: ["K", "V"], ty: fnT([M(K, V), K, V], M(K, V)) },
    remove: { params: ["K", "V"], ty: fnT([M(K, V), K], M(K, V)) },
    keys: { params: ["K", "V"], ty: fnT([M(K, V)], L(K)) },
    len: { params: ["K", "V"], ty: fnT([M(K, V)], INT) },
  },
  Str: {
    len: { params: [], ty: fnT([STR], INT) },
    chars: { params: [], ty: fnT([STR], L(STR)) },
    split: { params: [], ty: fnT([STR, STR], L(STR)) },
    join: { params: [], ty: fnT([L(STR), STR], STR) },
    trim: { params: [], ty: fnT([STR], STR) },
    lower: { params: [], ty: fnT([STR], STR) },
    upper: { params: [], ty: fnT([STR], STR) },
    contains: { params: [], ty: fnT([STR, STR], BOOL) },
    startsWith: { params: [], ty: fnT([STR, STR], BOOL) },
    slice: { params: [], ty: fnT([STR, INT, INT], STR) },
    toInt: { params: [], ty: fnT([STR], O(INT)) },
    toDec: { params: [], ty: fnT([STR], O(DEC)) },
  },
  Int: {
    toStr: { params: [], ty: fnT([INT], STR) },
    abs: { params: [], ty: fnT([INT], INT) },
    min: { params: [], ty: fnT([INT, INT], INT) },
    max: { params: [], ty: fnT([INT, INT], INT) },
  },
  Dec: {
    fromInt: { params: [], ty: fnT([INT], DEC) },
    toStr: { params: [], ty: fnT([DEC], STR) },
    div: { params: [], ty: fnT([DEC, DEC, INT], O(DEC)) },
    round: { params: [], ty: fnT([DEC, INT], DEC) },
    floor: { params: [], ty: fnT([DEC], INT) },
  },
  Option: {
    unwrapOr: { params: ["T"], ty: fnT([O(T), T], T) },
  },
  Fs: {
    readText: { params: [], ty: fnT([STR], con("Result", STR, IOERR)) },
    list: { params: [], ty: fnT([STR], con("Result", L(STR), IOERR)) },
    walk: { params: [], ty: fnT([STR], con("Result", L(STR), IOERR)) },
    exists: { params: [], ty: fnT([STR], BOOL) },
    isDir: { params: [], ty: fnT([STR], BOOL) },
    writeText: { params: [], ty: fnT([STR, STR], con("Result", UNIT, IOERR)) },
    appendText: { params: [], ty: fnT([STR, STR], con("Result", UNIT, IOERR)) },
    makeDir: { params: [], ty: fnT([STR], con("Result", UNIT, IOERR)) },
    copy: { params: [], ty: fnT([STR, STR], con("Result", UNIT, IOERR)) },
    remove: { params: [], ty: fnT([STR], con("Result", UNIT, IOERR)) },
  },
  Clock: {
    now: { params: [], ty: fnT([], INT) },
    sleep: { params: [], ty: fnT([INT], UNIT) },
  },
  Random: {
    int: { params: [], ty: fnT([INT, INT], INT) },
  },
  Console: {
    print: { params: [], ty: fnT([STR], UNIT) },
  },
  Json: {
    parse: { params: [], ty: fnT([STR], O(JSON_T)) },
    write: { params: [], ty: fnT([JSON_T, INT], STR) },
  },
};
export const STD_PARAM_NAMES: Record<string, Record<string, string[]>> = {
  List: { len: ["list"], get: ["list", "index"], push: ["list", "item"], concat: ["first", "second"], map: ["list", "f"],
    filter: ["list", "keep"], fold: ["list", "initial", "f"], sortBy: ["list", "key"], reverse: ["list"], range: ["from", "to"],
    contains: ["list", "item"] },
  Map: { empty: [], get: ["map", "key"], set: ["map", "key", "value"], remove: ["map", "key"], keys: ["map"], len: ["map"] },
  Str: { len: ["text"], chars: ["text"], split: ["text", "sep"], join: ["parts", "sep"], trim: ["text"], lower: ["text"],
    upper: ["text"], contains: ["text", "part"], startsWith: ["text", "prefix"], slice: ["text", "from", "to"], toInt: ["text"],
    toDec: ["text"] },
  Int: { toStr: ["n"], abs: ["n"], min: ["a", "b"], max: ["a", "b"] },
  Dec: { fromInt: ["n"], toStr: ["d"], div: ["num", "den", "places"], round: ["value", "places"], floor: ["d"] },
  Option: { unwrapOr: ["option", "fallback"] },
  Fs: { readText: ["path"], list: ["path"], walk: ["path"], exists: ["path"], isDir: ["path"], writeText: ["path", "text"],
    appendText: ["path", "text"], makeDir: ["path"], copy: ["from", "to"], remove: ["path"] },
  Clock: { now: [], sleep: ["ms"] },
  Random: { int: ["from", "to"] },
  Console: { print: ["text"] },
  Json: { parse: ["text"], write: ["value", "indent"] },
};

const BUILTIN_ARITY: Record<string, number> = { Int: 0, Dec: 0, Str: 0, Bool: 0, List: 1, Map: 2, Option: 1, Result: 2 };

// ---------- checker ----------

type Pos = { line: number; col: number };
type VarInfo = { ty: Ty; mutable: boolean };
type Ctor = { name: string; fields: string[]; fieldTys: Ty[] };
type FnCtx = { ret: Ty; name: string } | null;

export function typecheck(items: Item[]): KlarError[] {
  const errors: KlarError[] = [];
  const err = (code: string, pos: Pos, problem: string, fix?: Record<string, string>) => {
    errors.push(new KlarError(code, pos.line, pos.col, problem, fix));
  };

  const types = new Map<string, TypeDecl>();
  const variants = new Map<string, { decl: TypeDecl; index: number }>();
  const fns = new Map<string, Scheme & { names: string[] }>();
  for (const it of items) {
    if (it.kind !== "type" || types.has(it.name)) continue;
    types.set(it.name, it);
    if (it.body.kind === "union") it.body.variants.forEach((v, index) => { if (!variants.has(v.name)) variants.set(v.name, { decl: it, index }); });
  }

  // ----- AST types → Ty -----
  function toTy(t: Type, env: Map<string, Ty>, pos: Pos, depth = 0): Ty {
    if (t.kind === "tuple") return { k: "tuple", items: t.items.map((x) => toTy(x, env, pos, depth)) };
    if (t.kind === "fn") return fnT(t.params.map((x) => toTy(x, env, pos, depth)), toTy(t.ret, env, pos, depth));
    const scoped = env.get(t.name);
    if (scoped) return scoped;
    const args = t.args.map((x) => toTy(x, env, pos, depth));
    const decl = types.get(t.name);
    const arity = decl ? decl.params.length : BUILTIN_ARITY[t.name];
    if (arity === undefined) return ERR; // unknown type: reported by emit
    if (args.length !== arity) {
      err("E-TYPE-01", pos, `${t.name} takes ${arity} type argument${arity === 1 ? "" : "s"}, got ${args.length}${arity ? `: ${t.name}<${decl?.params.join(", ") ?? "T"}>` : ""}`);
      return ERR;
    }
    if (decl && decl.body.kind === "alias") {
      if (depth > 20) return ERR;
      return toTy(decl.body.type, new Map(decl.params.map((p, i) => [p, args[i]!])), pos, depth + 1);
    }
    return con(t.name, ...args);
  }
  const paramEnv = (names: string[]) => new Map(names.map((n) => [n, P(n)]));

  function recordFields(t: Ty): Map<string, Ty> | null {
    t = prune(t);
    if (t.k !== "con") return null;
    const d = types.get(t.name);
    if (!d || d.body.kind !== "record") return null;
    const m = new Map(d.params.map((p, i) => [p, t.args[i]!]));
    const env = paramEnv(d.params);
    return new Map(d.body.fields.map((f) => [f.name, subst(toTy(f.type, env, f), m)]));
  }

  /** Constructors of a finite type, or null (Int, Str, records, functions...). */
  function ctorsOf(t: Ty): Ctor[] | null {
    t = prune(t);
    if (t.k === "tuple") return [{ name: "()", fields: t.items.map((_, i) => String(i)), fieldTys: t.items }];
    if (t.k !== "con") return null;
    if (t.name === "Bool") return [{ name: "true", fields: [], fieldTys: [] }, { name: "false", fields: [], fieldTys: [] }];
    if (t.name === "Option") return [{ name: "Some", fields: ["value"], fieldTys: [t.args[0]!] }, { name: "None", fields: [], fieldTys: [] }];
    if (t.name === "Result") return [{ name: "Ok", fields: ["value"], fieldTys: [t.args[0]!] }, { name: "Err", fields: ["error"], fieldTys: [t.args[1]!] }];
    const d = types.get(t.name);
    if (!d || d.body.kind !== "union") return null;
    const m = new Map(d.params.map((p, i) => [p, t.args[i]!]));
    const env = paramEnv(d.params);
    return d.body.variants.map((v) => ({ name: v.name, fields: v.fields.map((f) => f.name), fieldTys: v.fields.map((f) => subst(toTy(f.type, env, f), m)) }));
  }

  /** The constructor `name` as a function type, with fresh type variables. */
  function ctorScheme(name: string): { fields: string[]; params: Ty[]; ret: Ty } | null {
    if (name === "Some") { const t = fresh(); return { fields: ["value"], params: [t], ret: O(t) }; }
    if (name === "None") return { fields: [], params: [], ret: O(fresh()) };
    if (name === "Ok") { const t = fresh(); return { fields: ["value"], params: [t], ret: con("Result", t, fresh()) }; }
    if (name === "Err") { const e = fresh(); return { fields: ["error"], params: [e], ret: con("Result", fresh(), e) }; }
    const v = variants.get(name);
    if (!v) return null;
    const d = v.decl;
    const vars = d.params.map(() => fresh());
    const m = new Map(d.params.map((p, i) => [p, vars[i]!]));
    const env = paramEnv(d.params);
    const variant = (d.body as { variants: { fields: { name: string; type: Type; line: number; col: number }[] }[] }).variants[v.index]!;
    return { fields: variant.fields.map((f) => f.name), params: variant.fields.map((f) => subst(toTy(f.type, env, f), m)), ret: con(d.name, ...vars) };
  }

  for (const it of items) {
    if (it.kind !== "fn" || fns.has(it.name)) continue;
    const env = paramEnv(it.typeParams);
    const ret = it.ret ? toTy(it.ret, env, it) : UNIT;
    fns.set(it.name, { params: it.typeParams, ty: { k: "fn", params: it.params.map((p) => toTy(p.type, env, p)), ret, names: it.params.map((p) => p.name) }, names: it.params.map((p) => p.name) });
  }

  // ----- helpers for messages -----
  const isCon = (t: Ty, name: string) => { t = prune(t); return t.k === "con" && t.name === name; };
  function hint(expected: Ty, found: Ty): string {
    const e = prune(expected);
    const f = prune(found);
    if (isCon(e, "Dec") && isCon(f, "Int")) return "; convert with Dec.fromInt(...)";
    if (isCon(e, "Int") && isCon(f, "Dec")) return "; convert with Dec.floor(...) or Dec.round(...)";
    if (isCon(e, "Str") && (isCon(f, "Int") || isCon(f, "Dec"))) return `; convert with ${show(f)}.toStr(...)`;
    if (isCon(e, "Option") && e.k === "con" && tryUnifyCopy(e.args[0]!, f)) return "; wrap the value: Some(...)";
    if (isCon(f, "Option") && f.k === "con" && tryUnifyCopy(f.args[0]!, e)) return "; this is an Option: handle None with match, `?` or Option.unwrapOr";
    if (isCon(e, "Result") && e.k === "con" && tryUnifyCopy(e.args[0]!, f)) return "; wrap the value: Ok(...)";
    if (isCon(f, "Result") && f.k === "con" && tryUnifyCopy(f.args[0]!, e)) return "; this is a Result: handle Err with match or `?`";
    if (isCon(e, "List") && isCon(f, "Map")) return "; walk a Map with Map.keys(...)";
    return "";
  }
  // check whether two types could match, without binding anything
  function tryUnifyCopy(a: Ty, b: Ty): boolean {
    const sa = show(a);
    const sb = show(b);
    return sa === sb || sa === "_" || sb === "_";
  }
  function expect(found: Ty, expected: Ty, pos: Pos, what: string): void {
    if (!unify(found, expected)) {
      err("E-TYPE-02", pos, `${what}: expected ${show(expected)}, found ${show(found)}${hint(expected, found)}`);
    }
  }

  // ----- scopes -----
  let scopes: Map<string, VarInfo>[] = [];
  let fnCtx: FnCtx = null;
  const lookup = (name: string): VarInfo | null => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const v = scopes[i]!.get(name);
      if (v) return v;
    }
    return null;
  };
  const declare = (name: string, ty: Ty, mutable = false) => { if (name !== "_") scopes.at(-1)!.set(name, { ty, mutable }); };
  function inScope<R>(f: () => R): R {
    scopes.push(new Map());
    try { return f(); } finally { scopes.pop(); }
  }
  let typeEnv = new Map<string, Ty>();

  // ----- expressions -----
  /** Type of `e`; `expected` (when known) guides literals, constructors, records and lambdas. */
  function infer(e: Expr, expected: Ty | null): Ty {
    switch (e.kind) {
      case "num": return e.value.includes(".") ? DEC : expected && isCon(expected, "Dec") ? DEC : fresh(true);
      case "str": return STR;
      case "bool": return BOOL;
      case "unit": return UNIT;
      case "name": {
        const v = lookup(e.name);
        if (v) return v.ty;
        const f = fns.get(e.name);
        if (f) return instantiate(f);
        return ERR;
      }
      case "ctor": {
        const c = ctorScheme(e.name);
        if (!c || c.fields.length > 0) return ERR;
        if (expected) tryUnify(c.ret, expected);
        return c.ret;
      }
      case "std": {
        const s = STD_TYPES[e.module]?.[e.fn];
        if (!s) return ERR;
        const t = instantiate(s) as Ty & { k: "fn" };
        return { ...t, names: STD_PARAM_NAMES[e.module]![e.fn]! };
      }
      case "member": {
        const ot = prune(infer(e.object, null));
        if (ot.k === "err") return ERR;
        const fields = recordFields(ot);
        if (!fields) {
          const why = ot.k === "var" ? "its type is not known here; add a type annotation"
            : ctorsOf(ot) && ot.k === "con" && types.has(ot.name) ? `${show(ot)} is a union; read its fields with match`
            : `${show(ot)} is not a record`;
          err("E-TYPE-05", e, `'.${e.field}': ${why}`);
          return ERR;
        }
        const ft = fields.get(e.field);
        if (!ft) {
          err("E-TYPE-05", e, `${show(ot)} has no field '${e.field}' (fields: ${[...fields.keys()].join(", ")})`);
          return ERR;
        }
        return ft;
      }
      case "index": {
        const ot = prune(infer(e.object, null));
        if (ot.k === "err") return ERR;
        if (ot.k !== "tuple") {
          err("E-TYPE-05", e, `'.${e.index}' needs a tuple, found ${show(ot)}${ot.k === "var" ? " (add a type annotation)" : ""}`);
          return ERR;
        }
        if (e.index >= ot.items.length) {
          err("E-TYPE-05", e, `${show(ot)} has no field .${e.index} (it has ${ot.items.length})`);
          return ERR;
        }
        return ot.items[e.index]!;
      }
      case "call": return call(e as Extract<Expr, { kind: "call" }>, expected);
      case "unary": {
        if (e.op === "!") { expect(infer(e.expr, BOOL), BOOL, e.expr, "'!' operand"); return BOOL; }
        const t = infer(e.expr, expected);
        numeric(t, e.expr, "'-'");
        return t;
      }
      case "binary": return binary(e as Extract<Expr, { kind: "binary" }>, expected);
      case "try": {
        const t = prune(infer(e.expr, null));
        if (t.k === "err") return ERR;
        const ret = fnCtx ? prune(fnCtx.ret) : null;
        if (isCon(t, "Result") && t.k === "con") {
          if (!ret || !(isCon(ret, "Result") && ret.k === "con")) {
            err("E-TYPE-06", e, `'?' on a Result needs a function that returns Result<_, ${show(t.args[1]!)}>${fnCtx ? `; ${fnCtx.name} returns ${show(fnCtx.ret)}` : ""} (use match instead)`);
          } else if (!unify(t.args[1]!, ret.args[1]!)) {
            err("E-TYPE-06", e, `'?' passes on the error ${show(t.args[1]!)}, but ${fnCtx!.name} returns errors of type ${show(ret.args[1]!)} (use match to convert it)`);
          }
          return t.args[0]!;
        }
        if (isCon(t, "Option") && t.k === "con") {
          if (!ret || !isCon(ret, "Option")) {
            err("E-TYPE-06", e, `'?' on an Option needs a function that returns an Option${fnCtx ? `; ${fnCtx.name} returns ${show(fnCtx.ret)}` : ""} (use match or Option.unwrapOr instead)`);
          }
          return t.args[0]!;
        }
        err("E-TYPE-06", e, `'?' needs a Result or an Option, found ${show(t)}`);
        return ERR;
      }
      case "record": return record(e as Extract<Expr, { kind: "record" }>, expected);
      case "list": {
        const exp = expected ? prune(expected) : null;
        const elem = exp && isCon(exp, "List") && exp.k === "con" ? exp.args[0]! : fresh();
        e.items.forEach((x, i) => expect(infer(x, elem), elem, x, `list item ${i + 1}`));
        return L(elem);
      }
      case "tuple": {
        const exp = expected ? prune(expected) : null;
        const hints = exp && exp.k === "tuple" && exp.items.length === e.items.length ? exp.items : null;
        return { k: "tuple", items: e.items.map((x, i) => infer(x, hints ? hints[i]! : null)) };
      }
      case "lambda": {
        const params = e.params.map((p) => toTy(p.type, typeEnv, p));
        const ret = e.ret ? toTy(e.ret, typeEnv, e) : UNIT;
        const t: Ty = { k: "fn", params, ret, names: e.params.map((p) => p.name) };
        const exp = expected ? prune(expected) : null;
        if (exp && exp.k === "fn" && exp.params.length === params.length) {
          // check the declared parameter types against the expected ones, with a precise message
          params.forEach((p, i) => {
            if (!unify(p, exp.params[i]!)) err("E-TYPE-02", e.params[i]!, `lambda parameter '${e.params[i]!.name}': expected ${show(exp.params[i]!)}, found ${show(p)}`);
          });
          if (!unify(ret, exp.ret)) err("E-TYPE-02", e, `lambda return type: expected ${show(exp.ret)}, found ${show(ret)}${e.ret ? "" : " (add -> Type to the lambda)"}`);
        }
        body(e.params, params, ret, e.body, "the lambda");
        return t;
      }
    }
  }

  function numeric(t: Ty, pos: Pos, what: string, allowStr = false): boolean {
    const p = prune(t);
    if (p.k === "err" || (p.k === "var" && p.num)) return true;
    if (p.k === "con" && (p.name === "Int" || p.name === "Dec" || (allowStr && p.name === "Str"))) return true;
    if (p.k === "var") {
      if (!allowStr) { unify(p, fresh(true)); return true; }
      return true;
    }
    err("E-TYPE-04", pos, `${what} needs ${allowStr ? "Int, Dec or Str" : "Int or Dec"}, found ${show(p)}`);
    return false;
  }

  function binary(e: Extract<Expr, { kind: "binary" }>, expected: Ty | null): Ty {
    const op = e.op;
    if (op === "&&" || op === "||") {
      expect(infer(e.left, BOOL), BOOL, e.left, `'${op}' operand`);
      expect(infer(e.right, BOOL), BOOL, e.right, `'${op}' operand`);
      return BOOL;
    }
    const arith = ["+", "-", "*", "/", "%"].includes(op);
    const hintTy = arith ? expected : null;
    const l = infer(e.left, hintTy);
    const r = infer(e.right, prune(l).k === "var" ? hintTy : l);
    if (!unify(l, r)) {
      const pl = prune(l);
      const pr = prune(r);
      let fix = "";
      if (op === "+" && (isCon(pl, "Str") || isCon(pr, "Str"))) fix = "; there are no implicit conversions: use Int.toStr(...) or Dec.toStr(...)";
      else if ((isCon(pl, "Int") && isCon(pr, "Dec")) || (isCon(pl, "Dec") && isCon(pr, "Int"))) fix = "; convert the Int with Dec.fromInt(...)";
      else fix = hint(pr, pl) || hint(pl, pr);
      err("E-TYPE-04", e, `'${op}' needs two operands of the same type, found ${show(pl)} and ${show(pr)}${fix}`);
      return arith ? ERR : BOOL;
    }
    if (op === "==" || op === "!=") {
      const t = prune(l);
      if (t.k === "fn") err("E-TYPE-04", e, "functions cannot be compared");
      return BOOL;
    }
    if (op === "<" || op === "<=" || op === ">" || op === ">=") {
      numeric(l, e, `'${op}'`, true);
      return BOOL;
    }
    if (op === "+") { numeric(l, e, "'+'", true); return l; }
    if (op === "/" || op === "%") {
      if (isCon(l, "Dec")) {
        err("E-TYPE-04", e, `'${op}' works on Int only; Dec has no '${op}'${op === "/" ? ": use Dec.div(num: ..., den: ..., places: ...)" : ""}`);
        return ERR;
      }
      expect(l, INT, e, `'${op}' operand`);
      return INT;
    }
    numeric(l, e, `'${op}'`);
    return l;
  }

  function record(e: Extract<Expr, { kind: "record" }>, expected: Ty | null): Ty {
    let target: Ty | null = null;
    if (e.spread) {
      target = prune(infer(e.spread, expected));
      if (target.k === "err") { e.fields.forEach((f) => infer(f.value, null)); return ERR; }
      if (!recordFields(target)) {
        err("E-TYPE-03", e.spread, `'...' copies a record, found ${show(target)}`);
        return ERR;
      }
    } else if (expected && recordFields(expected)) {
      target = prune(expected);
    } else {
      // no expected record type: the one declared record type with exactly these fields
      const names = e.fields.map((f) => f.name).sort().join(",");
      const matches = [...types.values()].filter((d) => d.body.kind === "record" && d.body.fields.map((f) => f.name).sort().join(",") === names);
      if (matches.length === 1) {
        const d = matches[0]!;
        target = con(d.name, ...d.params.map(() => fresh()));
      } else {
        const exp = expected ? prune(expected) : null;
        if (exp && exp.k !== "var" && exp.k !== "err") {
          err("E-TYPE-02", e, `expected ${show(exp)}, found a record literal`);
        } else {
          err("E-TYPE-03", e, matches.length === 0
            ? `no record type has exactly the fields ${names.split(",").join(", ")}; declare one with \`type\``
            : `the type of this record literal is ambiguous (${matches.map((d) => d.name).join(", ")}); add a type annotation, for example let x: ${matches[0]!.name} = ...`);
        }
        e.fields.forEach((f) => infer(f.value, null));
        return ERR;
      }
    }
    const fields = recordFields(target)!;
    for (const f of e.fields) {
      const ft = fields.get(f.name);
      if (!ft) {
        err("E-TYPE-03", f, `${show(target)} has no field '${f.name}' (fields: ${[...fields.keys()].join(", ")})`);
        infer(f.value, null);
        continue;
      }
      expect(infer(f.value, ft), ft, f, `field '${f.name}' of ${show(target)}`);
    }
    if (!e.spread) {
      const given = new Set(e.fields.map((f) => f.name));
      const missing = [...fields.keys()].filter((n) => !given.has(n));
      if (missing.length) err("E-TYPE-03", e, `record ${show(target)} is missing field${missing.length > 1 ? "s" : ""} ${missing.join(", ")}`);
    }
    return target;
  }

  /** Arguments in parameter order, or null when emit already reported a call-rule error. */
  function ordered(params: string[], args: Arg[]): Expr[] | null {
    if (args.length !== params.length) return null;
    if (params.length === 1) return args[0]!.name === null ? [args[0]!.value] : null;
    if (args.some((a) => a.name === null)) return null;
    const out: Expr[] = [];
    for (const p of params) {
      const a = args.find((x) => x.name === p);
      if (!a) return null;
      out.push(a.value);
    }
    return out;
  }

  function checkArgs(what: string, names: string[], params: Ty[], args: Arg[], ret: Ty, expected: Ty | null, pos: Pos): Ty {
    if (expected) tryUnify(ret, expected); // the expected result type guides the arguments (records, None, [])
    const exprs = ordered(names, args);
    if (!exprs) { args.forEach((a) => infer(a.value, null)); return ERR; }
    exprs.forEach((x, i) => {
      const pt = params[i]!;
      const label = names.length === 1 ? `argument of ${what}` : `argument '${names[i]}' of ${what}`;
      expect(infer(x, pt), pt, x, label);
    });
    void pos;
    return ret;
  }

  function call(e: Extract<Expr, { kind: "call" }>, expected: Ty | null): Ty {
    const c = e.callee;
    if (c.kind === "ctor") {
      const s = ctorScheme(c.name);
      if (!s || s.fields.length === 0) { e.args.forEach((a) => infer(a.value, null)); return ERR; }
      return checkArgs(c.name, s.fields, s.params, e.args, s.ret, expected, e);
    }
    if (c.kind === "std") {
      const s = STD_TYPES[c.module]?.[c.fn];
      if (!s) { e.args.forEach((a) => infer(a.value, null)); return ERR; }
      const t = instantiate(s) as Ty & { k: "fn" };
      const names = STD_PARAM_NAMES[c.module]![c.fn]!;
      const ret = checkArgs(`${c.module}.${c.fn}`, names, t.params, e.args, t.ret, expected, e);
      stdConstraints(c, t, e);
      return ret;
    }
    if (c.kind === "name" && !lookup(c.name) && fns.has(c.name)) {
      const f = fns.get(c.name)!;
      const t = instantiate(f) as Ty & { k: "fn" };
      return checkArgs(c.name, f.names, t.params, e.args, t.ret, expected, e);
    }
    const ft = prune(infer(c, null));
    if (ft.k === "err") { e.args.forEach((a) => infer(a.value, null)); return ERR; }
    if (ft.k !== "fn") {
      err("E-TYPE-07", c, `${show(ft)} is not a function and cannot be called`);
      e.args.forEach((a) => infer(a.value, null));
      return ERR;
    }
    if (ft.params.length !== e.args.length) {
      err("E-TYPE-07", e, `the function takes ${ft.params.length} argument${ft.params.length === 1 ? "" : "s"} (${show(ft)}), got ${e.args.length}`);
      e.args.forEach((a) => infer(a.value, null));
      return ERR;
    }
    // named arguments of a function value: by its parameter names when known, otherwise in written order
    let exprs = e.args.map((a) => a.value);
    if (ft.names && e.args.length >= 2 && e.args.every((a) => a.name && ft.names!.includes(a.name))) {
      exprs = ft.names.map((n) => e.args.find((a) => a.name === n)!.value);
    }
    exprs.forEach((x, i) => expect(infer(x, ft.params[i]!), ft.params[i]!, x, `argument ${i + 1}`));
    if (expected) tryUnify(ft.ret, expected);
    return ft.ret;
  }

  function orderable(t: Ty): boolean {
    t = prune(t);
    if (t.k === "var" || t.k === "err") return true;
    if (t.k === "tuple") return t.items.every(orderable);
    return t.k === "con" && ["Int", "Dec", "Str", "Bool"].includes(t.name);
  }
  function stdConstraints(c: { module: string; fn: string }, t: Ty & { k: "fn" }, pos: Pos): void {
    if (c.module === "List" && c.fn === "sortBy") {
      const key = prune((prune(t.params[1]!) as Ty & { k: "fn" }).ret ?? ERR);
      if (!orderable(key)) err("E-TYPE-09", pos, `List.sortBy: the key must be Int, Dec, Str, Bool or a tuple of them, found ${show(key)}`);
    }
    if (c.module === "Map") {
      const m = prune(c.fn === "empty" ? t.ret : t.params[0]!);
      if (m.k === "con" && m.name === "Map") {
        const k = prune(m.args[0]!);
        if (!(k.k === "var" || k.k === "err" || isCon(k, "Int") || isCon(k, "Str"))) {
          err("E-TYPE-09", pos, `Map keys must be Int or Str, found ${show(k)}`);
        }
      }
    }
  }

  // ----- patterns -----
  function pattern(p: Pattern, t: Ty): void {
    switch (p.kind) {
      case "wild": return;
      case "bind": declare(p.name, t); return;
      case "lit": expect(infer(p.value, t), t, p, "pattern"); return;
      case "tuple": {
        const items = p.items.map(() => fresh());
        if (!unify(t, { k: "tuple", items })) {
          err("E-TYPE-02", p, `pattern: expected ${show(t)}, found a tuple of ${p.items.length}`);
          p.items.forEach((x) => pattern(x, ERR));
          return;
        }
        p.items.forEach((x, i) => pattern(x, items[i]!));
        return;
      }
      case "variant": {
        const s = ctorScheme(p.name);
        if (!s) { (p.args ?? []).forEach((a) => pattern(a.pattern, ERR)); return; }
        if (!unify(s.ret, t)) {
          const pt = prune(t);
          const options = ctorsOf(pt)?.map((c) => c.name).join(", ");
          err("E-TYPE-02", p, `pattern ${p.name} does not fit ${show(pt)}${options ? ` (its variants: ${options})` : ""}`);
          (p.args ?? []).forEach((a) => pattern(a.pattern, ERR));
          return;
        }
        if (!p.args) return;
        if (s.fields.length === 1) {
          if (p.args[0]) pattern(p.args[0].pattern, s.params[0]!);
          return;
        }
        for (const a of p.args) {
          const i = a.name === null ? -1 : s.fields.indexOf(a.name);
          pattern(a.pattern, i >= 0 ? s.params[i]! : ERR);
        }
      }
    }
  }

  // ----- exhaustiveness (usefulness over pattern matrices) -----
  type NP = { k: "w" } | { k: "c"; name: string; args: NP[] } | { k: "l"; value: string };
  const W: NP = { k: "w" };
  function norm(p: Pattern, t: Ty): NP {
    switch (p.kind) {
      case "wild": case "bind": return W;
      case "lit": {
        const v = p.value;
        if (v.kind === "bool") return { k: "c", name: String(v.value), args: [] };
        if (v.kind === "unit") return { k: "c", name: "()", args: [] };
        return { k: "l", value: v.kind === "str" ? JSON.stringify(v.value) : v.kind === "num" ? String(Number(v.value)) : "?" };
      }
      case "tuple": {
        const pt = prune(t);
        const tys = pt.k === "tuple" ? pt.items : p.items.map(() => ERR);
        return { k: "c", name: "()", args: p.items.map((x, i) => norm(x, tys[i] ?? ERR)) };
      }
      case "variant": {
        const ctor = ctorsOf(t)?.find((c) => c.name === p.name);
        if (!ctor) return W; // type error already reported
        if (!p.args) return { k: "c", name: p.name, args: ctor.fields.map(() => W) };
        if (ctor.fields.length === 1) return { k: "c", name: p.name, args: [p.args[0] ? norm(p.args[0].pattern, ctor.fieldTys[0]!) : W] };
        return {
          k: "c", name: p.name,
          args: ctor.fields.map((f, i) => {
            const a = p.args!.find((x) => x.name === f);
            return a ? norm(a.pattern, ctor.fieldTys[i]!) : W;
          }),
        };
      }
    }
  }
  function specialize(rows: NP[][], name: string, arity: number): NP[][] {
    const out: NP[][] = [];
    for (const r of rows) {
      const h = r[0]!;
      if (h.k === "w") out.push([...new Array(arity).fill(W), ...r.slice(1)]);
      else if (h.k === "c" && h.name === name) out.push([...h.args, ...r.slice(1)]);
      else if (h.k === "l" && h.value === name) out.push(r.slice(1));
    }
    return out;
  }
  const defaults = (rows: NP[][]) => rows.filter((r) => r[0]!.k === "w").map((r) => r.slice(1));

  /** A value not matched by any row, as patterns per column, or null when the rows are exhaustive. */
  function witness(rows: NP[][], tys: Ty[], depth = 0): NP[] | null {
    if (tys.length === 0) return rows.length === 0 ? [] : null;
    if (depth > 30) return null;
    const [t, ...rest] = tys as [Ty, ...Ty[]];
    const ctors = ctorsOf(t);
    const heads = new Set(rows.map((r) => r[0]!).filter((h) => h.k === "c").map((h) => (h as { name: string }).name));
    if (ctors && ctors.every((c) => heads.has(c.name))) {
      for (const c of ctors) {
        const w = witness(specialize(rows, c.name, c.fieldTys.length), [...c.fieldTys, ...rest], depth + 1);
        if (w) return [{ k: "c", name: c.name, args: w.slice(0, c.fieldTys.length) }, ...w.slice(c.fieldTys.length)];
      }
      return null;
    }
    const w = witness(defaults(rows), rest, depth + 1);
    if (!w) return null;
    const missing = ctors?.find((c) => !heads.has(c.name));
    if (missing && heads.size > 0) return [{ k: "c", name: missing.name, args: missing.fieldTys.map(() => W) }, ...w];
    return [W, ...w];
  }
  function useful(rows: NP[][], q: NP[], tys: Ty[], depth = 0): boolean {
    if (q.length === 0) return rows.length === 0;
    if (depth > 30) return true;
    const [h, ...qr] = q as [NP, ...NP[]];
    const [t, ...tr] = tys as [Ty, ...Ty[]];
    if (h.k === "c") {
      const ctor = ctorsOf(t)?.find((c) => c.name === h.name);
      const ftys = ctor ? ctor.fieldTys : h.args.map(() => ERR);
      return useful(specialize(rows, h.name, h.args.length), [...h.args, ...qr], [...ftys, ...tr], depth + 1);
    }
    if (h.k === "l") return useful(specialize(rows, h.value, 0), qr, tr, depth + 1);
    const ctors = ctorsOf(t);
    const heads = new Set(rows.map((r) => r[0]!).filter((x) => x.k === "c").map((x) => (x as { name: string }).name));
    if (ctors && ctors.every((c) => heads.has(c.name))) {
      return ctors.some((c) => useful(specialize(rows, c.name, c.fieldTys.length), [...c.fieldTys.map(() => W), ...qr], [...c.fieldTys, ...tr], depth + 1));
    }
    return useful(defaults(rows), qr, tr, depth + 1);
  }
  function showNP(p: NP, t: Ty): string {
    if (p.k === "w") return "_";
    if (p.k === "l") return p.value;
    if (p.name === "()") {
      const pt = prune(t);
      const tys = pt.k === "tuple" ? pt.items : [];
      return `(${p.args.map((a, i) => showNP(a, tys[i] ?? ERR)).join(", ")})`;
    }
    if (p.args.length === 0) return p.name;
    const ctor = ctorsOf(t)?.find((c) => c.name === p.name);
    if (!ctor) return p.name;
    if (p.args.length === 1) return `${p.name}(${showNP(p.args[0]!, ctor.fieldTys[0]!)})`;
    return `${p.name}(${p.args.map((a, i) => `${ctor.fields[i]}: ${showNP(a, ctor.fieldTys[i]!)}`).join(", ")})`;
  }
  function exhaustive(s: Extract<Stmt, { kind: "match" }>, t: Ty): void {
    if (prune(t).k === "err") return;
    const rows: NP[][] = [];
    for (const a of s.arms) {
      const np = norm(a.pattern, t);
      if (!useful(rows, [np], [t])) err("E-MATCH-02", a, "this match arm can never run: earlier arms already cover it");
      rows.push([np]);
    }
    const w = witness(rows, [t]);
    if (w) {
      const text = showNP(w[0]!, t);
      const last = s.arms.at(-1);
      err("E-MATCH-01", s, `match does not handle ${text === "_" ? "every value" : text}${text === "_" ? ` of ${show(t)}; add a \`_\` arm` : ""}`,
        { insert_after_line: String(last ? last.line : s.line), text: `${text} => { ... }` });
    }
  }

  // ----- statements -----
  function stmts(list: Stmt[]): void {
    for (const s of list) stmt(s);
  }
  function stmt(s: Stmt): void {
    switch (s.kind) {
      case "let": {
        const ann = s.type ? toTy(s.type, typeEnv, s) : null;
        const t = infer(s.value, ann);
        if (ann) expect(t, ann, s.value, `the value of '${s.name}'`);
        const pt = prune(t);
        if (!ann && s.name !== "_" && pt.k === "tuple" && pt.items.length === 0 && s.value.kind === "call") {
          err("E-TYPE-08", s.value, `this call returns (), so '${s.name}' would hold no value`);
        }
        declare(s.name, ann ?? t, s.mutable);
        return;
      }
      case "assign": {
        const v = lookup(s.name);
        const t = infer(s.value, v ? v.ty : null);
        if (v) expect(t, v.ty, s.value, `the new value of '${s.name}'`);
        return;
      }
      case "if": {
        expect(infer(s.cond, BOOL), BOOL, s.cond, "the condition of if");
        inScope(() => stmts(s.then));
        if (s.else) inScope(() => stmts(s.else!));
        return;
      }
      case "for": {
        const it = prune(infer(s.iter, null));
        let elem: Ty = ERR;
        if (isCon(it, "List") && it.k === "con") elem = it.args[0]!;
        else if (it.k === "var") { elem = fresh(); unify(it, L(elem)); }
        else if (it.k !== "err") err("E-TYPE-02", s.iter, `for walks a List, found ${show(it)}${isCon(it, "Map") ? "; walk Map.keys(...)" : isCon(it, "Str") ? "; walk Str.chars(...)" : ""}`);
        inScope(() => { declare(s.name, elem); stmts(s.body); });
        return;
      }
      case "match": {
        const t = infer(s.subject, null);
        for (const a of s.arms) inScope(() => { pattern(a.pattern, t); stmts(a.body); });
        exhaustive(s, t);
        return;
      }
      case "return": {
        if (!fnCtx) return;
        if (s.value === null) return; // emit checks return without value
        expect(infer(s.value, fnCtx.ret), fnCtx.ret, s.value, `return value of ${fnCtx.name}`);
        return;
      }
      case "expr": {
        const t = prune(infer(s.expr, null));
        if (t.k === "err" || (t.k === "tuple" && t.items.length === 0)) return;
        const e = s.expr;
        const what = e.kind === "call" && e.callee.kind === "std" ? `${e.callee.module}.${e.callee.fn}` : e.kind === "call" && e.callee.kind === "name" ? e.callee.name : "this expression";
        const immut = e.kind === "call" && e.callee.kind === "std" && ["push", "concat", "set", "remove", "reverse", "map", "filter", "sortBy"].includes(e.callee.fn);
        err("E-TYPE-08", e, `the result of ${what} (${show(t)}) is not used${immut ? "; lists and maps are immutable, so assign the result: x = " + what + "(...)" : ""}`);
      }
    }
  }

  function body(params: Param[], tys: Ty[], ret: Ty, list: Stmt[], name: string): void {
    const outer = fnCtx;
    const outerScopes = scopes;
    fnCtx = { ret, name };
    scopes = [...scopes, new Map()];
    try {
      params.forEach((p, i) => declare(p.name, tys[i]!));
      stmts(list);
    } finally {
      fnCtx = outer;
      scopes = outerScopes;
    }
  }

  // ----- top level -----
  for (const it of items) {
    if (it.kind !== "fn") continue;
    const f = fns.get(it.name);
    if (!f) continue;
    typeEnv = paramEnv(it.typeParams);
    const t = f.ty as Ty & { k: "fn" };
    const outerScopes = scopes;
    scopes = [new Map()];
    it.params.forEach((p, i) => declare(p.name, t.params[i]!));
    fnCtx = { ret: t.ret, name: it.name };
    for (const r of it.requires) expect(infer(r.expr, BOOL), BOOL, r.expr, "requires");
    for (const en of it.ensures) {
      inScope(() => {
        pattern(en.pattern, t.ret);
        fnCtx = null; // `?` makes no sense in a contract
        expect(infer(en.expr, BOOL), BOOL, en.expr, "ensures");
        fnCtx = { ret: t.ret, name: it.name };
      });
    }
    fnCtx = null;
    scopes = outerScopes;
    body(it.params, t.params, t.ret, it.body, it.name);
  }
  typeEnv = new Map();
  for (const it of items) {
    if (it.kind !== "examples") continue;
    scopes = [new Map()];
    fnCtx = null;
    for (const l of it.lines) expect(infer(l.expr, BOOL), BOOL, l.expr, "an example line");
  }
  return errors;
}

