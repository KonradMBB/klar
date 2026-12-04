Parse a duration such as `"1h30m15s"` into a number of seconds.

Format: one to three components written without spaces. A component is a number followed by a unit letter: `h` (hours), `m` (minutes) or `s` (seconds).
- Each unit appears at most once, and units appear in the order `h`, `m`, `s`.
- A number is one or more ASCII digits with no leading zeros (`0` alone is allowed, `05` is not).
- Units are lowercase. Nothing else is allowed: no spaces, signs, decimal points or other characters. The empty string is invalid.

Errors, checked in this order:
1. `INVALID_FORMAT` if the text does not follow the format above.
2. `OUT_OF_RANGE` if minutes are greater than 59 while hours are present, or seconds are greater than 59 while hours or minutes are present.

On success return the total number of seconds. Without a larger unit there is no upper limit (`"90m"` is 5400, `"3600s"` is 3600).
