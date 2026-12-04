Decode a run-length encoded string.

Input: `text` (string). The encoding is a sequence of groups. A group is one lowercase ASCII letter `a`–`z`, optionally followed by a count:
- without a count the letter appears once;
- a count is a decimal number of at least 2, written with ASCII digits and without leading zeros (`1`, `0`, `01` are not valid counts).

Two consecutive groups must not use the same letter (`"a2a"` is invalid; it should have been written `"a3"`). The empty string is valid and decodes to the empty string.

Return the decoded string (for example `"a3bc2"` decodes to `"aaabcc"`), or error `INVALID_FORMAT` if the input breaks any rule (uppercase letters, a leading digit, other characters, invalid counts, repeated letters).
