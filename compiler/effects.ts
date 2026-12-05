// Effects: `uses` declarations, the effects of the standard library, and the rule that a function lists
// every effect of what it calls (with paths covered). Runtime grants come from the same parsing.
import type { Expr, FnDecl, Item, Pattern, Stmt, Type } from "./parse.ts";
import { KlarError } from "./parse.ts";

export type Effect = { kind: string; path: string | null; line: number; col: number };

/** Effects of standard library functions: kind and, for Fs, the index of the path argument. */
export const STD_EFFECTS: Record<string, { kind: string; pathArg?: number }[]> = {
  "Fs.readText": [{ kind: "Fs.read", pathArg: 0 }],
  "Fs.list": [{ kind: "Fs.read", pathArg: 0 }],
  "Fs.walk": [{ kind: "Fs.read", pathArg: 0 }],
  "Fs.exists": [{ kind: "Fs.read", pathArg: 0 }],
  "Fs.isDir": [{ kind: "Fs.read", pathArg: 0 }],
  "Fs.writeText": [{ kind: "Fs.write", pathArg: 0 }],
  "Fs.appendText": [{ kind: "Fs.write", pathArg: 0 }],
  "Fs.makeDir": [{ kind: "Fs.write", pathArg: 0 }],
  "Fs.remove": [{ kind: "Fs.write", pathArg: 0 }],
  "Fs.copy": [{ kind: "Fs.read", pathArg: 0 }, { kind: "Fs.write", pathArg: 1 }],
  "Clock.now": [{ kind: "Clock" }],
  "Clock.sleep": [{ kind: "Clock" }],
  "Random.int": [{ kind: "Random" }],
  "Console.print": [{ kind: "Console" }],
};
const PATH_PARAMS: Record<string, string[]> = { "Fs.copy": ["from", "to"] };

const normalize = (p: string) => p.split("/").filter((x) => x !== "" && x !== ".").join("/");

/** Does the declared path cover `path` (a literal path, or another declared path)? */
export function pathCovers(declared: string, path: string): boolean {
  const g = normalize(declared);
  if (g === "") return true;
  const q = normalize(path);
  return declared.endsWith("/") ? q === g || q.startsWith(g + "/") : q === g && !path.endsWith("/");
}

function show(e: { kind: string; path: string | null }): string {
  return e.path === null ? e.kind : `${e.kind}(${JSON.stringify(e.path)})`;
}

/** Parses a `uses` list. Unknown or unavailable effects are reported. */
export function parseUses(fn: FnDecl, err: (code: string, pos: { line: number; col: number }, problem: string) => void): Effect[] {
  return parseEffectList(fn.uses, err);
}

export function parseEffectList(list: Expr[], err: (code: string, pos: { line: number; col: number }, problem: string) => void): Effect[] {
  const out: Effect[] = [];
  for (const u of list) {
    if (u.kind === "ctor" && ["Clock", "Random", "Console"].includes(u.name)) {
      out.push({ kind: u.name, path: null, line: u.line, col: u.col });
      continue;
    }
    if (u.kind === "call" && u.callee.kind === "std" && u.callee.module === "Fs" && (u.callee.fn === "read" || u.callee.fn === "write")) {
      const a = u.args[0];
      if (u.args.length !== 1 || !a || a.name !== null || a.value.kind !== "str") {
        err("E-EFFECT-04", u, `write the path as one text literal: Fs.${u.callee.fn}("dir/")`);
        continue;
      }
      const p = a.value.value;
      if (p.startsWith("/") || p.split("/").includes("..")) {
        err("E-EFFECT-04", u, `the path in Fs.${u.callee.fn}(...) must be relative and without ..`);
        continue;
      }
      out.push({ kind: `Fs.${u.callee.fn}`, path: p, line: u.line, col: u.col });
      continue;
    }
    const name = u.kind === "ctor" ? u.name : u.kind === "call" && u.callee.kind === "ctor" ? u.callee.name : null;
    if (name && ["Net", "Env", "Unsafe"].includes(name)) {
      err("E-EFFECT-04", u, `the effect ${name} is not available in this version`);
    } else {
      err("E-EFFECT-04", u, "unknown effect; effects are Fs.read(\"dir/\"), Fs.write(\"dir/\"), Clock, Random and Console");
    }
  }
  return out;
}

