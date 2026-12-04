Validate JSON data against a schema and list every problem. Split the code into two modules: `rules` (checks for single values) and `validate` (walking the data; contains the public function).

`validate(value, schema)` returns a list of `{ "path": string, "error": string }`. Schemas:
- `{ "type": "int", "min"?: integer, "max"?: integer }`: an integer (`true`/`false` are not integers, neither is `1.5`). Below `min` → `TOO_SMALL`, above `max` → `TOO_LARGE`.
- `{ "type": "str", "min_length"?: integer, "max_length"?: integer, "enum"?: [string] }`: a string. Shorter than `min_length` → `TOO_SHORT`, longer than `max_length` → `TOO_LONG`, not in `enum` → `NOT_IN_ENUM`. All three checks are made and may all report.
- `{ "type": "bool" }`: `true` or `false`.
- `{ "type": "list", "items": schema, "min_items"?: integer, "max_items"?: integer }`: a list; fewer than `min_items` → `TOO_SHORT`, more than `max_items` → `TOO_LONG`; every element is checked against `items`.
- `{ "type": "object", "fields": { name: schema }, "required"?: [name] }`: an object. Every present field is checked against its schema. A required field that is missing → `REQUIRED` (at the field's path). A field not in `fields` → `UNKNOWN_FIELD` (at its path).
- A value of the wrong type (including `null`) → `TYPE`, and nothing inside it is checked.

Paths: `$` is the root; field `name` of an object at path `p` is `p.name`; element `i` of a list at path `p` is `p[i]` (from 0). Example: `$.users[2].email`.

Return the errors sorted by path in plain character order (so `$.a[10]` comes before `$.a[2]`), and errors with the same path sorted by error code. An empty list means the value is valid.
