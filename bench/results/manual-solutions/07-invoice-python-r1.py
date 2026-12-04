from typing import Literal, TypedDict

ALLOWED_VAT_PERCENTS = (0, 5, 8, 23)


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


ErrorCode = Literal["EMPTY_INVOICE", "INVALID_QUANTITY", "INVALID_PRICE", "INVALID_VAT"]


class Err(TypedDict):
    ok: Literal[False]
    error: ErrorCode


def _line_error(line: Line) -> ErrorCode | None:
    # Checks run in the order the task lists them.
    if line["quantity"] < 1:
        return "INVALID_QUANTITY"
    if line["unit_price_cents"] < 0:
        return "INVALID_PRICE"
    if line["vat_percent"] not in ALLOWED_VAT_PERCENTS:
        return "INVALID_VAT"
    return None


def _round_half_up_vat(net_cents: int, vat_percent: int) -> int:
    # round_half_up(a / b) for non-negative a: (2a + b) // (2b), with a = net * vat, b = 100.
    return (net_cents * vat_percent * 2 + 100) // 200


def invoice_totals(lines: list[Line]) -> Ok | Err:
    """Return the net, VAT and gross totals of the invoice, or the first validation error."""
    if len(lines) == 0:
        return {"ok": False, "error": "EMPTY_INVOICE"}
    for line in lines:
        error = _line_error(line)
        if error is not None:
            return {"ok": False, "error": error}
    net_total = 0
    vat_total = 0
    for line in lines:
        line_net = line["unit_price_cents"] * line["quantity"]
        net_total += line_net
        vat_total += _round_half_up_vat(line_net, line["vat_percent"])
    totals: Totals = {
        "net_cents": net_total,
        "vat_cents": vat_total,
        "gross_cents": net_total + vat_total,
    }
    return {"ok": True, "value": totals}
