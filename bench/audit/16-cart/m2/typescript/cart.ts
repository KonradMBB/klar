import { mergeItems, type Product } from "./pricing.js";
import { halfUp, promotionDiscounts, type Promotion } from "./promotions.js";

type Coupon = { type: "percent" | "amount"; value: number; min_subtotal: number };

export function checkout(
  items: readonly { sku: string; qty: number }[],
  catalog: Record<string, Product>,
  promotions: readonly Promotion[],
  coupons: Record<string, Coupon>,
  coupon_code: string | null,
) {
  const qty = mergeItems(items, catalog);
  if (typeof qty === "string") return { ok: false, error: qty };
  let sub = 0;
  for (const [sku, q] of qty) sub += catalog[sku]!.price_cents * q;
  const coupon = coupon_code === null ? null : Object.hasOwn(coupons, coupon_code) ? coupons[coupon_code]! : undefined;
  if (coupon === undefined) return { ok: false, error: "UNKNOWN_COUPON" };
  if (coupon !== null && sub < coupon.min_subtotal) return { ok: false, error: "COUPON_MIN_NOT_MET" };
  const discounts = promotionDiscounts(qty, catalog, promotions);
  let left = sub - discounts.reduce((s, d) => s + d.amount, 0);
  if (coupon !== null) {
    const amount = coupon.type === "percent" ? Math.floor((left * coupon.value) / 100) : Math.min(coupon.value, left);
    if (amount > 0) discounts.push({ type: "coupon", target: coupon_code!, amount });
    left -= amount;
  }
  return { ok: true, value: { subtotal: sub, discounts, total: left } };
}
