Find the most frequent words in a text.

Inputs: `text` (string), `n` (integer, never negative).

- A word is a maximal run of ASCII letters `a`–`z` or `A`–`Z`. Every other character (digits, spaces, apostrophes, hyphens, punctuation, non-ASCII letters) separates words.
- Words are compared case-insensitively and reported in lowercase.

Return a list of records `{ "word": string, "count": integer }` for the `n` most frequent words, sorted by `count` descending, and words with equal counts sorted alphabetically ascending. If there are fewer than `n` distinct words, return all of them. For `n` equal to 0 or a text without words, return an empty list.
