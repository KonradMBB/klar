Compare two version strings.

Inputs: `a` and `b` (strings).

A valid version is one or more parts separated by single dots, for example `"1"`, `"2.10"`, `"1.0.3"`. Each part is one or more ASCII digits without leading zeros (`0` alone is allowed, `01` is not). No other characters are allowed: no spaces, letters, signs, or empty parts (`"1..2"`, `".1"`, `"1."` are invalid). Every part is smaller than one billion.

Return error `INVALID_VERSION` if `a` or `b` is not valid.

Otherwise compare part by part as numbers, from left to right; a missing part counts as 0 (so `"1.2"` equals `"1.2.0"`). Return `-1` if `a` is lower, `0` if they are equal, `1` if `a` is higher.
