Render rows as a plain-text table. Split the code into two modules: `columns` (cell formatting) and `render` (the table).

`format_money(cents)` formats an integer number of cents as `[-]D,DDD.CC`: thousands separated by commas, always two decimals, a minus sign for negative values (`123456` → `1,234.56`, `-5` → `-0.05`, `0` → `0.00`).

`render_table(columns, rows)`: `columns` is a list of `{ "name": string, "type": "text" | "int" | "money", "max_width"?: integer }`; each row is a list with one cell per column.
- Cell text: `text` cells as they are; `int` cells as decimal integers; `money` cells with `format_money`; a `null` cell of any type is the empty string.
- Column width = the longest of the header and all cell texts of that column, but at most `max_width` when it is given (`max_width` is always ≥ 2).
- A text longer than the width (header or cell) is cut to `width - 1` characters followed by `~`.
- `text` columns are aligned left, `int` and `money` columns right; the header follows the alignment of its column. Padding uses spaces.
- Each line is the padded columns joined with ` | `. After the header comes a separator line: for each column `-` repeated width times, joined with `-+-`.
- Trailing spaces at the end of every line are removed. Lines are joined with `\n`, with no newline at the end.
- All input text is ASCII.

Example: columns `[{"name": "item", "type": "text"}, {"name": "price", "type": "money"}]`, rows `[["tea", 450], ["cheese", 123456]]`:
```
item   |    price
-------+---------
tea    |     4.50
cheese | 1,234.56
```
