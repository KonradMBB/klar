import re
from itertools import groupby
from typing import Literal, TypedDict

from hypothesis import assume, given, strategies as st

LOWERCASE = "abcdefghijklmnopqrstuvwxyz"
DIGITS = "0123456789"
TEST_ALPHABET = "abz019A +"


class Ok(TypedDict):
    ok: Literal[True]
    value: str


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_FORMAT"]


def _read_count(text: str, start: int) -> tuple[int, int] | None:
    # Returns (count, next_index). No digits means the letter appears once.
    # Digits are folded by hand so that a long count never goes through int().
    end = start
    while end < len(text) and text[end] in DIGITS:
        end += 1
    if end == start:
        return (1, start)
    # A count never has a leading zero, and it must be at least 2: "1" is not written.
    if text[start] == "0":
        return None
    count = 0
    for digit in text[start:end]:
        count = count * 10 + DIGITS.index(digit)
    if count < 2:
        return None
    return (count, end)


def rle_decode(text: str) -> Ok | Err:
    """Return the decoded string, or INVALID_FORMAT if text is not a valid encoding."""
    parts: list[str] = []
    previous_letter = ""
    index = 0
    while index < len(text):
        letter = text[index]
        # Two consecutive groups with the same letter are invalid: "a2a" should be "a3".
        if letter not in LOWERCASE or letter == previous_letter:
            return {"ok": False, "error": "INVALID_FORMAT"}
        counted = _read_count(text, index + 1)
        if counted is None:
            return {"ok": False, "error": "INVALID_FORMAT"}
        count, index = counted
        parts.append(letter * count)
        previous_letter = letter
    return {"ok": True, "value": "".join(parts)}


def _reference_decode(text: str) -> str | None:
    # Slow, independent reference: grammar check by regex, then expansion.
    if re.fullmatch(r"(?:[a-z](?:[2-9]|[1-9][0-9]+)?)*", text) is None:
        return None
    # The longer count alternative must come first, or "90" would be read as "9" alone.
    groups = re.findall(r"([a-z])([1-9][0-9]+|[2-9])?", text)
    for (letter, _), (next_letter, _) in zip(groups, groups[1:]):
        if letter == next_letter:
            return None
    return "".join(letter * int(count or 1) for letter, count in groups)


def _encode(value: str) -> str:
    # Canonical encoding: a run of length 1 is written without a count.
    parts: list[str] = []
    for letter, group in groupby(value):
        length = len(list(group))
        parts.append(letter if length == 1 else f"{letter}{length}")
    return "".join(parts)


@given(st.text(alphabet=TEST_ALPHABET, max_size=30))
def prop_agrees_with_reference(text: str) -> None:
    """The result matches a regex-based reference on random text, valid or not."""
    expected = _reference_decode(text)
    if expected is None:
        assert rle_decode(text) == {"ok": False, "error": "INVALID_FORMAT"}
    else:
        assert rle_decode(text) == {"ok": True, "value": expected}


@given(st.text(alphabet=TEST_ALPHABET, max_size=30))
def prop_valid_input_is_canonical(text: str) -> None:
    """Every accepted input is already canonical: re-encoding the output gives it back."""
    result = rle_decode(text)
    if result["ok"]:
        assert _encode(result["value"]) == text


@given(
    st.lists(
        st.tuples(st.sampled_from(LOWERCASE), st.integers(min_value=1, max_value=300)),
        max_size=25,
    )
)
def prop_canonical_runs_decode_to_their_expansion(runs: list[tuple[str, int]]) -> None:
    """Runs written in canonical form decode to the repeated letters."""
    assume(all(a != b for (a, _), (b, _) in zip(runs, runs[1:])))
    text = "".join(letter if count == 1 else f"{letter}{count}" for letter, count in runs)
    expected = "".join(letter * count for letter, count in runs)
    assert rle_decode(text) == {"ok": True, "value": expected}


@given(st.sampled_from(LOWERCASE), st.integers(min_value=1, max_value=999))
def prop_same_letter_twice_is_rejected(letter: str, count: int) -> None:
    """Two consecutive groups with the same letter are invalid, whatever the counts."""
    assert rle_decode(f"{letter}{count}{letter}") == {"ok": False, "error": "INVALID_FORMAT"}


@given(st.sampled_from(LOWERCASE), st.integers(min_value=1, max_value=10**6))
def prop_leading_zero_count_is_rejected(letter: str, count: int) -> None:
    """A count written with a leading zero is invalid."""
    assert rle_decode(f"{letter}0{count}") == {"ok": False, "error": "INVALID_FORMAT"}
