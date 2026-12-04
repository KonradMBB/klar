from typing import Literal, TypedDict

DIGITS = "0123456789"
UNIT_ORDER = "hms"
UNIT_SECONDS = {"h": 3600, "m": 60, "s": 1}


class Ok(TypedDict):
    ok: Literal[True]
    value: int


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_FORMAT", "OUT_OF_RANGE"]


def _split_components(text: str) -> dict[str, int] | None:
    # Returns unit -> amount, or None if the text breaks the format rules.
    amounts: dict[str, int] = {}
    last_rank = -1
    digits = ""
    for ch in text:
        if ch in DIGITS:
            digits = f"{digits}{ch}"
            continue
        if ch not in UNIT_ORDER or digits == "":
            return None
        if len(digits) > 1 and digits[0] == "0":
            return None
        rank = UNIT_ORDER.index(ch)
        # Strictly increasing rank enforces both "at most once" and the h, m, s order.
        if rank <= last_rank:
            return None
        last_rank = rank
        amounts[ch] = int(digits)
        digits = ""
    if digits != "" or len(amounts) == 0:
        return None
    return amounts


def parse_duration(text: str) -> Ok | Err:
    """Return the total number of seconds in a strict duration such as 1h30m15s."""
    amounts = _split_components(text)
    if amounts is None:
        return {"ok": False, "error": "INVALID_FORMAT"}
    has_hours = "h" in amounts
    has_minutes = "m" in amounts
    if has_hours and amounts.get("m", 0) > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    if (has_hours or has_minutes) and amounts.get("s", 0) > 59:
        return {"ok": False, "error": "OUT_OF_RANGE"}
    total = 0
    for unit, amount in amounts.items():
        total += amount * UNIT_SECONDS[unit]
    return {"ok": True, "value": total}
