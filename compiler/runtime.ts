// Runtime for JavaScript generated from Klar. Values: Int/Dec = number, Str = string, Bool = boolean,
// () = null, List and tuple = array, record = plain object, Map = KMap, Option/Result/union variants = classes.

export class Panic extends Error {}

export class KSome { value: unknown; constructor(value: unknown) { this.value = value; } }
export class KNone {}
export class KOk { value: unknown; constructor(value: unknown) { this.value = value; } }
export class KErr { error: unknown; constructor(error: unknown) { this.error = error; } }
export class KVariant {
  tag: string;
  fields: Record<string, unknown>;
  constructor(tag: string, fields: Record<string, unknown>) { this.tag = tag; this.fields = fields; }
}
export class KMap { m: Map<unknown, unknown>; constructor(m: Map<unknown, unknown>) { this.m = m; } }
export class Early { value: unknown; constructor(value: unknown) { this.value = value; } }

export const None = new KNone();
export const Some = (v: unknown) => new KSome(v);
export const Ok = (v: unknown) => new KOk(v);
export const Err = (e: unknown) => new KErr(e);
export const variant = (tag: string, fields: Record<string, unknown>) => new KVariant(tag, fields);

export function panic(ln: number, msg: string): never {
  throw new Panic(`line ${ln}: ${msg}`);
}

// ---------- showing values (Klar syntax) ----------

export function typeName(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? "Int" : "Dec";
  if (typeof v === "string") return "Str";
  if (typeof v === "boolean") return "Bool";
  if (v === null) return "()";
  if (Array.isArray(v)) return "List";
  if (v instanceof KSome || v instanceof KNone) return "Option";
  if (v instanceof KOk || v instanceof KErr) return "Result";
  if (v instanceof KVariant) return `variant ${v.tag}`;
  if (v instanceof KMap) return "Map";
  if (typeof v === "function") return "function";
  return "record";
}

export function show(v: unknown, depth = 0): string {
  if (depth > 6) return "...";
  const s = (x: unknown) => show(x, depth + 1);
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v === null) return "()";
  if (v === undefined) return "<no value>";
  if (Array.isArray(v)) return `[${v.map(s).join(", ")}]`;
  if (v instanceof KSome) return `Some(${s(v.value)})`;
  if (v instanceof KNone) return "None";
  if (v instanceof KOk) return `Ok(${s(v.value)})`;
  if (v instanceof KErr) return `Err(${s(v.error)})`;
  if (v instanceof KVariant) {
    const fs = Object.entries(v.fields);
    return fs.length === 0 ? v.tag : `${v.tag}(${fs.map(([k, x]) => `${k}: ${s(x)}`).join(", ")})`;
  }
  if (v instanceof KMap) return `Map {${[...v.m].map(([k, x]) => ` ${s(k)}: ${s(x)}`).join(",")} }`;
  if (typeof v === "function") return "<function>";
  return `{ ${Object.entries(v as object).map(([k, x]) => `${k}: ${s(x)}`).join(", ")} }`;
}

const short = (v: unknown) => {
  const t = show(v);
  return t.length > 80 ? t.slice(0, 77) + "..." : t;
};

// ---------- equality and ordering ----------

export function eq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]));
  if (a.constructor !== b.constructor) return false;
  if (a instanceof KSome || a instanceof KOk) return eq(a.value, (b as KSome).value);
  if (a instanceof KErr) return eq(a.error, (b as KErr).error);
  if (a instanceof KNone) return true;
  if (a instanceof KVariant) return a.tag === (b as KVariant).tag && eq(a.fields, (b as KVariant).fields);
  if (a instanceof KMap) {
    const bm = (b as KMap).m;
    return a.m.size === bm.size && [...a.m].every(([k, v]) => bm.has(k) && eq(v, bm.get(k)));
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && eq((a as any)[k], (b as any)[k]));
}

/** Total order used by sortBy and Map.keys: numbers, strings, booleans, tuples/lists element by element. */
export function cmp(a: unknown, b: unknown, ln: number): number {
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const c = cmp(a[i], b[i], ln);
      if (c !== 0) return c;
    }
    return a.length - b.length;
  }
  return panic(ln, `cannot order ${typeName(a)} and ${typeName(b)} (sort keys must be Int, Dec, Str, Bool or tuples of them)`);
}

// ---------- operators (checked) ----------

const num = (v: unknown, op: string, ln: number): number => {
  if (typeof v !== "number") panic(ln, `'${op}' needs Int or Dec, got ${typeName(v)} ${short(v)}`);
  return v as number;
};

