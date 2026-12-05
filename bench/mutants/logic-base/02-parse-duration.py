import re
from typing import Literal, TypedDict

from hypothesis import given, strategies as st

DIGITS = "0123456789"
# A unit may only appear after every unit before it, so each unit appears at most once.
UNIT_ORDER = "hms"
UNIT_SECONDS = {"h": 3600, "m": 60, "s": 1}
# Oracle for the property tests: "0" alone, or a number without leading zeros, per unit.
REFERENCE_PATTERN = r"(?:(0|[1-9][0-9]*)h)?(?:(0|[1-9][0-9]*)m)?(?:(0|[1-9][0-9]*)s)?"
ALPHABET = "0123456789hmsHMS +-."


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_FORMAT", "OUT_OF_RANGE"]


class Component(TypedDict):
    number: int
    unit: str


def _components(text: str) -> list[Component] | None:
    # Reads "<digits><unit>" pairs left to right; None means the text breaks the format.
    components: list[Component] = []
    number = 0
    digit_count = 0
    for ch in text:
        if ch in DIGITS:
            # A leading zero stands alone: "0" is allowed, "05" is not.
            if digit_count > 0 and number == 0:
                return None
            # Build the value digit by digit; int() would reject very long digit runs.
            number = number * 10 + DIGITS.index(ch)
            digit_count += 1
        elif ch in UNIT_ORDER and digit_count > 0:
            components.append({"number": number, "unit": ch})
            number = 0
            digit_count = 0
        else:
            return None
    if digit_count > 0 or not components:
        return None
    return components


def _is_ordered(components: list[Component]) -> bool:
    # Positions in UNIT_ORDER must strictly increase: no unit repeats and none is out of order.
    positions = [UNIT_ORDER.index(component["unit"]) for component in components]
    return all(before < after for before, after in zip(positions, positions[1:]))


def _reference(text: str) -> Ok | Err:
    """Slow, obvious oracle: a regex for the format, then the range rules."""
    if text == "":
        return {"ok": False, "error": "INVALID_FORMAT"}
    match = re.fullmatch(REFERENCE_PATTERN, text)
    if match is None:
        return {"ok": False, "error": "INVALID_FORMAT"}
    hours_text, minutes_text, seconds_text = match.groups()
    has_hours = hours_text is not None
    has_minutes = minutes_text is not None
    hours = int(hours_text or "0")
    minutes = int(minutes_text or "0")
    seconds = int(seconds_text or "0")
    if has_hours and minutes > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    if (has_hours or has_minutes) and seconds > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    return {"ok": True, "value": hours * 3600 + minutes * 60 + seconds}


@st.composite
def _well_formed(draw: st.DrawFn) -> str:
    # Any non-empty, ordered subset of the units, each number written without leading zeros.
    mask = draw(st.integers(min_value=1, max_value=7))
    parts: list[str] = []
    for bit, unit in enumerate(UNIT_ORDER):
        if (mask >> bit) & 1:
            number = draw(st.integers(min_value=0, max_value=1_000_000))
            parts.append(f"{number}{unit}")
    return "".join(parts)


@given(st.text(alphabet=ALPHABET, max_size=16))
def prop_matches_reference(text: str) -> None:
    assert parse_duration(text) == _reference(text)


@given(_well_formed())
def prop_well_formed_matches_reference(text: str) -> None:
    assert parse_duration(text) == _reference(text)


@given(_well_formed())
def prop_leading_zero_is_invalid(text: str) -> None:
    assert parse_duration("0" + text) == {"ok": False, "error": "INVALID_FORMAT"}


def parse_duration(text: str) -> Ok | Err:
    """Return the total seconds of a duration such as "1h30m15s", or the error code."""
    components = _components(text)
    if components is None or not _is_ordered(components):
        return {"ok": False, "error": "INVALID_FORMAT"}
    total = 0
    has_larger_unit = False
    for component in components:
        number = component["number"]
        unit = component["unit"]
        # Minutes and seconds are limited to 59 only when a larger unit comes before them.
        if unit != "h" and has_larger_unit and number > 59:
            return {"ok": False, "error": "OUT_OF_RANGE"}
        total += number * UNIT_SECONDS[unit]
        has_larger_unit = True
    return {"ok": True, "value": total}
