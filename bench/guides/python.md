# Python style guide (benchmark variant)

You write Python 3.13 code that a human reviewer must be able to check quickly. Correctness first, then clarity. Follow every rule below. When a rule and a habit conflict, the rule wins.

## 1. Files and layout

- One task is one file. Put all helpers, constants and type definitions in that file.
- Use only the standard library. Never import third-party packages (no `numpy`, `pydantic`, `attrs`, `regex`).
- Order inside the file: imports, constants, type definitions, helper functions, the public function last.
- Do not execute anything at import time: no `print`, no reading input, no top-level test code, no `if __name__ == "__main__":` block.
- Four-space indentation, lines up to 100 characters, double quotes for strings, two blank lines between top-level definitions. Write code as `black` would format it.

## 2. Naming

- Functions, variables and parameters: `snake_case`. Constants: `UPPER_SNAKE_CASE`. Classes and type aliases: `PascalCase`.
- Names describe content, not type: `prices`, not `price_list`; `seconds`, not `n`.
- Booleans read as questions: `is_valid`, `has_digits`.
- Short names (`i`, `x`, `k`) are fine only inside a loop or comprehension of three lines or fewer.
- Never shadow built-ins (`list`, `dict`, `str`, `id`, `sum`, `max`, `min`, `input`, `type`).

## 3. Type hints

- Every function has full type hints on every parameter and on the return value, including private helpers.
- Use built-in generics: `list[int]`, `dict[str, int]`, `tuple[int, int]`, `int | None`. Do not import `List`, `Dict`, `Optional` or `Union` from `typing`.
- Describe dictionaries with a fixed shape using `TypedDict`:

```python
from typing import TypedDict


class Item(TypedDict):
    name: str
    price_cents: int
```

- Use `Literal` for a closed set of strings: `Literal["INVALID_FORMAT", "OUT_OF_RANGE"]`.
- Never use `Any`. If a value can have several shapes, write the union.

## 4. Data in and out

- Function inputs and outputs in this project are plain JSON-like values: `int`, `str`, `bool`, `None`, `list` and `dict` with string keys. Return exactly the shape the task describes, with exactly the key names it uses.
- A record such as `{"id": "a", "balance": 100}` is a `dict`; describe it with `TypedDict`. Do not return dataclass or custom class instances.
- A pair or tuple in the task description is returned as a `list` of two elements (`[a, b]`), because it travels as JSON.
- An absent value is `None`.
- Money and other exact quantities are `int` (for example cents). Never use `float` for money. If you need fractions, use `decimal.Decimal` internally and convert the result to the type the task asks for.

## 5. Errors: results, not exceptions

Expected failures (invalid input, rule violations) are part of the return value. Do not raise exceptions for them, and do not let built-in exceptions escape.

```python
from typing import Literal, TypedDict


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: str


Result = Ok | Err


def parse_age(text: str) -> Result:
    if not text.isdigit():
        return {"ok": False, "error": "NOT_A_NUMBER"}
    age = int(text)
    if age > 150:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    return {"ok": True, "value": age}
```

- The success shape is always `{"ok": True, "value": ...}` and the failure shape is always `{"ok": False, "error": "CODE"}`, where `CODE` is one of the codes listed in the task.
- Validate input before using it. Check every case the task names, in the order the task lists them when several could apply.
- Never use bare `except:` or `except Exception:`. If a standard function can raise (for example `int("x")`), check the input first so it cannot.
- `assert` is not error handling. Do not use it in solutions.

## 6. Purity and mutation

- The public function is pure: same inputs, same output. It does not read files, the network, the clock, environment variables or random numbers, and it does not print.
- Never modify arguments. Copy before changing: `sorted(items)` instead of `items.sort()`, `{**account, "balance": new}` instead of `account["balance"] = new`.
- No global mutable state, no `global` or `nonlocal`, no caches stored on module level.
- Local variables may change inside a function; keep their scope small.

## 7. Control flow

- Prefer early returns over deep nesting:

```python
def grade(score: int) -> str:
    if score < 0 or score > 100:
        return "INVALID"
    if score >= 90:
        return "A"
    if score >= 75:
        return "B"
    return "C"
```

- Use `for` loops over collections; use `while` only when the number of steps is not known in advance.
- Use a comprehension only for a simple map or filter that fits on one or two lines. Otherwise write a loop.
- Use `match` only for structural matching on shapes; for simple comparisons use `if`.
- No recursion when a loop does the job; no recursion deeper than the input size.
- No `lambda` longer than one short expression. Prefer a named function.
- No ternary expressions inside other expressions; one ternary per line at most.

## 8. Strings and parsing

- Treat input text strictly. Accept exactly the format the task describes and reject everything else with the task's error code.
- Watch the edge cases: empty string, leading or trailing spaces, repeated separators, uppercase versus lowercase, leading zeros, signs (`+5`, `-0`).
- `str.isdigit()` accepts some non-ASCII digits. For ASCII-only digits use `ch in "0123456789"` or `ch.isascii() and ch.isdigit()`.
- `int()` accepts spaces, signs and underscores (`int(" +1_0 ")` is `10`). Validate characters before calling it.
- Build strings with `"".join(parts)` or f-strings, not repeated `+=` in large loops.
- Do not use regular expressions when a few explicit checks are clearer. If you use `re`, use `re.fullmatch` and keep the pattern short and commented.

