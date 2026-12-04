Expire idle user sessions stored in a JSON file, using a clock.

`expire_sessions(root, max_idle_ms, clock)`: `root` is a directory path; `clock()` returns the current time in milliseconds.
1. Read `root/sessions.json`. If it does not exist, return error `NO_FILE`. If it is not valid JSON, or not a list of objects each having exactly the keys `id` (string), `user` (string) and `last_seen_ms` (integer), return error `BAD_FILE`. In both error cases do not call `clock` and write nothing.
2. Call `clock()` exactly once. A session is expired when `now - last_seen_ms > max_idle_ms`.
3. Rewrite `root/sessions.json` with only the active sessions, in their original order, keys in the order `id`, `user`, `last_seen_ms`, formatted with two-space indentation exactly as `json.dumps(value, indent=2)` in Python or `JSON.stringify(value, null, 2)` in JavaScript produce, followed by `\n`. All strings in the tests are ASCII.
4. Append one line `ID USER\n` per expired session, in their original order, to `root/expired.log`; create the file if it does not exist. Do not create or change it when nothing expired.

Return `{ "active": integer, "expired": integer }`.
