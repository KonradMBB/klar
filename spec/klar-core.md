# Klar language reference (core)

Klar is a small, strict language for code written by AI and reviewed by humans. Syntax follows TypeScript and Rust. Every rule below holds everywhere, with no exceptions. If something is not described here, it does not exist in Klar.

## 1. Lexical rules

- Blocks use `{ }`. Indentation has no meaning. One statement per line; no semicolons.
- Comments: `// to end of line`. No block comments.
- Names: `lowerCamel` for functions, parameters, variables and record fields; `UpperCamel` for types and union variants.
- Keywords: `type fn let var return if else for in match uses requires ensures examples import pub true false`.
- Literals: `42`, `-7`, `3.25`, `"text"` (escapes `\" \\ \n \t \r`), `true`, `false`.

## 2. Types

| Type | Meaning |
| --- | --- |
| `Int` | arbitrary-size integer (never overflows) |
| `Dec` | exact decimal number, no float rounding errors |
| `Str` | immutable Unicode text |
| `Bool` | `true` or `false` |
| `()` | unit, the "no value" type |
| `List<T>` | immutable ordered list, literal `[1, 2, 3]`, empty `[]` |
| `Map<K, V>` | immutable map with keys of type `Int` or `Str` |
| `Option<T>` | `Some(value)` or `None` |
| `Result<T, E>` | `Ok(value)` or `Err(error)` |
| `(A, B)` | tuple, literal `(a, b)`, fields `t.0`, `t.1` |

A literal without a dot (`100`) is `Int` or `Dec`, depending on the expected type (`Int` when nothing else is expected). A literal with a dot (`1.5`) is always `Dec`. There are no implicit conversions: `Int` never becomes `Dec` or `Str` by itself. Use `Dec.fromInt(x)`, `Int.toStr(x)` and similar.

There is no `null`, `undefined`, exception, class, inheritance, interface, operator overloading, macro, `eval` or reflection.

## 3. Custom types

Records (named fields) and unions (one of several variants):

```rust
type Point = { x: Int, y: Int }

type Shape =
  | Circle(radius: Dec)
  | Rect(width: Dec, height: Dec)
  | Empty
```

- Record literal: `{ x: 1, y: 2 }`. Its type comes from the expected type; every field must be given.
- Copy with changes: `{ ...p, x: 5 }`. The original is unchanged.
- Field access: `p.x`.
- Variants are constructed like function calls, following the call rule (section 4): `Circle(2.5)`, `Rect(width: 2, height: 3)`, `Empty`.
- Generic types: `type Pair<A, B> = { first: A, second: B }`.
- Every value is immutable. `==` and `!=` compare any two values of the same type structurally.

## 4. Functions

```rust
fn area(shape: Shape) -> Dec {
  match shape {
    Circle(r) => { return 3.14159 * r * r }
    Rect(width: w, height: h) => { return w * h }
    Empty => { return 0 }
  }
}
```

- Parameter types and the return type are always written. A function that returns nothing has return type `()` and may omit `-> ()`.
- The only way to produce the result is `return expr`. Every path of a non-`()` function must end in `return`.
- Generic functions: `fn first<T>(items: List<T>) -> Option<T> { ... }`.
- `pub fn` makes a function visible to other modules. `pub type` does the same for types.

### Named arguments (the call rule)

A call with one argument is positional and never names it: `area(s)`, not `area(shape: s)`. A call with two or more arguments names every argument and may list them in any order: `move(point: p, dx: 1, dy: 0)`. This rule applies to every call: your functions, variant constructors, lambdas and the standard library.

### Lambdas

A lambda is a function without a name, written with the same syntax: `fn(x: Int) -> Int { return x * 2 }`. Lambdas can read variables from the enclosing scope but cannot assign to them. Function types are written `fn(Int) -> Int`. A function type lists the effects its functions may have, on the same line: `fn(Str) -> () uses [Console]` (section 9).

## 5. Statements

```rust
let total = 0                  // immutable binding
var count = 0                  // mutable local variable
count = count + 1              // only `var` can be reassigned
let p: Point = { x: 1, y: 2 }  // optional type annotation
```

- `var` exists only inside a function body. There are no global variables; top level holds only `type`, `fn`, `examples` and `import`.
- A statement that is only an expression must have type `()`. A value cannot be dropped silently; to ignore one on purpose, write `let _ = expr`.
- `if` is a statement. Braces are required; `else if` chains are allowed:

```rust
if n < 0 {
  return "negative"
} else if n == 0 {
  return "zero"
} else {
  return "positive"
}
```

- `for` is the only loop. It walks a list from start to end: `for item in items { ... }`. For a counter, walk `List.range(from: 0, to: n)` (`0` up to `n - 1`). There is no `while`, `break` or `continue`; to stop early, put the loop in a function and `return`.
- `match` is a statement (section 6).
- `if` and `match` are not expressions. To choose a value, assign a `var` in each branch or `return` from a helper function.

## 6. Pattern matching

