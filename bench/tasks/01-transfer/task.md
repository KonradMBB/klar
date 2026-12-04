Transfer money between two accounts.

An account is a record `{ "id": string, "balance_cents": integer }`.

Inputs: `source` (account), `target` (account), `amount_cents` (integer).

Check, in this order, and return the first error that applies:
1. `INVALID_AMOUNT` if `amount_cents` is zero or negative.
2. `SAME_ACCOUNT` if both accounts have the same `id`.
3. `INSUFFICIENT_FUNDS` if `source.balance_cents` is smaller than `amount_cents`.

On success return the pair `[updated_source, updated_target]`: the source balance decreased and the target balance increased by `amount_cents`. Other fields stay unchanged. Do not modify the inputs.
