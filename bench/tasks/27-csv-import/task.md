Import a CSV file of customers: write the valid rows to one file and the rejected rows to another.

`import_csv(root)`: `root` is a directory path. Read `root/input.csv`.
- If the file does not exist, return error `NO_INPUT` and write nothing.
- Lines are separated by `\n`; a trailing `\r` is removed. Lines are numbered from 1 (the header is line 1). Empty lines are skipped. No field contains a line break.
- The first line must be exactly `id,name,email,amount`, otherwise return error `BAD_HEADER` and write nothing.
- Fields are separated by commas. A field may be quoted with `"`: inside quotes, commas are ordinary characters and `""` stands for one `"`. A quoted field must start right after the comma (or at the line start) and end right before the next comma (or the line end). A row with a broken quote (unclosed, or characters between the closing quote and the next comma) or with a number of fields other than 4 is rejected with `BAD_ROW`.

Checks for each row, in this order (the first failing one is the row's error):
1. `BAD_ID`: `id` is a positive integer of ASCII digits without leading zeros;
2. `DUPLICATE_ID`: an earlier accepted row has the same id;
3. `BAD_NAME`: `name`, with leading and trailing spaces removed, is empty;
4. `BAD_EMAIL`: `email` must contain exactly one `@` with at least one character before it, and the part after it must contain a `.` that is neither its first nor its last character; no spaces anywhere;
5. `BAD_AMOUNT`: `amount` is digits, optionally followed by `.` and exactly two digits (`12`, `12.50`); no sign, no leading zeros except a single `0` before the dot.

Write `root/clean.csv`: the header `id,name,email,amount_cents`, then one line per accepted row sorted by id (numerically): the id, the trimmed name, the email, the amount in cents. Quote the name (doubling inner quotes) only if it contains a comma or a quote. Write `root/errors.csv`: the header `line,error`, then one line per rejected row in input order. In both files every line ends with `\n`.

Return `{ "imported": integer, "rejected": integer }`.
