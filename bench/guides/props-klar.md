## Contracts (this run)

On the public function and on its helpers, write contracts (`requires` and `ensures`, section 8). Each `ensures` states something that must hold for every valid input: a relation between input and result, a bound, an invariant, or agreement with a simpler, slower computation. Use `requires` to exclude inputs the task does not allow.

The compiler checks them at every compilation, on hundreds of generated inputs. A broken contract is reported as a compile error, with the input that breaks it. Write as many contracts as it takes to make the function's correctness checkable without the task's tests.

```rust
fn half(n: Int) -> Int
  requires n >= 0
  ensures r => r * 2 == n || r * 2 == n - 1
{
  return n / 2
}
```
