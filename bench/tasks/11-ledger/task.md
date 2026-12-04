Process a text file of bank transfers. Split the code into two modules: `parse` (reading one line) and `ledger` (processing the whole text).

**Line format.** A transfer line has exactly four fields separated by `;`: `DATE;FROM;TO;AMOUNT`, for example `2026-03-01;ACC1;ACC2;12.50`. Fields are not trimmed: a space anywhere makes the field invalid.
- `DATE` is `YYYY-MM-DD` and must be a real calendar date (leap years: divisible by 4, except centuries not divisible by 400).
- `FROM` and `TO` are account names: 1 to 12 characters, each an uppercase ASCII letter `A`–`Z` or a digit.
- `AMOUNT` is a positive decimal number with exactly two digits after the dot (`12.50`, `0.05`). The integer part has no leading zeros (`0.50` is fine, `00.50` and `012.00` are not). `0.00` is not positive.

`parse_line(line)` returns the parsed transfer `{ "date": string, "from": string, "to": string, "amount_cents": integer }`, or the first error found, checking in this order: `BAD_FIELD_COUNT`, `BAD_DATE`, `BAD_ACCOUNT` (check `FROM`, then `TO`), `BAD_AMOUNT`.

**Whole text.** `run_ledger(text, opening)` processes the lines of `text` in order. `opening` maps account names to opening balances in cents; only these accounts exist.
- Lines are separated by `\n`; a trailing `\r` at the end of a line is removed first. Lines are numbered from 1.
- Empty lines and lines whose first character is `#` are skipped.
- A transfer is rejected with the first error that applies, in this order: a `parse_line` error; `OUT_OF_ORDER` if its date is earlier than the date of the last accepted transfer; `SAME_ACCOUNT` if `FROM` equals `TO`; `UNKNOWN_ACCOUNT` if `FROM` or `TO` is not in `opening`; `INSUFFICIENT_FUNDS` if the current balance of `FROM` is smaller than the amount.
- An accepted transfer moves the amount from `FROM` to `TO` immediately, so later lines see the new balances.

Return `{ "balances": [...], "rejected": [...] }`: `balances` lists every account of `opening` as `{ "account": string, "balance_cents": integer }`, sorted by account name; `rejected` lists `{ "line": integer, "error": string }` in line order.
