// Klar compiler (minimal version): Klar → JavaScript module, then runs the `examples` blocks.
//   node compiler/klarc.ts build <file.klar> <out.js>   compile; errors as JSON lines on stdout, exit code 1
//   node compiler/klarc.ts check <file.klar>            the same without keeping the output
//   node compiler/klarc.ts run <file.klar> <fn> [json-args...]  compile and call a function, print JSON result
//   node compiler/klarc.ts fix <file.klar>              rewrite the file with the call rule fixed (klar fmt), print {"applied": n}
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { emit, type FixEdit } from "./emit.ts";
import { KlarError, parse } from "./parse.ts";
import { typecheck } from "./types.ts";
import { checkEffects } from "./effects.ts";
import { fuzzContracts } from "./fuzz.ts";

const RUNTIME_URL = new URL("./runtime.ts", import.meta.url).href;

// Built-in types (spec section 11), declared in Klar itself.
const PRELUDE = parse(`type IoError =
  | NotFound
  | IsDirectory
  | NotDirectory
  | NotEmpty
  | Failed(message: Str)
type Json =
  | JNull
  | JBool(value: Bool)
  | JInt(value: Int)
  | JDec(value: Dec)
  | JStr(value: Str)
  | JList(items: List<Json>)
  | JObj(fields: List<(Str, Json)>)`);

export type CompileError = { code: string; where: string; problem: string; fix?: Record<string, string> };

function toJson(e: KlarError, file: string): CompileError {
  const out: CompileError = { code: e.code, where: `${file}:${e.line}:${e.col}`, problem: e.message };
  if (e.fix) out.fix = e.fix;
  return out;
}

/** Klar source → JS source, or the list of compile errors (syntax and static checks; examples not run). */
export function compile(src: string, file: string): { js: string; errors: CompileError[] } {
  try {
    const items = [...PRELUDE, ...parse(src)];
    const { js, errors } = emit(items, RUNTIME_URL);
    const seen = new Set(errors.map((e) => `${e.line}:${e.col}`));
    // type errors at a place that already has a name or call-rule error would only repeat it
    for (const e of [...typecheck(items), ...checkEffects(items)]) {
      if (!seen.has(`${e.line}:${e.col}`)) { errors.push(e); seen.add(`${e.line}:${e.col}`); }
    }
    errors.sort((a, b) => a.line - b.line || a.col - b.col);
    return { js, errors: errors.map((e) => toJson(e, file)) };
  } catch (e) {
    if (e instanceof KlarError) return { js: "", errors: [toJson(e, file)] };
    throw e;
  }
}

/** `klar fmt` for the call rule: removes the name of a single argument and names the positional arguments
 *  of a call with 2 or more by the parameter order. Returns the new source and how many places it changed. */
export function fixSource(src: string): { src: string; applied: number } {
  let applied = 0;
  for (let round = 0; round < 5; round++) {
    let fixes: FixEdit[];
    try { fixes = emit([...PRELUDE, ...parse(src)], RUNTIME_URL).fixes; } catch { break; } // syntax error: leave it to the compiler
    if (fixes.length === 0) break;
    const lines = src.split("\n");
    // apply from the end, so earlier positions stay valid
    const ordered = [...fixes].sort((a, b) => b.line - a.line || b.col - a.col);
    const seen = new Set<string>();
    for (const f of ordered) {
      const key = `${f.line}:${f.col}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const text = lines[f.line - 1];
      if (text === undefined) continue;
      const at = f.col - 1;
      if (f.delete !== undefined) {
        if (!text.startsWith(f.delete, at)) continue;
        let end = at + f.delete.length;
        while (text[end] === " ") end++;
        lines[f.line - 1] = text.slice(0, at) + text.slice(end);
      } else if (f.insert !== undefined) {
        lines[f.line - 1] = text.slice(0, at) + f.insert + text.slice(at);
      }
      applied++;
    }
    src = lines.join("\n");
  }
  return { src, applied };
}

/** Compile to `outPath` and run the examples. Returns all errors (empty = success). */
export async function build(srcPath: string, outPath: string): Promise<CompileError[]> {
  const file = basename(srcPath);
  const { js, errors } = compile(readFileSync(srcPath, "utf8"), file);
  if (errors.length > 0) return errors;
  writeFileSync(outPath, js);
  const mod = await import(pathToFileURL(resolve(outPath)).href + `?t=${Date.now()}`);
  const results = mod.$$examples() as { line: number; text: string; ok: boolean; detail?: string }[];
  const failed = results.filter((r) => !r.ok).map((r) => ({
    code: "E-EXAMPLE-01",
    where: `${file}:${r.line}:1`,
    problem: `example failed: ${r.text} — ${r.detail}`,
  }));
  if (failed.length > 0 || process.env.KLAR_NO_FUZZ) return failed;
  // contracts are checked on generated inputs (section 8)
  const src = readFileSync(srcPath, "utf8");
  const { errors: broken, stats } = fuzzContracts([...PRELUDE, ...parse(src)], src, mod, file);
  if (process.env.KLAR_FUZZ_STATS) console.error(JSON.stringify({ fuzz: stats }));
  return broken.map((e) => toJson(e, file));
}

async function main(): Promise<void> {
  const [cmd, src, ...rest] = process.argv.slice(2);
  if (cmd === "fix" && src) {
    const { src: fixed, applied } = fixSource(readFileSync(src, "utf8"));
    writeFileSync(src, fixed);
    console.log(JSON.stringify({ applied }));
    return;
  }
  if (!cmd || !src || !["build", "check", "run"].includes(cmd)) {
    console.error("usage: node compiler/klarc.ts build <file.klar> <out.js> | check <file.klar> | run <file.klar> <fn> [json-args...]");
    process.exit(2);
  }
  const tmp = cmd === "build" ? null : mkdtempSync(join(tmpdir(), "klarc-"));
  const out = cmd === "build" ? rest[0]! : join(tmp!, "out.js");
  try {
    const errors = await build(src, out);
    for (const e of errors) console.log(JSON.stringify(e));
    if (errors.length > 0) process.exitCode = 1;
    else if (cmd === "run") {
      const mod = await import(pathToFileURL(resolve(out)).href);
      const f = mod[rest[0]!];
      if (typeof f !== "function") throw new Error(`no function ${rest[0]}`);
      console.log(JSON.stringify(f(...rest.slice(1).map((a) => JSON.parse(a)))));
    }
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) await main();
