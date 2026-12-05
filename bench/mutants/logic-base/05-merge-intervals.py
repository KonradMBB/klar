from typing import Literal, TypedDict

from hypothesis import given, strategies as st

POINTS = range(-25, 26)


class Ok(TypedDict):
    ok: Literal[True]
    value: list[list[int]]


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_INTERVAL"]


def _ordered(pair: tuple[int, int]) -> list[int]:
    return [min(pair), max(pair)]


def _valid_intervals() -> st.SearchStrategy[list[list[int]]]:
    # Only pairs with start <= end are valid inputs for this task.
    pair = st.tuples(
        st.integers(min_value=-20, max_value=20),
        st.integers(min_value=-20, max_value=20),
    )
    return st.lists(pair.map(_ordered), max_size=10)


def _reversed_pair() -> st.SearchStrategy[list[int]]:
    pair = st.tuples(
        st.integers(min_value=-20, max_value=20),
        st.integers(min_value=-20, max_value=20),
    )
    return pair.filter(lambda p: p[0] > p[1]).map(list)


def _has_reversed_pair(intervals: list[list[int]]) -> bool:
    return any(start > end for start, end in intervals)


def _covered_points(intervals: list[list[int]]) -> set[int]:
    # Intervals are closed integer ranges, so covered points are the integers they contain.
    return {point for point in POINTS if any(start <= point <= end for start, end in intervals)}


def _merge_sorted(intervals: list[list[int]]) -> list[list[int]]:
    # Copies are sorted by start, so an interval can only touch the last merged one.
    ordered: list[list[int]] = sorted([start, end] for start, end in intervals)
    merged: list[list[int]] = []
    for start, end in ordered:
        # <= (not <) because touching intervals such as [1, 3] and [3, 5] share a point.
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


@given(_valid_intervals())
def prop_result_sorted_and_disjoint(intervals: list[list[int]]) -> None:
    result = merge_intervals(intervals)
    assert result["ok"] is True
    value = result["value"]
    for pair in value:
        assert pair[0] <= pair[1]
    # A strict gap between neighbours means no two output intervals touch or overlap.
    for left, right in zip(value, value[1:]):
        assert left[1] < right[0]


@given(_valid_intervals())
def prop_covers_same_points(intervals: list[list[int]]) -> None:
    result = merge_intervals(intervals)
    assert result["ok"] is True
    assert _covered_points(result["value"]) == _covered_points(intervals)


@given(_valid_intervals())
def prop_idempotent(intervals: list[list[int]]) -> None:
    result = merge_intervals(intervals)
    assert result["ok"] is True
    assert merge_intervals(result["value"]) == result


@given(_valid_intervals())
def prop_order_independent(intervals: list[list[int]]) -> None:
    assert merge_intervals(list(reversed(intervals))) == merge_intervals(intervals)


@given(_valid_intervals())
def prop_input_not_modified(intervals: list[list[int]]) -> None:
    before = [list(pair) for pair in intervals]
    merge_intervals(intervals)
    assert intervals == before


@given(_valid_intervals(), _reversed_pair())
def prop_reversed_pair_is_rejected(intervals: list[list[int]], pair: list[int]) -> None:
    result = merge_intervals(intervals + [pair])
    assert result == {"ok": False, "error": "INVALID_INTERVAL"}


def merge_intervals(intervals: list[list[int]]) -> Ok | Err:
    """Return the merged closed intervals sorted by start, or INVALID_INTERVAL."""
    if _has_reversed_pair(intervals):
        return {"ok": False, "error": "INVALID_INTERVAL"}
    return {"ok": True, "value": _merge_sorted(intervals)}
