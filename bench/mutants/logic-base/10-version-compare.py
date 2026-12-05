import re
from typing import Literal, TypedDict

from hypothesis import given, strategies as st

DIGITS = "0123456789"
# Nine digits cover every part below one billion, so longer parts are invalid.
MAX_PART_DIGITS = 9


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_VERSION"]


def _parse_part(text: str) -> int | None:
    # Check the characters before int(), which would accept " 7", "+7" or "1_0".
    if text == "" or len(text) > MAX_PART_DIGITS:
        return None
    if any(ch not in DIGITS for ch in text):
        return None
    # A leading zero is allowed only in the single part "0".
    if len(text) > 1 and text[0] == "0":
        return None
    return int(text)


def _parse_version(text: str) -> list[int] | None:
    # Returns the numeric parts, or None if any part is invalid.
    numbers: list[int] = []
    for part in text.split("."):
        number = _parse_part(part)
        if number is None:
            return None
        numbers.append(number)
    return numbers


def compare_versions(a: str, b: str) -> Ok | Err:
    """Return -1, 0 or 1 when version a is lower, equal or higher than version b."""
    left = _parse_version(a)
    right = _parse_version(b)
    if left is None or right is None:
        return {"ok": False, "error": "INVALID_VERSION"}
    # Padding the shorter version with zero parts makes "1.2" equal "1.2.0";
    # list comparison is then part by part, from left to right.
    width = max(len(left), len(right))
    left_padded = left + [0] * (width - len(left))
    right_padded = right + [0] * (width - len(right))
    if left_padded < right_padded:
        return {"ok": True, "value": -1}
    if left_padded > right_padded:
        return {"ok": True, "value": 1}
    return {"ok": True, "value": 0}


def _join_parts(parts: list[int]) -> str:
    return ".".join(str(part) for part in parts)


# Valid versions: 1 to 5 parts, each below one billion, written without leading zeros.
VALID_VERSIONS = st.lists(
    st.integers(min_value=0, max_value=999_999_999), min_size=1, max_size=5
).map(_join_parts)
# Oracle for the format: a part of up to nine digits, with no leading zero unless it is "0".
VERSION_PATTERN = r"(0|[1-9][0-9]{0,8})(\.(0|[1-9][0-9]{0,8}))*"


@given(st.text(max_size=30))
def prop_accepts_exactly_the_valid_format(text: str) -> None:
    result = compare_versions(text, "1")
    is_valid = re.fullmatch(VERSION_PATTERN, text) is not None
    assert result["ok"] == is_valid


@given(VALID_VERSIONS, VALID_VERSIONS)
def prop_antisymmetric(a: str, b: str) -> None:
    forward = compare_versions(a, b)
    backward = compare_versions(b, a)
    assert forward["ok"] and backward["ok"]
    assert forward["value"] == -backward["value"]


@given(VALID_VERSIONS)
def prop_reflexive_is_equal(a: str) -> None:
    assert compare_versions(a, a) == {"ok": True, "value": 0}


@given(VALID_VERSIONS)
def prop_trailing_zero_part_is_ignored(a: str) -> None:
    assert compare_versions(a, a + ".0") == {"ok": True, "value": 0}


@given(VALID_VERSIONS)
def prop_appending_nonzero_part_is_higher(a: str) -> None:
    assert compare_versions(a + ".1", a) == {"ok": True, "value": 1}
