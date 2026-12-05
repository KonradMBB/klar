// Compiler tests: node compiler/test/run.ts
// good/*.klar compile and pass their examples; every snippet in BAD gives the expected error code and line;
// RUNTIME cases stop with a message that names the Klar line.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "../klarc.ts";

const here = new URL(".", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "klar-test-"));
let failed = 0;
const fail = (msg: string) => { failed++; console.log(`FAIL ${msg}`); };

async function compileSrc(src: string, name: string) {
  const path = join(tmp, `${name}.klar`);
  writeFileSync(path, src);
  const out = join(tmp, `${name}.js`);
  return { errors: await build(path, out), out };
}

// 1. good programs
for (const f of readdirSync(join(here, "good")).filter((n) => n.endsWith(".klar"))) {
  const errors = await build(join(here, "good", f), join(tmp, f + ".js"));
  if (errors.length > 0) fail(`${f}: ${JSON.stringify(errors)}`);
  else console.log(`ok   good/${f}`);
}

// 2. broken programs: [description, source, expected code, expected line]
const BAD: [string, string, string, number][] = [
  ["positional arguments in a 2-argument call", `fn add(a: Int, b: Int) -> Int {\n  return a + b\n}\nfn f() -> Int {\n  return add(1, 2)\n}`, "E-CALL-01", 5],
  ["wrong argument name", `fn add(a: Int, b: Int) -> Int {\n  return a + b\n}\nfn f() -> Int {\n  return add(a: 1, c: 2)\n}`, "E-CALL-02", 5],
  ["unknown variable", `fn f(x: Int) -> Int {\n  let y = x + 1\n  return z\n}`, "E-NAME-01", 3],
  ["assignment to let", `fn f() -> Int {\n  let n = 0\n  n = 1\n  return n\n}`, "E-ASSIGN-01", 3],
  ["missing return on one path", `fn f(x: Int) -> Int {\n  if x > 0 {\n    return 1\n  }\n}`, "E-RETURN-01", 5],
  ["semicolon", `fn f() -> Int {\n  return 1;\n}`, "E-SYNTAX-01", 2],
  ["two statements on one line", `fn f() -> Int {\n  let a = 1 let b = 2\n  return a\n}`, "E-SYNTAX-01", 2],
  ["unknown standard library function", `fn f(xs: List<Int>) -> Int {\n  return List.length(xs)\n}`, "E-CALL-04", 2],
  ["unknown type", `fn f(s: String) -> Int {\n  return 1\n}`, "E-TYPE-01", 1],
  ["unknown variant in pattern", `type T = | A | B\nfn f(t: T) -> Int {\n  match t {\n    A => { return 1 }\n    C => { return 2 }\n  }\n}`, "E-PATTERN-01", 5],
  ["false example", `fn double(x: Int) -> Int {\n  return x * 2\n}\nexamples double {\n  double(2) == 4\n  double(3) == 7\n}`, "E-EXAMPLE-01", 6],
  ["while loop", `fn f() -> Int {\n  var i = 0\n  while i < 3 {\n    i = i + 1\n  }\n  return i\n}`, "E-SYNTAX-01", 3],
  ["lambda assigns to outer var", `fn f(xs: List<Int>) -> Int {\n  var s = 0\n  let g = fn(x: Int) {\n    s = s + x\n  }\n  return s\n}`, "E-ASSIGN-02", 4],
  ["if as an expression", `fn f(x: Int) -> Int {\n  let y = if x > 0 { 1 } else { 2 }\n  return y\n}`, "E-SYNTAX-01", 2],
  ["named single argument", `fn f(xs: List<Int>) -> Int {\n  return List.len(list: xs)\n}`, "E-CALL-05", 2],
  ["named single-field pattern", `type T = | A(n: Int) | B\nfn f(t: T) -> Int {\n  match t {\n    A(n: x) => { return x }\n    B => { return 0 }\n  }\n}`, "E-PATTERN-01", 4],
  ["variant missing fields", `type T = | A(n: Int) | B\nfn f() -> T {\n  return A\n}`, "E-CALL-03", 3],
];
for (const [i, [desc, src, code, line]] of BAD.entries()) {
  const { errors } = await compileSrc(src, `bad${i}`);
  const first = errors[0];
  const gotLine = first ? Number(first.where.split(":")[1]) : 0;
  if (!first || first.code !== code || gotLine !== line) {
    fail(`bad: ${desc}: expected ${code} at line ${line}, got ${JSON.stringify(errors)}`);
  } else console.log(`ok   bad: ${desc} → ${first.code} line ${gotLine}: ${first.problem}`);
}

// 3. runtime errors: [description, source, function, args, expected text in the message]
const RUNTIME: [string, string, string, unknown[], string][] = [
  ["requires", `fn f(n: Int) -> Int\n  requires n > 0\n{\n  return n\n}`, "f", [0], "line 2: contract violated: requires n > 0"],
  ["ensures", `fn f(n: Int) -> Int\n  ensures r => r > 0\n{\n  return n\n}`, "f", [-1], "line 2: contract violated: ensures r => r > 0"],
  ["missing record field", `type P = { x: Int }\nfn f(p: P) -> Int {\n  return p.y\n}`, "f", [{ x: 1 }], "line 3: record has no field 'y'"],
  ["Int + Str", `fn f(n: Int) -> Str {\n  return "n=" + n\n}`, "f", [1], "line 2: '+' needs two Int"],
  ["division by zero", `fn f(n: Int) -> Int {\n  return 10 / n\n}`, "f", [0], "line 2: integer division by zero"],
];
for (const [i, [desc, src, fn, args, expected]] of RUNTIME.entries()) {
  const { errors, out } = await compileSrc(src, `rt${i}`);
  if (errors.length > 0) { fail(`runtime: ${desc}: compile errors ${JSON.stringify(errors)}`); continue; }
  const mod = await import(pathToFileURL(out).href);
  try {
    mod[fn](...args);
    fail(`runtime: ${desc}: did not stop`);
  } catch (e) {
    const msg = String((e as Error).message);
    if (!msg.includes(expected)) fail(`runtime: ${desc}: message "${msg}" lacks "${expected}"`);
    else console.log(`ok   runtime: ${desc} → ${msg}`);
  }
}

rmSync(tmp, { recursive: true, force: true });
console.log(failed === 0 ? "\nall compiler tests passed" : `\n${failed} test(s) failed`);
process.exitCode = failed === 0 ? 0 : 1;
