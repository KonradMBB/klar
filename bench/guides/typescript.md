# TypeScript style guide (benchmark variant)

You write TypeScript 5 code that a human reviewer must be able to check quickly. Correctness first, then clarity. The code is compiled with `tsc --strict` and run on Node.js. Follow every rule below. When a rule and a habit conflict, the rule wins.

## 1. Files and layout

- One task is one file, an ES module. Put all helpers, constants and type definitions in that file.
- Use only the language and the JavaScript standard library. No imports at all: no npm packages, no Node.js modules (`fs`, `path`, `crypto`).
- Order inside the file: constants, type definitions, helper functions, the exported public function last.
- Export only the public function the task names, with `export function name(...)`. Do not use default exports.
- Do not execute anything at load time: no `console.log`, no top-level test code.
- Two-space indentation, semicolons, double quotes, lines up to 100 characters. Write code as `prettier` would format it.

## 2. Naming

- Functions, variables and parameters: `camelCase`. Constants: `UPPER_SNAKE_CASE`. Types: `PascalCase`.
- Names describe content, not type: `prices`, not `priceArray`; `seconds`, not `n`.
- Booleans read as questions: `isValid`, `hasDigits`.
- Short names (`i`, `x`, `k`) are fine only inside a loop or callback of three lines or fewer.

## 3. Types

- Every function has explicit types on every parameter and an explicit return type, including private helpers.
- Never use `any`. Never use type assertions (`as Foo`, `<Foo>x`) or the non-null operator (`x!`). Narrow with checks instead.
- Describe records with `type`, not `interface` and not `class`:

```ts
type Item = { name: string; priceCents: number };
```

- Use string literal unions for a closed set of strings: `type Code = "INVALID_FORMAT" | "OUT_OF_RANGE";`.
- Mark data `readonly` when it is input: `items: readonly Item[]`.
- Do not use `enum`, `namespace`, classes, decorators or `declare`.

## 4. Data in and out

