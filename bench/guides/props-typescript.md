## Property tests (this run)

Together with the solution, write property tests in the same file: exported functions named `prop_<name>` that use `fast-check` (`import fc from "fast-check";`). Each one states something that must hold for every valid input of the public function: a relation between input and result, a bound, an invariant, or agreement with a simpler, slower computation. Generate only inputs the task allows (filtered arbitraries or `fc.pre`).

They run at every compilation, on hundreds of generated inputs. A failing property is reported like a compile error, with the input that breaks it. Write as many properties as it takes to make the function's correctness checkable without the task's tests.

```ts
export function prop_halfDoublesBack(): void {
  fc.assert(fc.property(fc.integer({ min: 0, max: 10_000 }), (n) => [n, n - 1].includes(half(n) * 2)));
}
```
