Draw a random sample from a list with a given algorithm, using a random number source.

`sample(items, k, rng)`: `items` is a list of strings, `k` an integer. `rng(lo, hi)` returns a random integer from `lo` to `hi` inclusive.
- If `k < 0` or `k` is greater than the number of items, return error `INVALID_K` without calling `rng`.
- Otherwise use this partial Fisher–Yates shuffle and call `rng` exactly as described (any other call is a mistake): let `a` be a copy of `items` and `n` its length. For `i` from `n - 1` down to `n - k` (both included, so `k` steps): `j = rng(0, i)`; swap `a[i]` and `a[j]`. The element now at `a[i]` is the next chosen element.
- Return the chosen elements in the order they were chosen. Do not modify `items`.

Example: items `["a", "b", "c", "d"]`, k = 2, rng returning 1 then 0: step i = 3, j = 1, swap → `["a", "d", "c", "b"]`, chosen `b`; step i = 2, j = 0, swap → `["c", "d", "a", "b"]`, chosen `a`. Result `["b", "a"]`.
