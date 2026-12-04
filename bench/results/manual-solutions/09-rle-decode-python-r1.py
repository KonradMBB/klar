from typing import Literal, TypedDict

DIGITS = "0123456789"
LETTERS = "abcdefghijklmnopqrstuvwxyz"


class Ok(TypedDict):
    ok: Literal[True]
    value: str


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_FORMAT"]


def _read_count(text: str, start: int) -> tuple[int, int] | None:
    """Return (count, next_index) for the digits at start, or None if the count is invalid."""
    end = start
    while end < len(text) and text[end] in DIGITS:
        end += 1
    if end == start:
        # No digits: the letter appears once.
        return (1, start)
    digits = text[start:end]
    # Leading zeros are forbidden, and an explicit count must be at least 2.
    if digits[0] == "0":
        return None
    count = int(digits)
    if count < 2:
        return None
    return (count, end)


def rle_decode(text: str) -> Ok | Err:
    """Return the decoded string of a strict run-length encoding."""
    parts: list[str] = []
    previous_letter: str | None = None
    index = 0
    while index < len(text):
        letter = text[index]
        if letter not in LETTERS:
            return {"ok": False, "error": "INVALID_FORMAT"}
        if letter == previous_letter:
            return {"ok": False, "error": "INVALID_FORMAT"}
        parsed = _read_count(text, index + 1)
        if parsed is None:
            return {"ok": False, "error": "INVALID_FORMAT"}
        count, index = parsed
        parts.append(letter * count)
        previous_letter = letter
    return {"ok": True, "value": "".join(parts)}