- Function inputs and outputs in this project are plain JSON values: `number`, `string`, `boolean`, `null`, arrays and plain objects. Return exactly the shape the task describes, with exactly the key names it uses (the task's names win over camelCase, for example `price_cents`).
- A record such as `{ id: "a", balance: 100 }` is a plain object; describe it with `type`.
- A pair or tuple in the task description is an array of two elements, typed as a tuple: `[Account, Account]`.
- An absent value is `null`, never `undefined`. Never return `undefined` and never leave an object key with the value `undefined`.
- Money and other exact quantities are integers (for example cents). Check them with `Number.isInteger`. Never compute money with fractional numbers; if you need a fraction, compute with integers and round explicitly.

## 5. Errors: results, not exceptions

Expected failures (invalid input, rule violations) are part of the return value. Do not `throw` for them, and do not let built-in errors escape.

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type AgeError = "NOT_A_NUMBER" | "OUT_OF_RANGE";

export function parseAge(text: string): Result<number, AgeError> {
  if (!/^[0-9]+$/.test(text)) {
    return { ok: false, error: "NOT_A_NUMBER" };
  }
  const age = Number(text);
  if (age > 150) {
    return { ok: false, error: "OUT_OF_RANGE" };
  }
  return { ok: true, value: age };
}
```

- The success shape is always `{ ok: true, value: ... }` and the failure shape is always `{ ok: false, error: "CODE" }`, where `CODE` is one of the codes listed in the task.
- Validate input before using it. Check every case the task names, in the order the task lists them when several could apply.
- No `try`/`catch` around your own logic. If a standard function can fail, check the input first so it cannot.

## 6. Purity and mutation

- The public function is pure: same inputs, same output. It does not read files, the network, `Date.now()`, `Math.random()` or environment variables, and it does not print.
- Never modify arguments. Copy before changing: `[...items].sort(compare)` or `items.toSorted(compare)` instead of `items.sort(compare)`; `{ ...account, balance: next }` instead of `account.balance = next`.
- No module-level mutable state. Module-level `const` values must be primitives or frozen data.
- Use `const` by default and `let` only for a variable you really reassign. Never use `var`.

## 7. Control flow

- Prefer early returns over deep nesting:

```ts
function grade(score: number): string {
  if (score < 0 || score > 100) {
    return "INVALID";
  }
  if (score >= 90) {
    return "A";
  }
  if (score >= 75) {
    return "B";
  }
  return "C";
}
```

- Always use braces, even for one-line `if` bodies.
- Use `for (const x of items)` over arrays. Use an index loop only when you need the index; use `while` only when the number of steps is not known in advance. Never use `for...in` on arrays.
- Use `map` and `filter` only for simple one-step transformations. Do not use `reduce` when a loop is clearer.
- A `switch` on a union must be exhaustive; end it with a `default` branch that assigns the value to a `never` variable.
- No nested ternaries.
- Use `===` and `!==`, never `==` or `!=`.

## 8. Strings and parsing

- Treat input text strictly. Accept exactly the format the task describes and reject everything else with the task's error code.
- Watch the edge cases: empty string, leading or trailing spaces, repeated separators, uppercase versus lowercase, leading zeros, signs (`+5`, `-0`).
- `Number("")` is `0`, `Number(" 7 ")` is `7`, `Number("1e3")` is `1000`, `parseInt("12abc")` is `12`. Validate characters before converting.
- Use regular expressions with `^` and `$` anchors when you validate a whole string, and keep them short.
- Strings are UTF-16: `length` counts code units. For the ASCII inputs in these tasks this is fine.
- Build strings with template literals or `parts.join("")`.

## 9. Numbers

- `number` is a 64-bit float. Integers are exact up to `Number.MAX_SAFE_INTEGER`; the tasks stay below that.
- Integer division: `Math.trunc(a / b)` rounds toward zero, `Math.floor(a / b)` rounds down. Choose explicitly.
- `%` keeps the sign of the left operand (`-7 % 2` is `-1`).
- Rounding half up for non-negative integers: `Math.floor((a * 2 + b) / (2 * b))` computes `roundHalfUp(a / b)`. `Math.round` rounds half toward positive infinity, which differs for negative numbers.
- Do not use `bigint` unless the task requires numbers beyond the safe range.

## 10. Collections and ordering

- `Array.prototype.sort` is stable. Without a compare function it sorts as strings (`[10, 9].sort()` gives `[10, 9]`). Always pass a compare function.
- Compare strings with `a < b ? -1 : a > b ? 1 : 0` inside a named compare function, or with plain `<` and `>`. Do not use `localeCompare`: its order depends on the locale.
- Sort by several keys inside one compare function, first key first.
- Use `Map` for counting and grouping with dynamic keys, then convert to the output shape. Do not use plain objects as dictionaries for user-provided keys (`"__proto__"`, `"constructor"`).
- When the task asks for "the first" or "ties broken by", implement the tie rule exactly.
- Indexing an array can return `undefined` when out of range. Check the length first.

## 11. Comments

- The exported function has a one-line `/** ... */` comment that states what it returns.
- Comment why, not what. Explain a non-obvious rule from the task, a boundary condition or a formula.
- No commented-out code, no `TODO`.

## 12. Complete example

Task: "Given a list of transactions `{ account: string, amount_cents: number }`, return the balance per account as a list of `{ account: string, balance_cents: number }` sorted by account name. Return error `EMPTY_ACCOUNT` if any account name is empty."

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Transaction = { account: string; amount_cents: number };
type Balance = { account: string; balance_cents: number };

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

/** Returns the balance of each account, sorted by account name. */
export function balances(
  transactions: readonly Transaction[],
): Result<Balance[], "EMPTY_ACCOUNT"> {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.account === "") {
      return { ok: false, error: "EMPTY_ACCOUNT" };
    }
    totals.set(tx.account, (totals.get(tx.account) ?? 0) + tx.amount_cents);
  }
  const names = [...totals.keys()].sort(compareText);
  const value: Balance[] = names.map((name) => ({
    account: name,
    balance_cents: totals.get(name) ?? 0,
  }));
  return { ok: true, value };
}
```

## 13. Known TypeScript pitfalls

- Types are erased at run time. A value typed `number` can still be anything the caller sent; the tasks send valid JSON matching the described shape, so trust the shape but validate the content rules the task names.
- `const` does not make arrays or objects immutable. `const xs = [1]; xs.push(2)` is legal. Copy instead of mutating.
- The spread copy is shallow: `{ ...a }` shares nested objects and arrays with `a`.
- `array.includes(NaN)` is true but `NaN === NaN` is false. Avoid producing `NaN`; check before dividing.
- `JSON` keeps object key order as inserted. If the task requires an order, build the object in that order.
- `Math.max()` of an empty list is `-Infinity`. Handle the empty case first.
- `str.split(" ")` keeps empty parts between repeated spaces; `str.split(/\s+/)` does not drop a leading empty part. Choose deliberately.
- `str.trim()` removes all leading and trailing whitespace, including tabs and newlines. Trim only when the task allows it.
- Optional chaining (`a?.b`) returns `undefined`, not `null`. Convert with `?? null` before returning.

## 14. Formatting numbers and text in output

- Produce output strings exactly as the task specifies, character for character: no extra spaces, no trailing newline, the exact letter case.
- Format integers with `String(n)` or template literals. Do not add thousands separators unless asked.
- Pad with `String(n).padStart(2, "0")` when the task requires a fixed number of digits.

## 15. Parsing example

Task: "Parse a time of day `HH:MM` (24-hour clock, exactly two digits each) into minutes after midnight. Return error `INVALID_TIME` for any other input."

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

// Exactly two ASCII digits; Number() alone would accept " 7" or "+7".
function twoDigits(text: string): number | null {
  if (!/^[0-9]{2}$/.test(text)) {
    return null;
  }
  return Number(text);
}

/** Returns the number of minutes since 00:00 for a strict HH:MM time. */
export function minutesAfterMidnight(text: string): Result<number, "INVALID_TIME"> {
  const parts = text.split(":");
  if (parts.length !== 2) {
    return { ok: false, error: "INVALID_TIME" };
  }
  const hours = twoDigits(parts[0] ?? "");
  const minutes = twoDigits(parts[1] ?? "");
  if (hours === null || minutes === null || hours > 23 || minutes > 59) {
    return { ok: false, error: "INVALID_TIME" };
  }
  return { ok: true, value: hours * 60 + minutes };
}
```
