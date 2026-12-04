Compute invoice totals with VAT.

Input: `lines`, a list of records `{ "name": string, "unit_price_cents": integer, "quantity": integer, "vat_percent": integer }`.

Validation. Return the first error found, going through the lines in order, and for each line checking in this order:
1. `INVALID_QUANTITY` if `quantity` is less than 1.
2. `INVALID_PRICE` if `unit_price_cents` is negative (zero is allowed).
3. `INVALID_VAT` if `vat_percent` is not one of 0, 5, 8, 23.

Before checking lines, return `EMPTY_INVOICE` if the list is empty.

Computation for each line:
- line net = `unit_price_cents * quantity`;
- line VAT = line net × `vat_percent` / 100, rounded to a whole number of cents with halves rounded up (12.5 becomes 13, 12.49 becomes 12).

On success return `{ "net_cents": integer, "vat_cents": integer, "gross_cents": integer }`, where `net_cents` is the sum of line nets, `vat_cents` is the sum of rounded line VATs and `gross_cents` = `net_cents` + `vat_cents`.