export function add(a: unknown, b: unknown, ln: number): unknown {
  if (typeof a === "number" && typeof b === "number") return a + b;
  if (typeof a === "string" && typeof b === "string") return a + b;
  return panic(ln, `'+' needs two Int, two Dec or two Str, got ${typeName(a)} and ${typeName(b)} (no implicit conversions; use Int.toStr)`);
}
export const sub = (a: unknown, b: unknown, ln: number) => num(a, "-", ln) - num(b, "-", ln);
export const mul = (a: unknown, b: unknown, ln: number) => num(a, "*", ln) * num(b, "*", ln);
export const neg = (a: unknown, ln: number) => -num(a, "-", ln);

function intOperands(a: unknown, b: unknown, op: string, ln: number): [number, number] {
  const x = num(a, op, ln);
  const y = num(b, op, ln);
  if (!Number.isInteger(x) || !Number.isInteger(y)) panic(ln, `'${op}' works on Int only; Dec has no '${op}', use Dec.div`);
  if (y === 0) panic(ln, `integer ${op === "/" ? "division" : "remainder"} by zero`);
  return [x, y];
}
export function div(a: unknown, b: unknown, ln: number): number {
  const [x, y] = intOperands(a, b, "/", ln);
  return Math.trunc(x / y);
}
export function mod(a: unknown, b: unknown, ln: number): number {
  const [x, y] = intOperands(a, b, "%", ln);
  return x % y + 0;
}

export function lt(a: unknown, b: unknown, op: string, ln: number): number {
  if ((typeof a === "number" && typeof b === "number") || (typeof a === "string" && typeof b === "string")) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  return panic(ln, `'${op}' compares two Int, two Dec or two Str, got ${typeName(a)} and ${typeName(b)}`);
}

export function bool(v: unknown, ln: number): boolean {
  if (typeof v !== "boolean") panic(ln, `expected Bool, got ${typeName(v)} ${short(v)}`);
  return v as boolean;
}

export function list(v: unknown, ln: number): unknown[] {
  if (!Array.isArray(v)) panic(ln, `expected a List, got ${typeName(v)} ${short(v)}`);
  return v as unknown[];
}

const str = (v: unknown, what: string, ln: number): string => {
  if (typeof v !== "string") panic(ln, `${what} must be Str, got ${typeName(v)} ${short(v)}`);
  return v as string;
};
const int = (v: unknown, what: string, ln: number): number => {
  if (typeof v !== "number" || !Number.isInteger(v)) panic(ln, `${what} must be Int, got ${typeName(v)} ${short(v)}`);
  return v as number;
};
const fun = (v: unknown, what: string, ln: number): Function => {
  if (typeof v !== "function") panic(ln, `${what} must be a function, got ${typeName(v)}`);
  return v as Function;
};

export function field(obj: unknown, name: string, ln: number): unknown {
  if (obj instanceof KVariant) panic(ln, `${obj.tag} is a union variant; read its fields with match, not '.${name}'`);
  if (obj === null || typeof obj !== "object" || Array.isArray(obj) || obj.constructor !== Object) {
    panic(ln, `'.${name}' needs a record, got ${typeName(obj)} ${short(obj)}`);
  }
  if (!Object.hasOwn(obj as object, name)) {
    panic(ln, `record has no field '${name}' (fields: ${Object.keys(obj as object).join(", ")})`);
  }
  return (obj as Record<string, unknown>)[name];
}

export function index(t: unknown, i: number, ln: number): unknown {
  if (!Array.isArray(t) || i >= t.length) panic(ln, `'.${i}' needs a tuple with at least ${i + 1} items, got ${short(t)}`);
  return (t as unknown[])[i];
}

export function spread(r: unknown, ln: number): object {
  if (r === null || typeof r !== "object" || Array.isArray(r) || r.constructor !== Object) {
    panic(ln, `'...' copies a record, got ${typeName(r)} ${short(r)}`);
  }
  return r as object;
}

export function tryOp(v: unknown, ln: number): unknown {
  if (v instanceof KOk || v instanceof KSome) return v.value;
  if (v instanceof KErr || v instanceof KNone) throw new Early(v);
  return panic(ln, `'?' needs a Result or Option, got ${typeName(v)} ${short(v)}`);
}

// ---------- functions and calls ----------

type KFn = Function & { $params?: string[] };
export function fn<T extends Function>(params: string[], f: T): T {
  (f as KFn).$params = params;
  return f;
}
export function call(f: unknown, args: unknown[], ln: number): unknown {
  return fun(f, "the called value", ln)(...args);
}
export function callNamed(f: unknown, args: Record<string, unknown>, ln: number): unknown {
  const g = fun(f, "the called value", ln) as KFn;
  const names = g.$params;
  if (!names) return g(...Object.values(args));
  for (const k of Object.keys(args)) if (!names.includes(k)) panic(ln, `the function has no parameter '${k}' (parameters: ${names.join(", ")})`);
  return g(...names.map((n) => args[n]));
}

