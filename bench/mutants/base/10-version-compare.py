from typing import Literal, TypedDict

DIGITS = "0123456789"
# Parts must be below one billion, so at most nine digits without leading zeros.
MAX_PART_LENGTH = 9


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_VERSION"]


def _parse_part(text: str) -> int | None:
    # Strict ASCII digits; int() alone would accept spaces, signs and underscores.
    if text == "" or len(text) > MAX_PART_LENGTH:
        return None
    for ch in text:
        if ch not in DIGITS:
            return None
    if len(text) > 1 and text[0] == "0":
        return None
    return int(text)


def _parse_version(text: str) -> list[int] | None:
    # split(".") yields empty parts for "", ".1", "1." and "1..2", which _parse_part rejects.
    numbers: list[int] = []
    for part in text.split("."):
        number = _parse_part(part)
        if number is None:
            return None
        numbers.append(number)
    return numbers


def compare_versions(a: str, b: str) -> Ok | Err:
    """Return -1, 0 or 1 comparing version a to version b part by part."""
    parts_a = _parse_version(a)
    parts_b = _parse_version(b)
    if parts_a is None or parts_b is None:
        return {"ok": False, "error": "INVALID_VERSION"}
    length = max(len(parts_a), len(parts_b))
    for index in range(length):
        # A missing part counts as 0, so "1.2" equals "1.2.0".
        left = parts_a[index] if index < len(parts_a) else 0
        right = parts_b[index] if index < len(parts_b) else 0
        if left < right:
            return {"ok": True, "value": -1}
        if left > right:
            return {"ok": True, "value": 1}
    return {"ok": True, "value": 0}
