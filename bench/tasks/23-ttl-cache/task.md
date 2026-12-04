Run a sequence of operations on a key–value cache whose entries expire, reading the time from a clock.

`run_cache(ops, ttl_ms, max_size, clock)` returns one result per operation. `clock()` returns the current time in milliseconds (never decreasing). Call it exactly once per operation, at the start of the operation, and never at any other time. `ttl_ms` and `max_size` are at least 1.

- An entry stored (or last replaced) at time `s` is expired at time `t` when `t - s >= ttl_ms`. At the start of every operation, after reading the clock, remove all expired entries.
- `{ "op": "put", "key": string, "value": any JSON value }` → result `null`. If the key exists, replace its value and its stored time. If the key is new and the cache already holds `max_size` entries, first remove the least recently used entry. Both `put` and a successful `get` count as a use.
- `{ "op": "get", "key": string }` → the value, or `null` if the key is missing. A `get` does not change the stored time.
- `{ "op": "size" }` → the number of entries.
