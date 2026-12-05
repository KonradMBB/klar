# Shop

A small order system: a price list with promotions, an order life cycle and a ledger of customer accounts. The public function is `run_shop(config, events)` (TypeScript: `runShop`) in the module `shop`. It replays a log of events and returns the final state.

## Config

- `catalog`: SKU → `{ "price_cents": integer, "category": string }`.
- `promotions`: a list of promotions (see Pricing).
- `accounts`: account name → opening balance in cents. It always contains the shop's own account `"SHOP"`; every other account is a customer.

## Events

Every event has `type` and `date` (`YYYY-MM-DD`). Indexes count from 0.

| Type | Other fields |
| --- | --- |
| `order` | `id`, `customer`, `items`: list of `{ "sku": string, "qty": integer }` |
| `pay`, `refund` | `id`, `amount_cents` |
| `ship`, `deliver`, `cancel` | `id` |

An event with an error changes nothing and is recorded as `{ "index": integer, "error": string }`. Checks, in this order (the first that applies wins):
1. `BAD_DATE`: `date` is not a real calendar date `YYYY-MM-DD` (leap years: divisible by 4, except centuries not divisible by 400).
2. `OUT_OF_ORDER`: `date` is earlier than the date of the last accepted event.
3. For `order`: `DUPLICATE_ORDER` (the id exists), `UNKNOWN_CUSTOMER` (not in `accounts`, or `"SHOP"`), `EMPTY_ORDER` (no items), then for each item in order `UNKNOWN_SKU`, then `INVALID_QTY` (qty < 1). For any other type: `UNKNOWN_ORDER` (the id does not exist).
4. `INVALID_AMOUNT`: the amount of `pay` or `refund` is 0 or negative.
5. `INVALID_TRANSITION`: the event type is not allowed in the order's state (table below).
6. `OVERPAYMENT`: paid + amount > total. `REFUND_TOO_LARGE`: refunded + amount > paid.
7. `INSUFFICIENT_FUNDS`: the paying account has less than the amount (`pay`: the customer; `refund`: `"SHOP"`).

| State | Allowed events |
| --- | --- |
| `created` | `pay`, `cancel` |
| `paid` | `ship`, `cancel` |
| `shipped` | `deliver` |
| `delivered` | `refund` |
| `cancelled` | `refund` |
| `refunded` | none |

Effects of accepted events:
- `order`: the items are priced (see Pricing); the order starts in state `created` with paid and refunded amounts 0. An order whose total is 0 starts in state `paid`.
- `pay`: moves the amount from the customer's account to `"SHOP"`; the order becomes `paid` when the paid amount equals the total.
- `refund`: moves the amount from `"SHOP"` to the customer; the order becomes `refunded` when the refunded amount equals the paid amount.
- `ship` → `shipped`, `deliver` → `delivered`, `cancel` → `cancelled`.

## Pricing

Items with the same SKU are added together. `subtotal` = sum of price × quantity. Promotions, applied in this order:
1. `{ "type": "bulk", "sku": string, "buy": integer, "free": integer }`: for every full group of `buy + free` units of that SKU, `free` units cost nothing.
2. `{ "type": "category", "category": string, "percent": integer }`: `percent`% of the category's total after its bulk discounts, rounded to whole cents with halves rounded up.

Only the first promotion of a type for the same SKU (or category) counts. Discounts are listed as `{ "type", "target", "amount" }`: bulk discounts sorted by SKU, then category discounts sorted by category; discounts of 0 are left out. `total` = subtotal − all discounts.

## Result

```
{ "orders": [{ "id", "customer", "state", "subtotal_cents", "discounts", "total_cents", "paid_cents", "refunded_cents" }],
  "balances": [{ "account", "balance_cents" }],
  "errors": [{ "index", "error" }] }
```
Orders are sorted by id, balances by account name (plain character order), errors by index.
