## Property tests (this run)

Together with the solution, write property tests in the same file: functions named `prop_<name>` that use `hypothesis` (`from hypothesis import given, assume, strategies as st`). Each one states something that must hold for every valid input of the public function: a relation between input and result, a bound, an invariant, or agreement with a simpler, slower computation. Generate only inputs the task allows (filtered strategies or `assume`).

They run at every compilation, on hundreds of generated inputs. A failing property is reported like a compile error, with the input that breaks it. Write as many properties as it takes to make the function's correctness checkable without the task's tests.

```python
@given(st.integers(min_value=0, max_value=10_000))
def prop_half_doubles_back(n: int) -> None:
    assert half(n) * 2 in (n, n - 1)
```