```rust
match result {
  Ok(value) => { total = total + value }
  Err(Overdrawn(m)) => { return Err(m) }
  Err(_) => { return Err(0) }
}
```

- Each arm is `pattern => { statements }`. Braces are always required.
- `match` must be exhaustive: every variant must be covered, or the last arm must be `_`. The compiler rejects a missing case.
- Patterns: literal (`0`, `"a"`, `true`), name binding (`x`), wildcard (`_`), variant (`Some(x)`, `None`, `Rect(width: w, height: h)`), tuple (`(a, b)`). A variant pattern follows the call rule: one field is positional (`Circle(r)`), two or more fields are named.
- There are no guards; use `if` inside the arm.

## 7. Operators

| Operators | Operand types | Result |
| --- | --- | --- |
| `+ - *` | two `Int` or two `Dec` | same type |
| `/` `%` | two `Int` (division rounds toward zero) | `Int` |
| `+` | two `Str` (concatenation) | `Str` |
| `< <= > >=` | two `Int`, two `Dec` or two `Str` | `Bool` |
| `== !=` | two values of the same type | `Bool` |
| `&& \|\| !` | `Bool` | `Bool` |
| `-x` | `Int` or `Dec` | same type |
| `expr?` | `Result` or `Option` | see below |

Both operands always have the same type; `1 + 1.5` with an `Int` variable is a compile error. Integer division or `%` by zero stops the program (a bug, not a recoverable error). `Dec` has no `/`; use `Dec.div`.

`expr?` unwraps `Ok(v)` or `Some(v)` to `v`. On `Err(e)` it returns `Err(e)` from the current function; on `None` it returns `None`. The function's return type must be a `Result` with the same error type, or an `Option`.

## 8. Contracts and examples

```rust
fn withdraw(balance: Dec, amount: Dec) -> Result<Dec, Str>
  requires amount > 0
  ensures Ok(b) => b >= 0
{
  if amount > balance { return Err("insufficient funds") }
  return Ok(balance - amount)
}

examples withdraw {
  withdraw(balance: 100, amount: 30) == Ok(70)
  withdraw(balance: 10, amount: 30) == Err("insufficient funds")
}
```

- `requires <Bool expr>` states a condition on the parameters. Several `requires` lines are allowed.
- `ensures <pattern> => <Bool expr>` checks the returned value. If the pattern does not match, the check passes. Use `ensures r => ...` to check every result.
- Contracts are checked when the program runs, and the compiler also checks the contracts of every pure function on hundreds of generated inputs: a broken `ensures` (or a stop of the program on an input that meets `requires`) is a compile error with the input that breaks it. A violated contract stops the program and reports which line failed.
- `examples name { ... }` holds lines of `Bool` expressions. They run at every compilation; a `false` line is a compile error. Examples may call only pure functions (no `uses`).

## 9. Effects and permissions

A function without `uses` is pure: it cannot read files, use the network, read the clock, generate random numbers, print or call such functions. The compiler enforces this.

```rust
fn saveReport(text: Str) -> Result<(), IoError>
  uses [Fs.write("reports/")]
{
  return Fs.writeText(path: "reports/today.txt", text: text)
}

fn main() -> Result<(), Str>
  uses [Fs.write("reports/"), Clock, Console]
{
  // ...
}
```

| Effect | Allows |
| --- | --- |
| `Fs.read("dir/")` | reading files and listing directories under the directory |
| `Fs.write("dir/")` | creating, writing and removing files and directories under it |
| `Net("host")` | network requests to the host |
| `Clock` | reading the current time and waiting |
| `Random` | random numbers |
| `Env` | environment variables and program arguments |
| `Console` | printing and reading the terminal |
| `Unsafe` | calling npm libraries that have no Klar description |

- A function that calls a function with effects must list the same effects, or wider ones (`Fs.read("data/")` covers `Fs.read("data/2026/")`).
- The program starts with no permissions. Only `main` grants them, by listing them in its own `uses`.
- Paths are relative to the working directory and use `/`; `..` and absolute paths are not allowed. A path ending in `/` covers that directory and everything under it, `"./"` covers the whole working directory, any other path covers exactly one file.
- A lambda may use the effects of the function it is written in. A function value with effects fits only a function type that lists them; calling a parameter of such a type needs those effects. `List.map`, `filter`, `fold` and `sortBy` pass the effects of their function on to the caller.
- `examples` and contracts may call only pure functions.

## 10. Modules

One file is one module, named after the file (`bank.klar` is module `bank`). `import bank` makes the public names usable as `bank.transfer(...)` and `bank.Account`. There are no wildcard imports and no import renaming.

## 11. Standard library

Called with the module prefix and the call rule. Examples: `List.len(xs)`, `List.get(list: xs, index: 0)`.

