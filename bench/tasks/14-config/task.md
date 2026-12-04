Read an INI-style configuration file and check it against a schema. Split the code into two modules: `ini` (parsing) and `schema` (validation).

**Parsing.** `parse_ini(text)` returns `{ "data": { section: { key: value } }, "errors": [{ "line": integer, "error": string }] }`.
- Lines are separated by `\n` (a trailing `\r` is removed) and numbered from 1. Leading and trailing spaces and tabs of a line are ignored.
- Empty lines are skipped; a line starting with `;` or `#` is a comment.
- A line starting with `[` is a section header `[name]`; the name must match `[a-z][a-z0-9_]*`, otherwise `BAD_SECTION`. A repeated section gives `DUPLICATE_SECTION`, and the keys that follow go into the existing section.
- A line containing `=` is `key = value`, split at the first `=`. The key (trimmed) must match `[a-z][a-z0-9_]*`, otherwise `BAD_KEY`. The value is trimmed and may be empty. A key before any section is `NO_SECTION`. A repeated key in a section is `DUPLICATE_KEY`; the first value is kept.
- Any other line is `BAD_LINE`.
- Every valid section appears in `data`, even without keys. Errors are listed in line order.

**Validation.** `apply_schema(data, schema)` returns `{ "config": {...}, "errors": [{ "path": string, "error": string }] }`. The schema maps sections to keys to rules `{ "type": "int" | "bool" | "str" | "list", "required"?: boolean, "default"?: value, "min"?: integer, "max"?: integer }`. Paths are `section` or `section.key`.
- `int`: optional `-`, then digits without leading zeros (`0` is fine, `-0` and `007` are not), otherwise `NOT_INT`. Then `min`/`max` (inclusive): `TOO_SMALL` / `TOO_LARGE`.
- `bool`: `true`, `yes`, `on` → true; `false`, `no`, `off` → false; letter case ignored; otherwise `NOT_BOOL`.
- `str`: the value as it is.
- `list`: split at `,`, trim every item, drop empty items; a list of strings.
- A key missing from `data`: if `required` is true → `MISSING`; else if it has a `default` → use the default; else leave it out.
- A key with an invalid value is left out of `config` (no default instead).
- A key in `data` that the schema does not know → `UNKNOWN_KEY`. A whole section the schema does not know → `UNKNOWN_SECTION` (one error for the section, none for its keys).
- `config` contains every section of the schema (possibly empty objects). `errors` are sorted by path, then by error code (plain character order).
