import { lineTotal, type Catalog } from "./catalog.js";

export type BulkPromotion = { type: "bulk"; sku: string; buy: number; free: number };
export type CategoryPromotion = { type: "category"; category: string; percent: number };
export type Promotion = BulkPromotion | CategoryPromotion;
export type Discount = { type: string; target: string; amount: number };

/** num / den rounded to an integer, halves up (both non-negative). */
export const halfUp = (num: number, den: number): number => Math.floor((2 * num + den) / (2 * den));
export const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The first bulk promotion for each SKU. */
function firstBulk(promotions: readonly Promotion[]): Map<string, BulkPromotion> {
  const out = new Map<string, BulkPromotion>();
  for (const p of promotions) if (p.type === "bulk" && !out.has(p.sku)) out.set(p.sku, p);
  return out;
}

/** The first category promotion for each category. */
function firstCategory(promotions: readonly Promotion[]): Map<string, CategoryPromotion> {
  const out = new Map<string, CategoryPromotion>();
  for (const p of promotions) if (p.type === "category" && !out.has(p.category)) out.set(p.category, p);
  return out;
}

function bulkDiscount(qty: number, price: number, promo: BulkPromotion): number {
  const group = promo.buy + promo.free;
  return Math.floor(qty / group) * promo.free * price;
}

/** Discounts for one order, in the order they are listed in the result. */
export function promotionDiscounts(qty: Map<string, number>, catalog: Catalog, promotions: readonly Promotion[]): Discount[] {
  const bulk = firstBulk(promotions);
  const category = firstCategory(promotions);
  const out: Discount[] = [];
  const after = new Map<string, number>(); // category -> its total after bulk discounts
  for (const sku of [...qty.keys()].sort(cmp)) {
    const q = qty.get(sku)!;
    let amount = 0;
    const promo = bulk.get(sku);
    if (promo !== undefined) {
      amount = bulkDiscount(q, catalog[sku]!.price_cents, promo);
      if (amount > 0) out.push({ type: "bulk", target: sku, amount });
    }
    const cat = catalog[sku]!.category;
    after.set(cat, (after.get(cat) ?? 0) + lineTotal(sku, q, catalog) - amount);
  }
  for (const cat of [...after.keys()].sort(cmp)) {
    const promo = category.get(cat);
    if (promo === undefined) continue;
    const amount = halfUp(after.get(cat)! * promo.percent, 100);
    if (amount > 0) out.push({ type: "category", target: cat, amount });
  }
  return out;
}