## 9. Numbers

- Integer division of negatives rounds down in Python (`-7 // 2` is `-4`). If the task says "round toward zero" or "round half up", implement it explicitly.
- Rounding half up for non-negative integers: `(a * 2 + b) // (2 * b)` computes `round_half_up(a / b)`. Do not use `round()`: it rounds half to even.
- Python integers never overflow. Do not add overflow checks the task does not ask for.

## 10. Collections and ordering

- `sorted()` is stable. To sort by several keys, use a key tuple: `sorted(rows, key=lambda r: (-r["count"], r["word"]))`.
- Dictionaries keep insertion order. If the task requires an order, sort explicitly; never rely on insertion order to look "sorted".
- When the task asks for "the first" or "ties broken by", implement the tie rule exactly.
- Return new lists and dicts; never return an argument object itself after modifying it.

## 11. Comments and docstrings

- The public function has a one-line docstring that states what it returns.
- Comment why, not what. Explain a non-obvious rule from the task, a boundary condition or a formula.
- No commented-out code, no `TODO`.

## 12. Complete example

Task: "Given a list of transactions `{"account": str, "amount_cents": int}`, return the balance per account as a list of `{"account": str, "balance_cents": int}` sorted by account name. Return error `EMPTY_ACCOUNT` if any account name is empty."

```python
from typing import Literal, TypedDict


class Transaction(TypedDict):
    account: str
    amount_cents: int


class Balance(TypedDict):
    account: str
    balance_cents: int


class Ok(TypedDict):
    ok: Literal[True]
    value: list[Balance]


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["EMPTY_ACCOUNT"]


def balances(transactions: list[Transaction]) -> Ok | Err:
    """Return the balance of each account, sorted by account name."""
    totals: dict[str, int] = {}
    for tx in transactions:
        if tx["account"] == "":
            return {"ok": False, "error": "EMPTY_ACCOUNT"}
        totals[tx["account"]] = totals.get(tx["account"], 0) + tx["amount_cents"]
    result: list[Balance] = [
        {"account": name, "balance_cents": totals[name]} for name in sorted(totals)
    ]
    return {"ok": True, "value": result}
```

## 13. Known Python pitfalls

- Mutable default arguments are shared between calls. Never write `def f(items: list[int] = [])`; use `None` and create the list inside.
- Assignment does not copy. `b = a` makes both names point to the same list. Use `list(a)`, `dict(a)` or `{**a}` for a shallow copy, and copy nested lists explicitly.
- `[[0] * 3] * 2` repeats the same inner list. Use `[[0] * 3 for _ in range(2)]`.
- Do not add or remove dictionary keys while iterating over the same dictionary. Iterate over `list(d)` or build a new dictionary.
- `bool` is a subclass of `int`: `True == 1` and `isinstance(True, int)` are both true. If a value must be a real integer, check `type(x) is int`.
- Use `==` for value comparison. `is` is only for `None`, `True` and `False`.
- `str.split()` without an argument splits on any whitespace and drops empty parts; `str.split(" ")` keeps empty parts. Choose deliberately.
- `str.strip()` removes all leading and trailing whitespace, including tabs and newlines. Strip only when the task allows it.
- `max()` and `min()` raise on an empty sequence. Handle the empty case first or pass `default=`.
- Slicing never raises (`"abc"[5:]` is `""`), but indexing does (`"abc"[5]`). Check lengths before indexing.
- `sum()` of an empty list is `0`, which may hide a missing case. Decide what an empty input should return.

## 14. Parsing example

Task: "Parse a time of day `HH:MM` (24-hour clock, exactly two digits each) into minutes after midnight. Return error `INVALID_TIME` for any other input."

```python
from typing import Literal, TypedDict

DIGITS = "0123456789"


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_TIME"]


def _two_digits(text: str) -> int | None:
    # Exactly two ASCII digits; int() alone would accept " 7" or "+7".
    if len(text) != 2 or text[0] not in DIGITS or text[1] not in DIGITS:
        return None
    return int(text)


def minutes_after_midnight(text: str) -> Ok | Err:
    """Return the number of minutes since 00:00 for a strict HH:MM time."""
    parts = text.split(":")
    if len(parts) != 2:
        return {"ok": False, "error": "INVALID_TIME"}
    hours = _two_digits(parts[0])
    minutes = _two_digits(parts[1])
    if hours is None or minutes is None or hours > 23 or minutes > 59:
        return {"ok": False, "error": "INVALID_TIME"}
    return {"ok": True, "value": hours * 60 + minutes}
```

## 15. Formatting numbers and text in output

- Produce output strings exactly as the task specifies, character for character: no extra spaces, no trailing newline, the exact letter case.
- Format integers with `str(n)` or f-strings (`f"{n}"`). Do not add thousands separators unless asked.
- Pad with `f"{n:02d}"` when the task requires a fixed number of digits.