export function checkEffects(items: Item[]): KlarError[] {
  const errors: KlarError[] = [];
  const err = (code: string, pos: { line: number; col: number }, problem: string, fix?: Record<string, string>) => {
    errors.push(new KlarError(code, pos.line, pos.col, problem, fix));
  };
  const fns = new Map<string, { decl: FnDecl; uses: Effect[] }>();
  let currentRet: Type | null = null; // declared return type of the function or lambda being walked
  for (const it of items) {
    if (it.kind === "fn" && !fns.has(it.name)) fns.set(it.name, { decl: it, uses: parseUses(it, err) });
  }

  // uses null = pure context (examples, contracts). fnLocals: local names of function type with their effects
  // (a parameter declared `fn(...) -> T uses [...]`, or a `let` bound to a function value).
  type Ctx = { name: string; uses: Effect[] | null; locals: Set<string>; fnLocals: Map<string, Effect[]> };
  type Need = { kind: string; path: string | null };

  const fnTypeEffects = (t: Type): Effect[] | null => (t.kind === "fn" ? parseEffectList(t.uses ?? [], () => {}) : null);

  /** Effects a function value carries, or null when the expression is not a known function value. */
  function valueEffects(e: Expr, ctx: Ctx): Need[] | null {
    if (e.kind === "lambda") {
      const collected: Need[] = [];
      const probe: Ctx = { name: ctx.name, uses: [], locals: new Set([...ctx.locals, ...e.params.map((p) => p.name)]), fnLocals: lambdaFnLocals(e, ctx) };
      const outerRet = currentRet;
      currentRet = e.ret;
      collecting.push(collected);
      try { stmts(e.body, probe); } finally { collecting.pop(); currentRet = outerRet; }
      return collected;
    }
    if (e.kind === "name") {
      if (ctx.fnLocals.has(e.name)) return ctx.fnLocals.get(e.name)!;
      if (ctx.locals.has(e.name)) return null;
      const f = fns.get(e.name);
      return f ? f.uses : null;
    }
    if (e.kind === "std") return (STD_EFFECTS[`${e.module}.${e.fn}`] ?? []).map((x) => ({ kind: x.kind, path: null }));
    return null;
  }
  function lambdaFnLocals(e: Extract<Expr, { kind: "lambda" }>, ctx: Ctx): Map<string, Effect[]> {
    const m = new Map(ctx.fnLocals);
    for (const p of e.params) {
      m.delete(p.name);
      const fx = fnTypeEffects(p.type);
      if (fx && fx.length > 0) m.set(p.name, fx);
    }
    return m;
  }
  // while probing a lambda's body, required effects are collected here instead of being checked
  const collecting: Need[][] = [];

  /** A function value passed where a function type is expected must not carry effects the type does not list. */
  function checkFnArg(value: Expr, declared: Effect[], what: string, typeText: string, ctx: Ctx, pos: { line: number; col: number }): void {
    const actual = valueEffects(value, ctx);
    if (!actual) return;
    const extra = actual.filter((a) => !declared.some((d) => d.kind === a.kind && (d.path === null || a.path === null || pathCovers(d.path, a.path))));
    if (extra.length === 0) return;
    const list = [...new Set(extra.map((x) => (x.kind.startsWith("Fs.") ? `${x.kind}(${JSON.stringify(x.path ?? "./")})` : x.kind)))];
    err("E-EFFECT-05", pos, `${what} has the type ${typeText}, which allows no ${list.join(", ")}; the function given has these effects. List them in the type: ${typeText} uses [${list.join(", ")}]`);
  }
  const typeText = (t: Type): string => {
    if (t.kind === "name") return t.args.length ? `${t.name}<${t.args.map(typeText).join(", ")}>` : t.name;
    if (t.kind === "tuple") return `(${t.items.map(typeText).join(", ")})`;
    return `fn(${t.params.map(typeText).join(", ")}) -> ${typeText(t.ret)}`;
  };

  function require(ctx: Ctx, need: { kind: string; path: string | null }, what: string, pos: { line: number; col: number }): void {
    const sink = collecting.at(-1);
    if (sink) { sink.push(need); return; }
    if (ctx.uses === null) {
      err("E-EFFECT-03", pos, `${what} has effects (${show(need)}); examples and contracts may call only pure functions`);
      return;
    }
    const sameKind = ctx.uses.filter((u) => u.kind === need.kind);
    if (sameKind.length === 0) {
      const suggestion = need.kind.startsWith("Fs.") ? `${need.kind}(${JSON.stringify(need.path === null ? "./" : suggestDir(need.path))})` : need.kind;
      err("E-EFFECT-01", pos, `${what} needs the effect ${need.kind.startsWith("Fs.") ? need.kind + "(...)" : need.kind}; add it to the uses of ${ctx.name}: uses [${[...ctx.uses.map(show), suggestion].join(", ")}]`,
        { add_to_uses: suggestion });
      return;
    }
    if (need.path !== null && !sameKind.some((u) => u.path === null || pathCovers(u.path, need.path!))) {
      err("E-EFFECT-02", pos, `${what} uses the path ${JSON.stringify(need.path)}, which ${ctx.name} does not cover (it has ${sameKind.map(show).join(", ")})`,
        { add_to_uses: `${need.kind}(${JSON.stringify(suggestDir(need.path))})` });
    }
  }
  const suggestDir = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : p);

  function useFn(ctx: Ctx, name: string, pos: { line: number; col: number }): void {
    const f = fns.get(name);
    if (!f) return;
    for (const e of f.uses) require(ctx, e, name, pos);
  }

  function useStd(ctx: Ctx, module: string, fn: string, args: Expr[] | null, pos: { line: number; col: number }): void {
    const key = `${module}.${fn}`;
    for (const eff of STD_EFFECTS[key] ?? []) {
      let path: string | null = null;
      if (eff.pathArg !== undefined && args) {
        const a = args[eff.pathArg];
        if (a && a.kind === "str") path = a.value;
      }
      require(ctx, { kind: eff.kind, path }, key, pos);
    }
  }

  function expr(e: Expr, ctx: Ctx): void {
    switch (e.kind) {
      case "name":
        if (!ctx.locals.has(e.name)) useFn(ctx, e.name, e); // a function passed as a value may be called
        return;
      case "std": useStd(ctx, e.module, e.fn, null, e); return;
      case "member": case "index": expr(e.object, ctx); return;
      case "unary": case "try": expr(e.expr, ctx); return;
      case "binary": expr(e.left, ctx); expr(e.right, ctx); return;
      case "record": if (e.spread) expr(e.spread, ctx); e.fields.forEach((f) => expr(f.value, ctx)); return;
      case "list": case "tuple": e.items.forEach((x) => expr(x, ctx)); return;
      case "lambda": {
        const inner: Ctx = { ...ctx, locals: new Set([...ctx.locals, ...e.params.map((p) => p.name)]), fnLocals: lambdaFnLocals(e, ctx) };
        const outerRet = currentRet;
        currentRet = e.ret;
        try { stmts(e.body, inner); } finally { currentRet = outerRet; }
        return;
      }
      case "call": {
        const c = e.callee;
        if (c.kind === "std") {
          const key = `${c.module}.${c.fn}`;
          const names = PATH_PARAMS[key] ?? ["path", "text"];
          // arguments in parameter order: one positional, or named
          const ordered = e.args.length === 1 && e.args[0]!.name === null ? [e.args[0]!.value]
            : names.map((n) => e.args.find((a) => a.name === n)?.value).filter((x): x is Expr => x !== undefined);
          useStd(ctx, c.module, c.fn, ordered, e);
        } else if (c.kind === "name" && !ctx.locals.has(c.name)) {
          useFn(ctx, c.name, e);
          const f = fns.get(c.name);
          if (f) {
            const ps = f.decl.params;
            e.args.forEach((a, i) => {
              const p = a.name === null ? (e.args.length === 1 ? ps[0] : undefined) : ps.find((x) => x.name === a.name);
              const declared = p ? fnTypeEffects(p.type) : null;
              if (p && declared) checkFnArg(a.value, declared, `parameter '${p.name}' of ${c.name}`, typeText(p.type), ctx, a);
            });
          }
        } else if (c.kind === "name" && ctx.fnLocals.has(c.name)) {
          for (const need of ctx.fnLocals.get(c.name)!) require(ctx, need, c.name, e);
        } else {
          expr(c, ctx);
        }
        e.args.forEach((a) => expr(a.value, ctx));
        return;
      }
      default: return;
    }
  }

  function bindPattern(p: Pattern, locals: Set<string>): void {
    if (p.kind === "bind") locals.add(p.name);
    else if (p.kind === "tuple") p.items.forEach((x) => bindPattern(x, locals));
    else if (p.kind === "variant") (p.args ?? []).forEach((a) => bindPattern(a.pattern, locals));
  }

  function stmts(list: Stmt[], ctx: Ctx): void {
    for (const s of list) {
      switch (s.kind) {
        case "let": {
          expr(s.value, ctx);
          ctx.locals.add(s.name);
          const fx = s.value.kind === "lambda" || s.value.kind === "name" || s.value.kind === "std" ? valueEffects(s.value, ctx) : null;
          if (fx && fx.length > 0) ctx.fnLocals.set(s.name, fx);
          break;
        }
        case "assign": expr(s.value, ctx); break;
        case "if": expr(s.cond, ctx); stmts(s.then, ctx); if (s.else) stmts(s.else, ctx); break;
        case "for": expr(s.iter, ctx); ctx.locals.add(s.name); stmts(s.body, ctx); break;
        case "match": expr(s.subject, ctx); for (const a of s.arms) { bindPattern(a.pattern, ctx.locals); stmts(a.body, ctx); } break;
        case "return": {
          if (!s.value) break;
          expr(s.value, ctx);
          const ret = currentRet;
          const declared = ret ? fnTypeEffects(ret) : null;
          if (ret && declared) checkFnArg(s.value, declared, `the return value of ${ctx.name}`, typeText(ret), ctx, s.value);
          break;
        }
        case "expr": expr(s.expr, ctx); break;
      }
    }
  }

  for (const { decl, uses } of fns.values()) {
    const params = new Set(decl.params.map((p) => p.name));
    const fnLocals = new Map<string, Effect[]>();
    for (const p of decl.params) {
      const fx = fnTypeEffects(p.type);
      if (fx && fx.length > 0) fnLocals.set(p.name, fx);
    }
    currentRet = decl.ret;
    stmts(decl.body, { name: decl.name, uses, locals: new Set(params), fnLocals });
    currentRet = null;
    const pure: Ctx = { name: decl.name, uses: null, locals: new Set(params), fnLocals: new Map() };
    for (const r of decl.requires) expr(r.expr, pure);
    for (const en of decl.ensures) { const l = new Set(params); bindPattern(en.pattern, l); expr(en.expr, { ...pure, locals: l }); }
  }
  for (const it of items) {
    if (it.kind !== "examples") continue;
    for (const l of it.lines) expr(l.expr, { name: "examples", uses: null, locals: new Set(), fnLocals: new Map() });
  }
  return errors;
}
