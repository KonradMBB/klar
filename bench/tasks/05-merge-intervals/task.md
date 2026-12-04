Merge overlapping intervals.

Input: `intervals`, a list of pairs `[start, end]` of integers. Each pair means the closed range from `start` to `end`, both included.

- Return error `INVALID_INTERVAL` if any pair has `start` greater than `end`.
- Otherwise merge every group of intervals that overlap or touch (they share at least one point, so `[1, 3]` and `[3, 5]` merge into `[1, 5]`, but `[1, 3]` and `[4, 5]` stay separate).

On success return the merged intervals as a list of pairs sorted by `start` ascending. The input may be in any order and may be empty (then return an empty list). Do not modify the input.
