Replay a log of order events through a state machine. Split the code into two modules: `states` (the state machine) and `replay` (processing the log).

**States** and the events allowed in each:

| State | Allowed events |
| --- | --- |
| `created` | `pay`, `cancel` |
| `paid` | `ship`, `cancel` |
| `shipped` | `deliver` |
| `delivered` | `refund` |
| `cancelled` | `refund` |
| `refunded` | none |

`allowed_events(state)` returns the allowed event types of a state, sorted alphabetically (empty list for `refunded`).

**Replay.** `replay(events)` processes the events in order (indexes from 0). Each event has `type` and `id`; `create`, `pay` and `refund` also have an integer amount: `create` has `total_cents`, `pay` and `refund` have `amount_cents`.
- `create` adds a new order in state `created` with paid and refunded amounts 0.
- `pay` adds to the paid amount. The order stays `created` until the paid amount reaches `total_cents`; then it becomes `paid`.
- `ship` → `shipped`; `deliver` → `delivered`; `cancel` → `cancelled`.
- `refund` adds to the refunded amount. If the refunded amount then equals the paid amount, the state becomes `refunded`; otherwise the state does not change.

An event with an error changes nothing and is recorded as `{ "index": integer, "error": string }`. Check in this order:
1. `DUPLICATE_ORDER` for `create` with an existing id; `UNKNOWN_ORDER` for any other event whose id does not exist;
2. `INVALID_AMOUNT` if the amount of `create`, `pay` or `refund` is 0 or negative;
3. `INVALID_TRANSITION` if the event type is not allowed in the order's current state (see the table; `create` is always allowed for a new id);
4. `OVERPAYMENT` if a payment would make the paid amount exceed `total_cents`; `REFUND_TOO_LARGE` if a refund would make the refunded amount exceed the paid amount.

Return `{ "orders": [{ "id": string, "state": string, "paid_cents": integer, "refunded_cents": integer }], "errors": [...] }`, orders sorted by id, errors in event order.
