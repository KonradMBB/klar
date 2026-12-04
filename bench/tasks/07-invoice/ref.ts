type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Line = { name: string; unit_price_cents: number; quantity: number; vat_percent: number };
type Totals = { net_cents: number; vat_cents: number; gross_cents: number };
type InvoiceError = "EMPTY_INVOICE" | "INVALID_QUANTITY" | "INVALID_PRICE" | "INVALID_VAT";

export function invoiceTotals(lines: readonly Line[]): Result<Totals, InvoiceError> {
  if (lines.length === 0) return { ok: false, error: "EMPTY_INVOICE" };
  let net = 0;
  let vat = 0;
  for (const l of lines) {
    if (l.quantity < 1) return { ok: false, error: "INVALID_QUANTITY" };
    if (l.unit_price_cents < 0) return { ok: false, error: "INVALID_PRICE" };
    if (![0, 5, 8, 23].includes(l.vat_percent)) return { ok: false, error: "INVALID_VAT" };
    const lineNet = l.unit_price_cents * l.quantity;
    net += lineNet;
    vat += Math.floor((lineNet * l.vat_percent * 2 + 100) / 200);
  }
  return { ok: true, value: { net_cents: net, vat_cents: vat, gross_cents: net + vat } };
}
