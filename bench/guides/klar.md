## 15. Klar in this benchmark

- The solution is one file, `solution.klar`, with no `import`. The test harness calls the function the task names. Parameter names are not visible from outside, so write them in `lowerCamel`.
- This compiler version checks syntax, names, the call rule, assignments, `return` on every path, patterns and type names, and runs `examples` blocks (optional). Contracts and value kinds (`Int + Str`, a missing record field) are checked while the program runs. Types and `match` exhaustiveness are not checked statically yet. Effects (`uses`) are not available.
- Function arguments and return values are converted to and from JSON like this:

| Klar | JSON |
| --- | --- |
| `Int`, `Dec` | number |
| `Str`, `Bool` | string, boolean |
| `List<T>`, tuple | array (a pair `(a, b)` is `[a, b]`) |
| record | object. Field names are exactly as the task writes them, for example `balance_cents`. This replaces the `lowerCamel` rule for record fields. |
| `Option<T>` | `Some(x)` is `x`, `None` is `null` |
| `Result<T, E>` | `Ok(v)` is `{"ok": true, "value": v}`, `Err(e)` is `{"ok": false, "error": e}` |
| union variant without fields | its name in UPPER_SNAKE_CASE: `InvalidAmount` is `"INVALID_AMOUNT"` |

So the error codes of a task are a union whose variants have no fields:

```rust
type Account = { id: Str, balance_cents: Int }

type TransferError =
  | InvalidAmount
  | SameAccount

fn deposit(account: Account, amountCents: Int) -> Result<Account, TransferError> {
  if amountCents <= 0 { return Err(InvalidAmount) }
  return Ok({ ...account, balance_cents: account.balance_cents + amountCents })
}
```
