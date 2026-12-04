import type { Product } from "./pricing.js";

export type Promotion =
  | { type: "bulk"; sku: string; buy: number; free: number }
  | { type: "category"; category: string; percent: number };
export type Discount = { type: string; target: string; amount: number };

export const halfUp = (num: number, den: number): number => Math.floor((2 * num + den) / (2 * den));
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function promotionDiscounts(qty: Map<string, number>, catalog: Record<string, Product>, promos: readonly Promotion[]): Discount[] {
  const out: Discount[] = [];
  const after = new Map<string, number>();
  for (const sku of [...qty.keys()].sort(cmp)) {
    const p = catalog[sku]!;
    const q = qty.get(sku)!;
    const bulk = promos.find((x) => x.type === "bulk" && x.sku === sku);
    let amount = 0;
    if (bulk !== undefined && bulk.type === "bulk") amount = Math.floor(q / (bulk.buy + bulk.free)) * bulk.free * p.price_cents;
    if (amount > 0) out.push({ type: "bulk", target: sku, amount });
    after.set(p.category, (after.get(p.category) ?? 0) + q * p.price_cents - amount);
  }
  for (const cat of [...after.keys()].sort(cmp)) {
    const promo = promos.find((x) => x.type === "category" && x.category === cat);
    if (promo === undefined || promo.type !== "category") continue;
    const amount = halfUp(after.get(cat)! * promo.percent, 100);
    if (amount > 0) out.push({ type: "category", target: cat, amount });
  }
  return out;
}
