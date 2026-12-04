const ALLOWED_VAT_PERCENTS: readonly number[] = Object.freeze([0, 5, 8, 23]);

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Line = {
  name: string;
  unit_price_cents: number;
  quantity: number;
  vat_percent: number;
};

type Totals = { net_cents: number; vat_cents: number; gross_cents: number };

type InvoiceError = "EMPTY_INVOICE" | "INVALID_QUANTITY" | "INVALID_PRICE" | "INVALID_VAT";

function validateLine(line: Line): InvoiceError | null {
  if (line.quantity < 1) {
    return "INVALID_QUANTITY";
  }
  if (line.unit_price_cents < 0) {
    return "INVALID_PRICE";
  }
  if (!ALLOWED_VAT_PERCENTS.includes(line.vat_percent)) {
    return "INVALID_VAT";
  }
  return null;
}

// Half-up rounding of netCents * vatPercent / 100 using integers only;
// netCents is non-negative after validation, so floor((2a + b) / 2b) is exact half-up.
function lineVatCents(netCents: number, vatPercent: number): number {
  return Math.floor((netCents * vatPercent * 2 + 100) / 200);
}

/** Returns the net, VAT and gross totals of the invoice, or the first validation error. */
export function invoiceTotals(lines: readonly Line[]): Result<Totals, InvoiceError> {
  if (lines.length === 0) {
    return { ok: false, error: "EMPTY_INVOICE" };
  }
  let netCents = 0;
  let vatCents = 0;
  for (const line of lines) {
    const error = validateLine(line);
    if (error !== null) {
      return { ok: false, error };
    }
    const lineNet = line.unit_price_cents * line.quantity;
    netCents += lineNet;
    vatCents += lineVatCents(lineNet, line.vat_percent);
  }
  return {
    ok: true,
    value: { net_cents: netCents, vat_cents: vatCents, gross_cents: netCents + vatCents },
  };
}
