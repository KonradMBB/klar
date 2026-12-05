import { lineTotal, type Catalog } from "./catalog.js";
import { promotionDiscounts, type Discount, type Promotion } from "./promotions.js";

export type Priced = { subtotal: number; discounts: Discount[]; total: number };

/** Subtotal, discounts and total for merged quantities. */
export function priceOrder(qty: Map<string, number>, catalog: Catalog, promotions: readonly Promotion[]): Priced {
  let subtotal = 0;
  for (const [sku, q] of qty) subtotal += lineTotal(sku, q, catalog);
  const discounts = promotionDiscounts(qty, catalog, promotions);
  const total = subtotal - discounts.reduce((s, d) => s + d.amount, 0);
  return { subtotal, discounts, total };
}
