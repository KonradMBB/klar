Evaluate integer arithmetic expressions. Split the code into three modules: `lexer` (tokens), `parser` (syntax tree) and `calc` (evaluation).

**Tokens.** `tokenize(expr)` turns the text into a list of `{ "type": string, "text": string }`:
- `number`: a maximal run of ASCII digits; more than one digit with a leading `0` is error `INVALID_NUMBER`;
- `name`: a maximal run of lowercase ASCII letters `a`–`z`;
- `op`: one of `+ - * / % ^`;
- `lparen` / `rparen`: `(` / `)`.
The space character separates tokens and is skipped. Any other character (including tabs and uppercase letters) is error `INVALID_CHARACTER`. The first error from the left wins. `2x` is two tokens: `number` then `name`.

**Grammar**, from lowest to highest precedence:
1. `+` and `-` (binary, left-associative);
2. `*`, `/`, `%` (left-associative);
3. unary minus `-` (prefix, may repeat: `--3` is 3). There is no unary plus;
4. `^` power, right-associative and stronger than unary minus: `-2^2` is -4, `2^3^2` is 512. The exponent may start with unary minus: `2^-1` is valid syntax;
5. a number, a variable name, or an expression in parentheses.

**Evaluation.** `evaluate(expr, vars)` returns the integer value. `vars` maps names to integers. `/` divides and rounds toward zero (`-7 / 2` is -3); `%` is the remainder with the sign of the left operand (`-7 % 2` is -1); `0^0` is 1. All values in the tests stay within ±9,007,199,254,740,991.

Errors, in this priority: first token errors (`INVALID_CHARACTER`, `INVALID_NUMBER`); then syntax errors for the whole expression: `UNEXPECTED_TOKEN` (a token where it is not allowed, for example `1 2`, `1 + * 2`, `(1))`, `+1`) and `UNEXPECTED_END` (the text ends while more is required, for example ``, `1 +`, `(1`); only then evaluation errors: `UNKNOWN_VARIABLE`, `DIVISION_BY_ZERO` (`/` or `%` by 0), `NEGATIVE_EXPONENT`. Evaluation computes the left operand completely before the right one, and the first evaluation error in that order is returned.
