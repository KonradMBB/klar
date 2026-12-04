Call an unreliable service with retries and exponential backoff, using a sleep function.

`fetch_with_retry(outcomes, max_attempts, base_ms, max_ms, budget_ms, sleep)`: the service is simulated by `outcomes`, the list of results of successive attempts: attempt 1 gets `outcomes[0]`, attempt 2 gets `outcomes[1]`, and so on. Each outcome is `"ok"`, `"timeout"` (temporary, worth retrying) or `"error"` (permanent). `sleep(ms)` waits; call it only as described below.

- If `max_attempts < 1`, `base_ms < 0`, `max_ms < base_ms` or `budget_ms < 0`, return error `INVALID_CONFIG` without sleeping.
- Make attempts 1, 2, … in order:
  - `ok` → return the number of the attempt that succeeded;
  - `error` → return error `FATAL` immediately;
  - `timeout` → if this was attempt number `max_attempts`, return error `GAVE_UP`. Otherwise compute the delay `min(max_ms, base_ms * 2^(n-1))` where `n` is the number of this attempt. If the total of all delays slept so far plus this delay would exceed `budget_ms`, return error `GAVE_UP` without sleeping. Otherwise call `sleep(delay)` once and make the next attempt.
- If an attempt has no outcome in the list (the list is too short), treat it as `timeout`.
