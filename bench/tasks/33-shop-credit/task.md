Add credit limits to the shop: an account may go below 0, down to its limit.

- `config` gets an optional field `credit_limits`: account name → limit in cents (0 or more). An account that is not listed, and every account when the field is missing, has limit 0.
- `INSUFFICIENT_FUNDS` now applies only when the payment would take the paying account below −limit (balance − amount < −limit). This holds for every paying account, `"SHOP"` included.
- New error `CREDIT_HOLD` for `order` events, checked right after `UNKNOWN_CUSTOMER` (before `EMPTY_ORDER`): the customer's balance is below 0 at that moment.
- In the result, every entry of `balances` gets a new field `available_cents` = balance + limit, after `balance_cents`.

Everything else stays as it is. The documentation does not need to be updated.