export function noMatch(v: unknown, ln: number): never {
  return panic(ln, `no match arm handles ${short(v)}`);
}

export function contractFail(kind: string, text: string, ln: number, detail = ""): never {
  return panic(ln, `contract violated: ${text}${detail}`);
}

// ---------- pattern tests ----------

export const isSome = (v: unknown) => v instanceof KSome;
export const isNone = (v: unknown) => v instanceof KNone;
export const isOk = (v: unknown) => v instanceof KOk;
export const isErr = (v: unknown) => v instanceof KErr;
export const isVariant = (v: unknown, tag: string) => v instanceof KVariant && v.tag === tag;
export const isTuple = (v: unknown, n: number) => Array.isArray(v) && v.length === n;

// ---------- JSON boundary ----------

export function fromJson(v: unknown): unknown {
  if (v === null || v === undefined) return None;
  if (Array.isArray(v)) return v.map(fromJson);
  if (typeof v === "object" && v.constructor === Object) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromJson(x)]));
  }
  return v;
}

export const upperSnake = (tag: string) => tag.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1_$2").replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1_$2").toUpperCase();

export function toJson(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(toJson);
  if (v instanceof KSome) return toJson(v.value);
  if (v instanceof KNone) return null;
  if (v instanceof KOk) return { ok: true, value: toJson(v.value) };
  if (v instanceof KErr) return { ok: false, error: toJson(v.error) };
  if (v instanceof KVariant) {
    const fs = Object.entries(v.fields);
    if (fs.length === 0) return upperSnake(v.tag);
    return { tag: upperSnake(v.tag), ...Object.fromEntries(fs.map(([k, x]) => [k, toJson(x)])) };
  }
  if (v instanceof KMap) return Object.fromEntries([...v.m].map(([k, x]) => [String(k), toJson(x)]));
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toJson(x)]));
  if (v === undefined) return null;
  return v;
}

/** Wraps a Klar function for callers outside Klar (the benchmark): JSON in, JSON out. */
export function exported(f: Function): Function {
  return (...args: unknown[]) => toJson(f(...args.map((a) => (typeof a === "function" ? a : fromJson(a)))));
}

// ---------- examples ----------

export type ExampleResult = { line: number; text: string; ok: boolean; detail?: string };

export function example(line: number, text: string, run: (() => unknown) | null, sides?: [() => unknown, () => unknown]): ExampleResult {
  try {
    if (sides) {
      const l = sides[0]();
      const r = sides[1]();
      if (eq(l, r)) return { line, text, ok: true };
      return { line, text, ok: false, detail: `left side is ${short(l)}, right side is ${short(r)}` };
    }
    const v = run!();
    if (v === true) return { line, text, ok: true };
    if (typeof v !== "boolean") return { line, text, ok: false, detail: `the line must be a Bool expression, got ${typeName(v)}` };
    return { line, text, ok: false, detail: "the expression is false" };
  } catch (e) {
    if (e instanceof Panic) return { line, text, ok: false, detail: `it stopped: ${e.message}` };
    return { line, text, ok: false, detail: `it crashed: ${(e as Error).message ?? e}` };
  }
}

// ---------- standard library ----------

const cp = (s: string) => [...s];

