import { lineTotal, type Catalog } from "./catalog.js";

export type BulkPromotion = { type: "bulk"; sku: string; buy: number; free: number };
export type CategoryPromotion = { type: "category"; category: string; percent: number };
export type CheapestFreePromotion = { type: "cheapest_free"; category: string; every: number };
export type Promotion = BulkPromotion | CategoryPromotion | CheapestFreePromotion;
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

/** The first cheapest_free promotion for each category. */
function firstCheapest(promotions: readonly Promotion[]): Map<string, CheapestFreePromotion> {
  const out = new Map<string, CheapestFreePromotion>();
  for (const p of promotions) if (p.type === "cheapest_free" && !out.has(p.category)) out.set(p.category, p);
  return out;
}

function bulkFreeUnits(qty: number, promo: BulkPromotion): number {
  const group = promo.buy + promo.free;
  return Math.floor(qty / group) * promo.free;
}

/** Total price of the floor(count / every) cheapest units. */
function cheapestFreeDiscount(unitPrices: number[], promo: CheapestFreePromotion): number {
  const free = Math.floor(unitPrices.length / promo.every);
  return [...unitPrices].sort((a, b) => a - b).slice(0, free).reduce((s, p) => s + p, 0);
}

/** Discounts for one order, in the order they are listed in the result. */
export function promotionDiscounts(qty: Map<string, number>, catalog: Catalog, promotions: readonly Promotion[]): Discount[] {
  const bulk = firstBulk(promotions);
  const cheapest = firstCheapest(promotions);
  const category = firstCategory(promotions);
  const out: Discount[] = [];
  const after = new Map<string, number>(); // category -> its total after bulk and cheapest_free discounts
  const units = new Map<string, number[]>(); // category -> prices of its units that are not free through bulk
  for (const sku of [...qty.keys()].sort(cmp)) {
    const q = qty.get(sku)!;
    const price = catalog[sku]!.price_cents;
    const promo = bulk.get(sku);
    const free = promo === undefined ? 0 : bulkFreeUnits(q, promo);
    const amount = free * price;
    if (amount > 0) out.push({ type: "bulk", target: sku, amount });
    const cat = catalog[sku]!.category;
    after.set(cat, (after.get(cat) ?? 0) + lineTotal(sku, q, catalog) - amount);
    const list = units.get(cat) ?? [];
    for (let i = 0; i < q - free; i++) list.push(price);
    units.set(cat, list);
  }
  for (const cat of [...after.keys()].sort(cmp)) {
    const promo = cheapest.get(cat);
    if (promo === undefined) continue;
    const amount = cheapestFreeDiscount(units.get(cat)!, promo);
    if (amount > 0) {
      out.push({ type: "cheapest_free", target: cat, amount });
      after.set(cat, after.get(cat)! - amount);
    }
  }
  for (const cat of [...after.keys()].sort(cmp)) {
    const promo = category.get(cat);
    if (promo === undefined) continue;
    const amount = halfUp(after.get(cat)! * promo.percent, 100);
    if (amount > 0) out.push({ type: "category", target: cat, amount });
  }
  return out;
}
