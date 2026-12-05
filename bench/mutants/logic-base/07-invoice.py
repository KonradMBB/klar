import math
from fractions import Fraction
from typing import Literal, TypedDict

from hypothesis import given, strategies as st

VAT_PERCENTS: tuple[int, ...] = (0, 5, 8, 23)


class Line(TypedDict):
    name: str
    unit_price_cents: int
    quantity: int
    vat_percent: int


class Totals(TypedDict):
    net_cents: int
    vat_cents: int
    gross_cents: int


class Ok(TypedDict):
    ok: Literal[True]
    value: Totals


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["EMPTY_INVOICE", "INVALID_QUANTITY", "INVALID_PRICE", "INVALID_VAT"]


def _line_net_cents(line: Line) -> int:
    return line["unit_price_cents"] * line["quantity"]


def _vat_cents(net_cents: int, vat_percent: int) -> int:
    # net * vat / 100 rounded half up, as (2a + b) // (2b) with a = net * vat and b = 100.
    return (2 * net_cents * vat_percent + 100) // 200


def _reference_vat_cents(net_cents: int, vat_percent: int) -> int:
    # Exact fraction arithmetic, then floor(x + 1/2): an independent route to half-up rounding.
    exact = Fraction(net_cents * vat_percent, 100)
    return math.floor(exact + Fraction(1, 2))


def _valid_line_strategy() -> st.SearchStrategy[Line]:
    return st.fixed_dictionaries(
        {
            "name": st.text(max_size=20),
            "unit_price_cents": st.integers(min_value=0, max_value=10_000_000),
            "quantity": st.integers(min_value=1, max_value=1_000),
            "vat_percent": st.sampled_from(VAT_PERCENTS),
        }
    )


def _valid_lines_strategy() -> st.SearchStrategy[list[Line]]:
    return st.lists(_valid_line_strategy(), min_size=1, max_size=20)


@given(_valid_lines_strategy())
def prop_gross_is_net_plus_vat(lines: list[Line]) -> None:
    """Gross equals net plus VAT for every valid invoice."""
    result = invoice_totals(lines)
    assert result["ok"] is True
    totals = result["value"]
    assert totals["gross_cents"] == totals["net_cents"] + totals["vat_cents"]


@given(_valid_lines_strategy())
def prop_net_is_sum_of_line_nets(lines: list[Line]) -> None:
    """Net equals the sum of unit price times quantity over all lines."""
    result = invoice_totals(lines)
    assert result["ok"] is True
    assert result["value"]["net_cents"] == sum(_line_net_cents(line) for line in lines)


@given(_valid_lines_strategy())
def prop_vat_matches_exact_rounding(lines: list[Line]) -> None:
    """Total VAT agrees with exact fraction arithmetic rounded half up, line by line."""
    result = invoice_totals(lines)
    assert result["ok"] is True
    expected = sum(
        _reference_vat_cents(_line_net_cents(line), line["vat_percent"]) for line in lines
    )
    assert result["value"]["vat_cents"] == expected


@given(_valid_lines_strategy())
def prop_vat_within_half_cent_per_line(lines: list[Line]) -> None:
    """Total VAT differs from the exact VAT by at most half a cent per line."""
    result = invoice_totals(lines)
    assert result["ok"] is True
    # Work in hundredths of a cent so the comparison stays in integers.
    exact_hundredths = sum(_line_net_cents(line) * line["vat_percent"] for line in lines)
    difference = result["value"]["vat_cents"] * 100 - exact_hundredths
    assert abs(difference) <= 50 * len(lines)


@given(_valid_lines_strategy(), _valid_lines_strategy())
def prop_concatenation_adds_totals(first: list[Line], second: list[Line]) -> None:
    """Totals of two invoices combined equal the sum of their separate totals."""
    combined = invoice_totals(first + second)
    part_a = invoice_totals(first)
    part_b = invoice_totals(second)
    assert combined["ok"] is True
    assert part_a["ok"] is True
    assert part_b["ok"] is True
    assert combined["value"]["net_cents"] == part_a["value"]["net_cents"] + part_b["value"]["net_cents"]
    assert combined["value"]["vat_cents"] == part_a["value"]["vat_cents"] + part_b["value"]["vat_cents"]


@given(_valid_lines_strategy())
def prop_order_does_not_change_totals(lines: list[Line]) -> None:
    """Totals do not depend on the order of the lines."""
    assert invoice_totals(lines) == invoice_totals(list(reversed(lines)))


@given(_valid_lines_strategy())
def prop_zero_vat_adds_no_tax(lines: list[Line]) -> None:
    """With only 0% lines, VAT is zero and gross equals net."""
    zero_lines: list[Line] = [{**line, "vat_percent": 0} for line in lines]
    result = invoice_totals(zero_lines)
    assert result["ok"] is True
    assert result["value"]["vat_cents"] == 0
    assert result["value"]["gross_cents"] == result["value"]["net_cents"]


@given(_valid_line_strategy(), st.integers(max_value=0))
def prop_quantity_below_one_is_rejected(line: Line, quantity: int) -> None:
    """A single line with quantity below 1 is always INVALID_QUANTITY."""
    bad: Line = {**line, "quantity": quantity}
    assert invoice_totals([bad]) == {"ok": False, "error": "INVALID_QUANTITY"}


@given(_valid_line_strategy(), st.integers(max_value=-1))
def prop_negative_price_is_rejected(line: Line, price: int) -> None:
    """A single line with a negative unit price is always INVALID_PRICE."""
    bad: Line = {**line, "unit_price_cents": price}
    assert invoice_totals([bad]) == {"ok": False, "error": "INVALID_PRICE"}


@given(_valid_line_strategy(), st.integers().filter(lambda rate: rate not in VAT_PERCENTS))
def prop_unknown_vat_rate_is_rejected(line: Line, rate: int) -> None:
    """A single line with a VAT rate outside 0, 5, 8, 23 is always INVALID_VAT."""
    bad: Line = {**line, "vat_percent": rate}
    assert invoice_totals([bad]) == {"ok": False, "error": "INVALID_VAT"}


@given(_valid_line_strategy())
def prop_checks_run_in_task_order(line: Line) -> None:
    """A line failing every check reports INVALID_QUANTITY, the first check in the task."""
    bad: Line = {**line, "quantity": 0, "unit_price_cents": -1, "vat_percent": 7}
    assert invoice_totals([bad]) == {"ok": False, "error": "INVALID_QUANTITY"}


def invoice_totals(lines: list[Line]) -> Ok | Err:
    """Return net, VAT and gross cents for the invoice, or the first validation error."""
    if not lines:
        return {"ok": False, "error": "EMPTY_INVOICE"}
    net_cents = 0
    vat_cents = 0
    for line in lines:
        if line["quantity"] < 1:
            return {"ok": False, "error": "INVALID_QUANTITY"}
        if line["unit_price_cents"] < 0:
            return {"ok": False, "error": "INVALID_PRICE"}
        if line["vat_percent"] not in VAT_PERCENTS:
            return {"ok": False, "error": "INVALID_VAT"}
        line_net = _line_net_cents(line)
        net_cents += line_net
        vat_cents += _vat_cents(line_net, line["vat_percent"])
    totals: Totals = {
        "net_cents": net_cents,
        "vat_cents": vat_cents,
        "gross_cents": net_cents + vat_cents,
    }
    return {"ok": True, "value": totals}
