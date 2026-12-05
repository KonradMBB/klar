// Compiler tests: node compiler/test/run.ts
// good/*.klar compile and pass their examples; every snippet in BAD gives the expected error code and line;
// RUNTIME cases stop with a message that names the Klar line.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
  // type checker (stage 3)
  ["missing record field", `type P = { x: Int }\nfn f(p: P) -> Int {\n  return p.y\n}`, "E-TYPE-05", 3],
  ["Int + Str", `fn f(n: Int) -> Str {\n  return "n=" + n\n}`, "E-TYPE-04", 2],
  ["Int + Dec", `fn f(n: Int, d: Dec) -> Dec {\n  return n + d\n}`, "E-TYPE-04", 2],
  ["wrong argument type", `fn half(n: Int) -> Int {\n  return n / 2\n}\nfn f() -> Int {\n  return half("4")\n}`, "E-TYPE-02", 5],
  ["wrong return type", `fn f(n: Int) -> Str {\n  return n\n}`, "E-TYPE-02", 2],
  ["Option used as a value", `fn f(xs: List<Int>) -> Int {\n  let first = List.get(list: xs, index: 0)\n  return first + 1\n}`, "E-TYPE-04", 3],
  ["Option returned as a value", `fn f(xs: List<Int>) -> Int {\n  return List.get(list: xs, index: 0)\n}`, "E-TYPE-02", 2],
  ["value where Option expected", `fn f(n: Int) -> Option<Int> {\n  return n\n}`, "E-TYPE-02", 2],
  ["? in a function without Result", `fn p(s: Str) -> Result<Int, Str> {\n  return Ok(1)\n}\nfn f(s: Str) -> Int {\n  return p(s)?\n}`, "E-TYPE-06", 5],
  ["record literal missing a field", `type P = { x: Int, y: Int }\nfn f() -> P {\n  return { x: 1 }\n}`, "E-TYPE-03", 3],
  ["record literal unknown field", `type P = { x: Int, y: Int }\nfn f() -> P {\n  return { x: 1, y: 2, z: 3 }\n}`, "E-TYPE-03", 3],
  ["lambda with wrong parameter type", `fn f(xs: List<Int>) -> List<Int> {\n  return List.map(list: xs, f: fn(s: Str) -> Int { return 1 })\n}`, "E-TYPE-02", 2],
  ["Dec division", `fn f(a: Dec, b: Dec) -> Dec {\n  return a / b\n}`, "E-TYPE-04", 2],
  ["for over a Map", `fn f(m: Map<Str, Int>) -> Int {\n  var n = 0\n  for k in m {\n    n = n + 1\n  }\n  return n\n}`, "E-TYPE-02", 3],
  ["unused List.push result", `fn f(xs: List<Int>) -> List<Int> {\n  List.push(list: xs, item: 1)\n  return xs\n}`, "E-TYPE-08", 2],
  ["if condition not Bool", `fn f(n: Int) -> Int {\n  if n {\n    return 1\n  }\n  return 0\n}`, "E-TYPE-02", 2],
  ["assigning another type to a var", `fn f() -> Int {\n  var n = 0\n  n = "x"\n  return n\n}`, "E-TYPE-02", 3],
  ["pattern of another type", `type T = | A | B\nfn f(o: Option<Int>) -> Int {\n  match o {\n    A => { return 1 }\n    _ => { return 0 }\n  }\n}`, "E-TYPE-02", 4],
  ["sort key not orderable", `type P = { x: Int }\nfn f(ps: List<P>) -> List<P> {\n  return List.sortBy(list: ps, key: fn(p: P) -> P { return p })\n}`, "E-TYPE-09", 3],
  // exhaustive match
  ["match misses a variant", `type T = | A | B | C\nfn f(t: T) -> Int {\n  match t {\n    A => { return 1 }\n    B => { return 2 }\n  }\n}`, "E-MATCH-01", 3],
  ["match misses a nested variant", `type E = | X | Y\nfn f(r: Result<Int, E>) -> Int {\n  match r {\n    Ok(v) => { return v }\n    Err(X) => { return 0 }\n  }\n}`, "E-MATCH-01", 3],
  ["match on Str without _", `fn f(s: Str) -> Int {\n  match s {\n    "a" => { return 1 }\n  }\n}`, "E-MATCH-01", 2],
  ["match on Option misses None", `fn f(o: Option<Int>) -> Int {\n  match o {\n    Some(v) => { return v }\n  }\n}`, "E-MATCH-01", 2],
  ["unreachable arm", `fn f(o: Option<Int>) -> Int {\n  match o {\n    _ => { return 0 }\n    None => { return 1 }\n  }\n}`, "E-MATCH-02", 4],
  // contract fuzzing at compilation
  ["fuzzing finds a broken ensures", `fn f(n: Int) -> Int\n  ensures r => r > 0\n{\n  return n\n}`, "E-CONTRACT-01", 1],
  ["fuzzing finds a wrong branch", `fn clamp(n: Int, lo: Int, hi: Int) -> Int\n  requires lo <= hi\n  ensures r => r >= lo && r <= hi\n{\n  if n < lo { return lo }\n  if n > hi { return n }\n  return n\n}`, "E-CONTRACT-01", 1],
  ["fuzzing finds a helper's requires broken by the caller", `fn half(n: Int) -> Int\n  requires n >= 0\n{\n  return n / 2\n}\nfn quarter(n: Int) -> Int\n  ensures r => r <= 1000000\n{\n  return half(n - 10)\n}`, "E-CONTRACT-01", 6],
  ["fuzzing finds a crash on valid input", `fn ratio(a: Int, b: Int) -> Int\n  requires a >= 0\n  ensures r => r >= 0\n{\n  return a / b\n}`, "E-CONTRACT-01", 1],
  ["variant missing fields", `type T = | A(n: Int) | B\nfn f() -> T {\n  return A\n}`, "E-CALL-03", 3],
  // effects
  ["file read without uses", `fn f() -> Result<Str, IoError> {\n  return Fs.readText("a.txt")\n}`, "E-EFFECT-01", 2],
  ["clock without uses", `fn f() -> Int {\n  return Clock.now()\n}`, "E-EFFECT-01", 2],
  ["print without uses", `fn f() {\n  Console.print("hi")\n}`, "E-EFFECT-01", 2],
  ["read where only write is declared", `fn f() -> Result<Str, IoError>\n  uses [Fs.write("./")]\n{\n  return Fs.readText("a.txt")\n}`, "E-EFFECT-01", 4],
  ["literal path outside the declared directory", `fn f() -> Result<Str, IoError>\n  uses [Fs.read("logs/")]\n{\n  return Fs.readText("secret.txt")\n}`, "E-EFFECT-02", 4],
  ["file permission does not cover a directory", `fn f() -> Result<(), IoError>\n  uses [Fs.write("report.txt")]\n{\n  return Fs.writeText(path: "other.txt", text: "x")\n}`, "E-EFFECT-02", 4],
  ["calling a function with more effects", `fn now() -> Int\n  uses [Clock]\n{\n  return Clock.now()\n}\nfn f() -> Int {\n  return now() + 1\n}`, "E-EFFECT-01", 7],
  ["narrower path in the caller", `fn load() -> Result<Str, IoError>\n  uses [Fs.read("./")]\n{\n  return Fs.readText("x.txt")\n}\nfn f() -> Result<Str, IoError>\n  uses [Fs.read("logs/")]\n{\n  return load()\n}`, "E-EFFECT-02", 9],
  ["effect in examples", `fn roll() -> Int\n  uses [Random]\n{\n  return Random.int(from: 1, to: 6)\n}\nexamples roll {\n  roll() > 0\n}`, "E-EFFECT-03", 7],
  ["effect in a contract", `fn f(n: Int) -> Int\n  requires n < Clock.now()\n  uses [Clock]\n{\n  return n\n}`, "E-EFFECT-03", 2],
  ["unknown effect", `fn f() -> Int\n  uses [Disk]\n{\n  return 1\n}`, "E-EFFECT-04", 2],
  ["absolute path in uses", `fn f() -> Int\n  uses [Fs.read("/etc/")]\n{\n  return 1\n}`, "E-EFFECT-04", 2],
  ["unhandled write result", `fn f()\n  uses [Fs.write("./")]\n{\n  Fs.writeText(path: "a.txt", text: "x")\n}`, "E-TYPE-08", 4],
  ["effectful lambda passed to a pure function type", `fn apply(f: fn() -> Int) -> Int {\n  return f()\n}\nfn g() -> Int\n  uses [Clock]\n{\n  return apply(fn() -> Int { return Clock.now() })\n}`, "E-EFFECT-05", 7],
  ["named effectful function passed to a pure function type", `fn now() -> Int\n  uses [Clock]\n{\n  return Clock.now()\n}\nfn apply(f: fn() -> Int) -> Int {\n  return f()\n}\nfn g() -> Int\n  uses [Clock]\n{\n  return apply(now)\n}`, "E-EFFECT-05", 12],
  ["let-bound effectful lambda passed to a pure function type", `fn apply(f: fn() -> Int) -> Int {\n  return f()\n}\nfn g() -> Int\n  uses [Random]\n{\n  let roll = fn() -> Int { return Random.int(from: 1, to: 6) }\n  return apply(roll)\n}`, "E-EFFECT-05", 8],
  ["calling an effectful parameter without the effect", `fn twice(f: fn() -> Int uses [Clock]) -> Int {\n  return f() + f()\n}`, "E-EFFECT-01", 2],
  ["returning an effectful lambda as a pure function", `fn make() -> fn() -> Int\n  uses [Clock]\n{\n  return fn() -> Int { return Clock.now() }\n}`, "E-EFFECT-05", 4],
  ["effectful function passed as a value", `fn now() -> Int\n  uses [Clock]\n{\n  return Clock.now()\n}\nfn f(xs: List<Int>) -> List<Int> {\n  return List.map(list: xs, f: fn(x: Int) -> Int { return x + now() })\n}`, "E-EFFECT-01", 7],
];
for (const [i, [desc, src, code, line]] of BAD.entries()) {
  const { errors } = await compileSrc(src, `bad${i}`);
  const first = errors[0];
  const gotLine = first ? Number(first.where.split(":")[1]) : 0;
  if (!first || first.code !== code || gotLine !== line) {
    fail(`bad: ${desc}: expected ${code} at line ${line}, got ${JSON.stringify(errors)}`);
  } else console.log(`ok   bad: ${desc} → ${first.code} line ${gotLine}: ${first.problem}`);
}

