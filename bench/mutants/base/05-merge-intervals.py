from typing import Literal, TypedDict


class Ok(TypedDict):
    ok: Literal[True]
    value: list[list[int]]


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_INTERVAL"]


def _is_valid_pair(pair: list[int]) -> bool:
    # A pair must have exactly two real integers (bool is excluded) with start <= end.
    if not isinstance(pair, list) or len(pair) != 2:
        return False
    start, end = pair[0], pair[1]
    if type(start) is not int or type(end) is not int:
        return False
    return start <= end


def _start_key(pair: list[int]) -> tuple[int, int]:
    return (pair[0], pair[1])


def merge_intervals(intervals: list[list[int]]) -> Ok | Err:
    """Return the merged closed intervals sorted by start ascending."""
    for pair in intervals:
        if not _is_valid_pair(pair):
            return {"ok": False, "error": "INVALID_INTERVAL"}

    merged: list[list[int]] = []
    for start, end in sorted(intervals, key=_start_key):
        # Closed ranges touch when the next start equals the current end, so use <=.
        if merged and start <= merged[-1][1]:
            if end > merged[-1][1]:
                merged[-1][1] = end
        else:
            merged.append([start, end])
    return {"ok": True, "value": merged}