export const std: Record<string, (...a: any[]) => unknown> = {
  // List
  List_len: (l, ln) => list(l, ln).length,
  List_get: (l, i, ln) => {
    const xs = list(l, ln);
    const n = int(i, "index", ln);
    return n >= 0 && n < xs.length ? Some(xs[n]) : None;
  },
  List_push: (l, item, ln) => [...list(l, ln), item],
  List_concat: (a, b, ln) => [...list(a, ln), ...list(b, ln)],
  List_map: (l, f, ln) => list(l, ln).map((x) => fun(f, "f", ln)(x)),
  List_filter: (l, keep, ln) => list(l, ln).filter((x) => bool(fun(keep, "keep", ln)(x), ln)),
  List_fold: (l, initial, f, ln) => list(l, ln).reduce((acc, x) => fun(f, "f", ln)(acc, x), initial),
  List_sortBy: (l, key, ln) => {
    const k = fun(key, "key", ln);
    return list(l, ln).map((x) => [k(x), x] as const).sort((a, b) => cmp(a[0], b[0], ln)).map((p) => p[1]);
  },
  List_reverse: (l, ln) => [...list(l, ln)].reverse(),
  List_range: (from, to, ln) => {
    const a = int(from, "from", ln);
    const b = int(to, "to", ln);
    return Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  },
  List_contains: (l, item, ln) => list(l, ln).some((x) => eq(x, item)),
  // Map
  Map_empty: () => new KMap(new Map()),
  Map_get: (m, key, ln) => {
    const mm = kmap(m, ln).m;
    return mm.has(mapKey(key, ln)) ? Some(mm.get(key)) : None;
  },
  Map_set: (m, key, value, ln) => new KMap(new Map(kmap(m, ln).m).set(mapKey(key, ln), value)),
  Map_remove: (m, key, ln) => {
    const mm = new Map(kmap(m, ln).m);
    mm.delete(mapKey(key, ln));
    return new KMap(mm);
  },
  Map_keys: (m, ln) => [...kmap(m, ln).m.keys()].sort((a, b) => cmp(a, b, ln)),
  Map_len: (m, ln) => kmap(m, ln).m.size,
  // Str
  Str_len: (t, ln) => cp(str(t, "text", ln)).length,
  Str_chars: (t, ln) => cp(str(t, "text", ln)),
  Str_split: (t, sep, ln) => {
    const s = str(sep, "sep", ln);
    if (s === "") panic(ln, "Str.split: sep must not be empty (use Str.chars)");
    return str(t, "text", ln).split(s);
  },
  Str_join: (parts, sep, ln) => list(parts, ln).map((p) => str(p, "every part", ln)).join(str(sep, "sep", ln)),
  Str_trim: (t, ln) => str(t, "text", ln).trim(),
  Str_lower: (t, ln) => str(t, "text", ln).toLowerCase(),
  Str_upper: (t, ln) => str(t, "text", ln).toUpperCase(),
  Str_contains: (t, part, ln) => str(t, "text", ln).includes(str(part, "part", ln)),
  Str_startsWith: (t, prefix, ln) => str(t, "text", ln).startsWith(str(prefix, "prefix", ln)),
  Str_slice: (t, from, to, ln) => {
    const cs = cp(str(t, "text", ln));
    const clamp = (n: number) => Math.min(Math.max(n, 0), cs.length);
    return cs.slice(clamp(int(from, "from", ln)), clamp(int(to, "to", ln))).join("");
  },
  Str_toInt: (t, ln) => (/^[+-]?[0-9]+$/.test(str(t, "text", ln)) ? Some(Number(t)) : None),
  Str_toDec: (t, ln) => (/^[+-]?[0-9]+(\.[0-9]+)?$/.test(str(t, "text", ln)) ? Some(Number(t)) : None),
  // Int
  Int_toStr: (n, ln) => String(int(n, "n", ln)),
  Int_abs: (n, ln) => Math.abs(int(n, "n", ln)),
  Int_min: (a, b, ln) => Math.min(int(a, "a", ln), int(b, "b", ln)),
  Int_max: (a, b, ln) => Math.max(int(a, "a", ln), int(b, "b", ln)),
  // Dec (approximation with JS numbers in this version)
  Dec_fromInt: (n, ln) => int(n, "n", ln),
  Dec_toStr: (d, ln) => String(num(d, "Dec.toStr", ln)),
  Dec_div: (n, d, places, ln) => {
    const den = num(d, "Dec.div", ln);
    return den === 0 ? None : Some(roundHalfEven(num(n, "Dec.div", ln) / den, int(places, "places", ln)));
  },
  Dec_round: (v, places, ln) => roundHalfEven(num(v, "Dec.round", ln), int(places, "places", ln)),
  Dec_floor: (d, ln) => Math.floor(num(d, "Dec.floor", ln)),
  // Option
  Option_unwrapOr: (o, fallback, ln) => {
    if (o instanceof KSome) return o.value;
    if (o instanceof KNone) return fallback;
    return panic(ln, `Option.unwrapOr needs an Option, got ${typeName(o)}`);
  },
};

function kmap(m: unknown, ln: number): KMap {
  if (!(m instanceof KMap)) panic(ln, `expected a Map, got ${typeName(m)} ${short(m)}`);
  return m as KMap;
}
function mapKey(k: unknown, ln: number): unknown {
  if (typeof k !== "string" && !(typeof k === "number" && Number.isInteger(k))) panic(ln, `Map keys must be Int or Str, got ${typeName(k)}`);
  return k;
}
function roundHalfEven(x: number, places: number): number {
  const f = 10 ** places;
  const y = x * f;
  const r = Math.round(y);
  const fixed = Math.abs(y % 1) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
  return fixed / f;
}
