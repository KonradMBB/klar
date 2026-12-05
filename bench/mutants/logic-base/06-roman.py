from typing import Literal, TypedDict

from hypothesis import given, assume, strategies as st

SYMBOL_VALUES: dict[str, int] = {
    "I": 1,
    "V": 5,
    "X": 10,
    "L": 50,
    "C": 100,
    "D": 500,
    "M": 1000,
}
MAX_VALUE = 3999
# Greedy table: each subtractive pair sits in the table next to its larger neighbours.
ROMAN_TABLE: list[tuple[int, str]] = [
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
]


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_NUMERAL"]


Result = Ok | Err


def _value_of_symbols(text: str) -> int:
    # A symbol smaller than the symbol after it is subtracted; all others are added.
    total = 0
    for position, symbol in enumerate(text):
        value = SYMBOL_VALUES[symbol]
        is_before_larger = position + 1 < len(text) and SYMBOL_VALUES[text[position + 1]] > value
        total += -value if is_before_larger else value
    return total


def _to_roman(value: int) -> str:
    # Standard conversion; only valid for 1 <= value <= MAX_VALUE.
    parts: list[str] = []
    remaining = value
    for amount, symbol in ROMAN_TABLE:
        count, remaining = divmod(remaining, amount)
        parts.append(symbol * count)
    return "".join(parts)


@given(st.integers(min_value=1, max_value=MAX_VALUE))
def prop_canonical_form_round_trips(value: int) -> None:
    assert roman_to_int(_to_roman(value)) == {"ok": True, "value": value}


@given(st.text(alphabet="IVXLCDM", max_size=20))
def prop_accepted_text_is_canonical(text: str) -> None:
    result = roman_to_int(text)
    if result["ok"]:
        assert 1 <= result["value"] <= MAX_VALUE
        assert text == _to_roman(result["value"])


@given(st.text(min_size=1, max_size=30))
def prop_foreign_characters_rejected(text: str) -> None:
    assume(any(symbol not in SYMBOL_VALUES for symbol in text))
    assert roman_to_int(text) == {"ok": False, "error": "INVALID_NUMERAL"}


def roman_to_int(text: str) -> Result:
    """Return the value of a canonical Roman numeral from 1 to 3999, or INVALID_NUMERAL."""
    if not text or any(symbol not in SYMBOL_VALUES for symbol in text):
        return {"ok": False, "error": "INVALID_NUMERAL"}
    value = _value_of_symbols(text)
    if value < 1 or value > MAX_VALUE:
        return {"ok": False, "error": "INVALID_NUMERAL"}
    # Canonical means the text is exactly what the standard conversion of its value gives,
    # which rejects non-standard spellings such as IIII, VX and IC.
    if _to_roman(value) != text:
        return {"ok": False, "error": "INVALID_NUMERAL"}
    return {"ok": True, "value": value}
