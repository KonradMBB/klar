import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Line = {
  name: string;
  unit_price_cents: number;
  quantity: number;
  vat_percent: number;
};

type Totals = { net_cents: number; vat_cents: number; gross_cents: number };

type InvoiceError = "EMPTY_INVOICE" | "INVALID_QUANTITY" | "INVALID_PRICE" | "INVALID_VAT";

const VALID_VAT_PERCENTS: readonly number[] = [0, 5, 8, 23];

function isValidVat(vatPercent: number): boolean {
  return VALID_VAT_PERCENTS.includes(vatPercent);
}

// Halves round up: 12.5 becomes 13, 12.49 becomes 12. Inputs are non-negative integers.
function lineVatCents(netCents: number, vatPercent: number): number {
  return Math.floor((netCents * vatPercent * 2 + 100) / 200);
}

function checkLine(line: Line): InvoiceError | null {
  if (line.quantity < 1) {
    return "INVALID_QUANTITY";
  }
  if (line.unit_price_cents < 0) {
    return "INVALID_PRICE";
  }
  if (!isValidVat(line.vat_percent)) {
    return "INVALID_VAT";
  }
  return null;
}

/** Returns the net, VAT and gross totals of an invoice, or the first validation error. */
export function invoiceTotals(lines: readonly Line[]): Result<Totals, InvoiceError> {
  if (lines.length === 0) {
    return { ok: false, error: "EMPTY_INVOICE" };
  }
  let netCents = 0;
  let vatCents = 0;
  for (const line of lines) {
    const error = checkLine(line);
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

const lineArbitrary = fc.record({
  name: fc.string(),
  unit_price_cents: fc.integer({ min: 0, max: 1_000_000 }),
  quantity: fc.integer({ min: 1, max: 1_000 }),
  vat_percent: fc.constantFrom(0, 5, 8, 23),
});

export function prop_grossIsNetPlusVat(): void {
  fc.assert(
    fc.property(fc.array(lineArbitrary, { minLength: 1, maxLength: 20 }), (lines) => {
      const result = invoiceTotals(lines);
      if (!result.ok) {
        return false;
      }
      const { net_cents, vat_cents, gross_cents } = result.value;
      return gross_cents === net_cents + vat_cents;
    }),
  );
}

export function prop_vatMatchesExactHalfUpRounding(): void {
  fc.assert(
    fc.property(lineArbitrary, (line) => {
      const result = invoiceTotals([line]);
      if (!result.ok) {
        return false;
      }
      const net = line.unit_price_cents * line.quantity;
      const expected = Math.floor((net * line.vat_percent * 2 + 100) / 200);
      return result.value.vat_cents === expected;
    }),
  );
}

export function prop_emptyInvoiceAlwaysRejected(): void {
  fc.assert(
    fc.property(fc.constant(0), () => {
      const result = invoiceTotals([]);
      return !result.ok && result.error === "EMPTY_INVOICE";
    }),
  );
}

export function prop_invalidVatRejected(): void {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100 }).filter((p) => !VALID_VAT_PERCENTS.includes(p)),
      (vat) => {
        const result = invoiceTotals([
          { name: "x", unit_price_cents: 100, quantity: 1, vat_percent: vat },
        ]);
        return !result.ok && result.error === "INVALID_VAT";
      },
    ),
  );
}