- `List`: `len(list) -> Int`, `get(list, index) -> Option<T>`, `push(list, item) -> List<T>`, `concat(first, second)`, `map(list, f)`, `filter(list, keep)`, `fold(list, initial, f)` where `f` takes `(acc, item)`, `sortBy(list, key)` (stable, ascending by the key returned by `key`), `reverse(list)`, `range(from, to) -> List<Int>`, `contains(list, item) -> Bool`.
- `Map`: `empty() -> Map<K, V>`, `get(map, key) -> Option<V>`, `set(map, key, value) -> Map<K, V>`, `remove(map, key)`, `keys(map) -> List<K>` (sorted ascending), `len(map) -> Int`.
- `Str`: `len(text) -> Int`, `chars(text) -> List<Str>`, `split(text, sep) -> List<Str>`, `join(parts, sep) -> Str`, `trim(text)`, `lower(text)`, `upper(text)`, `contains(text, part) -> Bool`, `startsWith(text, prefix) -> Bool`, `slice(text, from, to) -> Str`, `toInt(text) -> Option<Int>`, `toDec(text) -> Option<Dec>`.
- `Int`: `toStr(n) -> Str`, `abs(n)`, `min(a, b)`, `max(a, b)`.
- `Dec`: `fromInt(n) -> Dec`, `toStr(d) -> Str`, `div(num, den, places) -> Option<Dec>` (rounded half to even; `None` when `den` is 0), `round(value, places) -> Dec`, `floor(d) -> Int`.
- `Option`: `unwrapOr(option, fallback) -> T`.
- `Fs` (effect `Fs.read`): `readText(path) -> Result<Str, IoError>`, `list(path) -> Result<List<Str>, IoError>` (names in the directory, sorted), `walk(path) -> Result<List<Str>, IoError>` (every file under the directory, as paths relative to it, sorted), `exists(path) -> Bool`, `isDir(path) -> Bool`.
- `Fs` (effect `Fs.write`): `writeText(path, text)`, `appendText(path, text)`, `makeDir(path)`, `copy(from, to)` (also needs `Fs.read` for `from`), `remove(path)` (a file or an empty directory); each returns `Result<(), IoError>`. Writing creates missing parent directories.
- `type IoError = | NotFound | IsDirectory | NotDirectory | NotEmpty | Failed(message: Str)` is built in.
- `Clock.now() -> Int` (milliseconds) and `Clock.sleep(ms)` (`Clock`), `Random.int(from, to) -> Int` with both ends included (`Random`), `Console.print(text)` (`Console`).
- `Json` (pure): built-in `type Json = | JNull | JBool(value: Bool) | JInt(value: Int) | JDec(value: Dec) | JStr(value: Str) | JList(items: List<Json>) | JObj(fields: List<(Str, Json)>)`; `Json.parse(text) -> Option<Json>` (a number without `.` or exponent is `JInt`; object keys keep their order); `Json.write(value, indent) -> Str` (`indent` 0 is compact, otherwise like `JSON.stringify(value, null, indent)`).

## 12. Compiler errors

The compiler prints errors as JSON, one object per error:

```json
{
  "code": "E-MATCH-01",
  "where": "shapes.klar:14:3",
  "problem": "match does not handle variant Empty",
  "fix": { "insert_at": "14:3", "text": "Empty => { ... }" }
}
```

`code` is stable, `where` is `file:line:column`, `fix` is present when the compiler knows a correct edit. Apply the fix or address the problem; do not guess.

## 13. Formatting

There is one canonical format, produced by `klar fmt`: two-space indentation, opening brace on the same line, one space around binary operators, no trailing commas. A block with a single short statement may stay on one line: `if x < 0 { return None }`. `klar fmt` also applies the call rule: it removes the name of a single argument and names the positional arguments of a call with 2 or more, in parameter order. Write code in this format.

## 14. Complete example

```rust
type Account = { id: Str, balance: Dec }

type TransferError =
  | InsufficientFunds(missing: Dec)
  | SameAccount

fn transfer(from: Account, to: Account, amount: Dec) -> Result<(Account, Account), TransferError>
  requires amount > 0
  ensures Ok(r) => r.0.balance + r.1.balance == from.balance + to.balance
{
  if from.id == to.id { return Err(SameAccount) }
  if from.balance < amount { return Err(InsufficientFunds(amount - from.balance)) }
  return Ok(({ ...from, balance: from.balance - amount }, { ...to, balance: to.balance + amount }))
}

examples transfer {
  transfer(from: { id: "a", balance: 100 }, to: { id: "b", balance: 0 }, amount: 30)
    == Ok(({ id: "a", balance: 70 }, { id: "b", balance: 30 }))
  transfer(from: { id: "a", balance: 10 }, to: { id: "b", balance: 0 }, amount: 30)
    == Err(InsufficientFunds(20))
}

fn totalBalance(accounts: List<Account>) -> Dec {
  var sum: Dec = 0
  for a in accounts {
    sum = sum + a.balance
  }
  return sum
}

fn describe(r: Result<(Account, Account), TransferError>) -> Str {
  match r {
    Ok(_) => { return "done" }
    Err(InsufficientFunds(m)) => { return "missing " + Dec.toStr(m) }
    Err(SameAccount) => { return "same account" }
  }
}
```
