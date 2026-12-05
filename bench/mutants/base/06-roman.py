from typing import Literal, TypedDict

SYMBOL_VALUES: dict[str, int] = {
    "I": 1,
    "V": 5,
    "X": 10,
    "L": 50,
    "C": 100,
    "D": 500,
    "M": 1000,
}

# Canonical building blocks, largest first; greedy use yields the standard form.
CANONICAL_PARTS: tuple[tuple[int, str], ...] = (
    (1000, "M"),
    (900, "CM"),
    (500, "D"),
    (400, "CD"),
    (100, "C"),
    (90, "XC"),
    (50, "L"),
    (40, "XL"),
    (10, "X"),
    (9, "IX"),
    (5, "V"),
    (4, "IV"),
    (1, "I"),
)

MIN_VALUE = 1
MAX_VALUE = 3999


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_NUMERAL"]


def _int_to_roman(number: int) -> str:
    parts: list[str] = []
    remaining = number
    for amount, symbols in CANONICAL_PARTS:
        count = remaining // amount
        parts.append(symbols * count)
        remaining -= amount * count
    return "".join(parts)


def _loose_value(text: str) -> int:
    # Subtractive reading: a symbol smaller than its successor counts negative.
    total = 0
    for index, symbol in enumerate(text):
        current = SYMBOL_VALUES[symbol]
        has_larger_next = index + 1 < len(text) and SYMBOL_VALUES[text[index + 1]] > current
        if has_larger_next:
            total -= current
        else:
            total += current
    return total


def roman_to_int(text: str) -> Ok | Err:
    """Return the integer value of a canonical Roman numeral between 1 and 3999."""
    if text == "":
        return {"ok": False, "error": "INVALID_NUMERAL"}
    for symbol in text:
        if symbol not in SYMBOL_VALUES:
            return {"ok": False, "error": "INVALID_NUMERAL"}
    value = _loose_value(text)
    if value < MIN_VALUE or value > MAX_VALUE:
        return {"ok": False, "error": "INVALID_NUMERAL"}
    # Canonical form is unique, so the input must equal the standard spelling of its value.
    if _int_to_roman(value) != text:
        return {"ok": False, "error": "INVALID_NUMERAL"}
    return {"ok": True, "value": value}
