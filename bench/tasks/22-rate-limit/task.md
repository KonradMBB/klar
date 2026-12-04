Limit requests per client with token buckets, reading the time from a clock.

`allow_requests(clients, capacity, refill_ms, clock)`: `clients` is the list of client names, one per incoming request, in arrival order. `clock()` returns the current time in milliseconds (an integer that never decreases). Return a list of booleans, one per request: `true` if it is allowed.

- If `capacity < 1` or `refill_ms < 1`, return error `INVALID_CONFIG` without calling `clock` at all.
- Otherwise call `clock()` exactly once per request, at the start of handling that request, and never at any other time.
- Each client has its own bucket with `tokens` and `last` (a time). On a client's first request at time `t`: `tokens = capacity`, `last = t`.
- On a later request at time `t`, before deciding: `gained = floor((t - last) / refill_ms)`; if `gained > 0`, then `tokens = min(capacity, tokens + gained)` and `last = last + gained * refill_ms`. After that, if `tokens == capacity`, set `last = t` (a full bucket does not save up time).
- Then, if `tokens >= 1`: take one token and allow the request; otherwise deny it.