// 2b. every match arm in the good programs is needed: removing one gives E-MATCH-01 (unless a `_` arm remains)
{
  let checked = 0;
  for (const f of readdirSync(join(here, "good")).filter((n) => n.endsWith(".klar"))) {
    const lines = readFileSync(join(here, "good", f), "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      // single-line arms: `Pattern => { ... }` inside a match whose other arms remain
      if (!/^\s+[A-Z(\"0-9].*=> \{.*\}\s*$/.test(lines[i]!) || /^\s+_ =>/.test(lines[i]!)) continue;
      // skip arms of a match that also has a `_` arm (same indentation, same block)
      const indent = lines[i]!.search(/\S/);
      let j = i;
      while (j > 0 && lines[j - 1]!.search(/\S/) >= indent) j--;
      let k = i;
      while (k < lines.length - 1 && lines[k + 1]!.search(/\S/) >= indent) k++;
      if (lines.slice(j, k + 1).some((l) => l.search(/\S/) === indent && /(^\s+_|\(_\)) =>/.test(l))) continue;
      const src = [...lines.slice(0, i), ...lines.slice(i + 1)].join("\n");
      const { errors } = await compileSrc(src, `arm${checked}`);
      checked++;
      if (!errors.some((e) => e.code === "E-MATCH-01")) fail(`removing arm '${lines[i]!.trim()}' in ${f} was not reported: ${JSON.stringify(errors).slice(0, 300)}`);
    }
  }
  console.log(`ok   removing any of ${checked} match arms in good/*.klar gives E-MATCH-01`);
}

// 3. runtime errors: [description, source, function, args, expected text in the message]
const RUNTIME: [string, string, string, unknown[], string][] = [
  ["requires", `fn f(n: Int) -> Int\n  requires n > 0\n{\n  return n\n}`, "f", [0], "line 2: contract violated: requires n > 0"],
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

// 4. effects at run time: the program gets only what the called function declares
{
  const work = join(tmp, "fs");
  const src = readFileSync(join(here, "good", "effects.klar"), "utf8") + `
fn sneaky() -> Result<Str, IoError>
  uses [Fs.read("in/")]
{
  return Fs.readText("in/" + "../secret.txt")
}

fn outside() -> Result<Str, IoError>
  uses [Fs.read("in/")]
{
  let name = "secret.txt"
  return Fs.readText(name)
}
`;
  const { errors, out } = await compileSrc(src, "effects-rt");
  if (errors.length > 0) fail(`effects runtime: compile errors ${JSON.stringify(errors)}`);
  else {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(work, "in", "sub"), { recursive: true });
    writeFileSync(join(work, "in", "a.txt"), "x\ny\n");
    writeFileSync(join(work, "in", "sub", "b.txt"), "z\n");
    writeFileSync(join(work, "secret.txt"), "s");
    const printed: string[] = [];
    const slept: number[] = [];
    const mod = await import(pathToFileURL(out).href);
    mod.$$setEffects({ root: work, clock: () => 1000, rng: (lo: number, hi: number) => hi, print: (t: string) => printed.push(t), sleep: (ms: number) => slept.push(ms) });
    const check = (desc: string, ok: boolean, detail: unknown) => (ok ? console.log(`ok   effects: ${desc}`) : fail(`effects: ${desc}: ${JSON.stringify(detail)}`));
    const r = mod.summarize();
    check("walk, read, write, append", JSON.stringify(r) === '{"ok":true,"value":{"files":2,"lines":3}}'
      && readFileSync(join(work, "out", "summary.txt"), "utf8") === "3\n" && readFileSync(join(work, "out", "log.txt"), "utf8") === "done\n", r);
    const st = mod.stamp();
    check("clock, random, console, sleep", st === 1006 && printed.join() === "rolled 6" && slept.join() === "10", { st, printed, slept });
    for (const [name, text] of [["sneaky", "must not contain .."], ["outside", 'Fs.read("secret.txt") is not permitted']] as const) {
      try {
        mod[name]();
        fail(`effects: ${name} was allowed`);
      } catch (e) {
        check(`${name} stopped: ${(e as Error).message}`, String((e as Error).message).includes(text), (e as Error).message);
      }
    }
  }
}

rmSync(tmp, { recursive: true, force: true });
console.log(failed === 0 ? "\nall compiler tests passed" : `\n${failed} test(s) failed`);
process.exitCode = failed === 0 ? 0 : 1;
