Convert a Roman numeral to an integer.

Input: `text` (string). Symbols: `I`=1, `V`=5, `X`=10, `L`=50, `C`=100, `D`=500, `M`=1000.

Accept only numerals in standard (canonical) form for the numbers 1 to 3999:
- uppercase letters only, no spaces or other characters;
- subtractive pairs only as `IV`, `IX`, `XL`, `XC`, `CD`, `CM`;
- `I`, `X`, `C`, `M` repeat at most three times in a row; `V`, `L`, `D` never repeat;
- in other words, the input must be exactly the string that the standard conversion of its value would produce (`"IIII"`, `"VX"`, `"IC"`, `"MMMM"` and `""` are invalid).

Return the value, or error `INVALID_NUMERAL` for anything else.
