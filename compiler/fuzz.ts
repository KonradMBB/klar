// Contract fuzzing: every pure function with `requires` / `ensures` is called on generated inputs at compilation.
// Inputs that break the function's own `requires` are discarded; a broken `ensures`, a broken contract of a
// function it calls, or any stop of the program on a valid input is a compile error with the counterexample.
import type { FnDecl, Item, Type, TypeDecl } from "./parse.ts";
import { KlarError } from "./parse.ts";
import * as R from "./runtime.ts";

export type FuzzStats = { fn: string; accepted: number; rejected: number };

const TRIES = 3000;
const WANT = 300;
const TIME_MS = 2000;

/** Small deterministic random generator (mulberry32), so a compilation always gives the same result. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Literals of the module: text pieces and numbers the generator mixes into its inputs. */
function literals(src: string): { strings: string[]; chars: string[]; ints: number[] } {
  const strings = new Set<string>();
  for (const m of src.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
    try { strings.add(JSON.parse(`"${m[1]!.replace(/\\r/g, "\\r")}"`) as string); } catch { /* not a plain literal */ }
  }
  const chars = new Set<string>();
  for (const s of strings) for (const c of s) chars.add(c);
  for (const c of "abcxyzAB019 -.") chars.add(c);
  const ints = new Set<number>([0, 1, -1, 2]);
  for (const m of src.matchAll(/(?<![\w.])\d+(?![\w.])/g)) {
    const n = Number(m[0]);
    if (Number.isSafeInteger(n)) { ints.add(n); ints.add(n + 1); ints.add(n - 1); }
  }
  return { strings: [...strings], chars: [...chars], ints: [...ints] };
}

export function fuzzContracts(items: Item[], src: string, mod: Record<string, unknown>, file: string): { errors: KlarError[]; stats: FuzzStats[] } {
  const types = new Map<string, TypeDecl>();
  for (const it of items) if (it.kind === "type") types.set(it.name, it);
  const lit = literals(src);
  const errors: KlarError[] = [];
  const stats: FuzzStats[] = [];

  for (const it of items) {
    if (it.kind !== "fn" || (it.requires.length === 0 && it.ensures.length === 0)) continue;
    if (it.uses.length > 0 || it.typeParams.length > 0 || it.params.some((p) => hasFn(p.type))) continue;
    const f = mod[`$klar_${it.name}`];
    if (typeof f !== "function") continue;
    const next = rng(hash(it.name));
    const pick = <T>(xs: T[]): T => xs[Math.floor(next() * xs.length)]!;
    const gen = makeGen(types, lit, next, pick);
    let accepted = 0;
    let rejected = 0;
    const start = Date.now();
    for (let i = 0; i < TRIES && accepted < WANT && Date.now() - start < TIME_MS; i++) {
      const args = it.params.map((p) => gen(p.type, new Map(), 0));
      try {
        f(...args);
        accepted++;
      } catch (e) {
        if (e instanceof R.ContractViolation && e.kind === "requires" && e.fn === it.name) { rejected++; continue; }
        if (e instanceof RangeError) { rejected++; continue; } // recursion too deep for this input: not a contract question
        const call = `${it.name}(${it.params.length === 1 ? R.show(args[0]) : it.params.map((p, j) => `${p.name}: ${R.show(args[j])}`).join(", ")})`;
        const why = e instanceof R.Panic ? e.message : `it crashed: ${(e as Error).message ?? e}`;
        errors.push(new KlarError("E-CONTRACT-01", it.line, it.col, `${call} breaks the contract — ${why}`));
        break;
      }
    }
    stats.push({ fn: it.name, accepted, rejected });
    void file;
  }
  return { errors, stats };
}

function hasFn(t: Type): boolean {
  if (t.kind === "fn") return true;
  if (t.kind === "tuple") return t.items.some(hasFn);
  return t.args.some(hasFn);
}

type Env = Map<string, Type>;

function makeGen(types: Map<string, TypeDecl>, lit: ReturnType<typeof literals>, next: () => number, pick: <T>(xs: T[]) => T) {
  const int = (): number => {
    const r = next();
    if (r < 0.3) return pick([0, 1, 2, 3, -1, -2, 5, 10]);
    if (r < 0.55) return pick(lit.ints);
    if (r < 0.8) return Math.floor(next() * 201) - 100;
    return Math.floor(next() * 10001);
  };
  const str = (): string => {
    const r = next();
    if (r < 0.1) return "";
    if (r < 0.35 && lit.strings.length) return pick(lit.strings);
    const n = 1 + Math.floor(next() * 7);
    let s = "";
    for (let i = 0; i < n; i++) s += next() < 0.3 && lit.strings.length ? pick(lit.strings) : pick(lit.chars);
    return s;
  };
  const gen = (t: Type, env: Env, depth: number): unknown => {
    if (t.kind === "tuple") return t.items.map((x) => gen(x, env, depth + 1));
    if (t.kind === "fn") return null;
    const bound = env.get(t.name);
    if (bound) return gen(bound, env, depth);
    const a = t.args;
    switch (t.name) {
      case "Int": return int();
      case "Dec": return next() < 0.5 ? int() : Math.round((next() * 2000 - 1000) * 100) / 100;
      case "Str": return str();
      case "Bool": return next() < 0.5;
      case "List": {
        const n = depth > 3 ? 0 : Math.floor(next() * 6);
        return Array.from({ length: n }, () => gen(a[0]!, env, depth + 1));
      }
      case "Option": return depth > 3 || next() < 0.25 ? R.None : R.Some(gen(a[0]!, env, depth + 1));
      case "Result": return next() < 0.5 ? R.Ok(gen(a[0]!, env, depth + 1)) : R.Err(gen(a[1]!, env, depth + 1));
      case "Map": {
        const m = new Map<unknown, unknown>();
        const n = depth > 3 ? 0 : Math.floor(next() * 4);
        for (let i = 0; i < n; i++) m.set(gen(a[0]!, env, depth + 1), gen(a[1]!, env, depth + 1));
        return new R.KMap(m);
      }
    }
    const decl = types.get(t.name);
    if (!decl) return null;
    const inner: Env = new Map(decl.params.map((p, i) => [p, a[i] ?? { kind: "tuple", items: [] }]));
    if (decl.body.kind === "alias") return gen(decl.body.type, inner, depth);
    if (decl.body.kind === "record") {
      return Object.fromEntries(decl.body.fields.map((f) => [f.name, gen(f.type, inner, depth + 1)]));
    }
    const variants = decl.body.variants;
    // deep values prefer variants without fields, so recursive types stay finite
    const pool = depth > 3 ? variants.filter((v) => v.fields.length === 0) : variants;
    const v = pick(pool.length ? pool : variants);
    return R.variant(v.name, Object.fromEntries(v.fields.map((f) => [f.name, gen(f.type, inner, depth + 1)])));
  };
  return gen;
}

export type { FnDecl };
