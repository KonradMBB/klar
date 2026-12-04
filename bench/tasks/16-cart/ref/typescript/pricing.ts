export type Product = { price_cents: number; category: string };

export function mergeItems(items: readonly { sku: string; qty: number }[], catalog: Record<string, Product>): Map<string, number> | string {
  const qty = new Map<string, number>();
  for (const it of items) {
    if (!Object.hasOwn(catalog, it.sku)) return "UNKNOWN_SKU";
    if (it.qty < 1) return "INVALID_QTY";
    qty.set(it.sku, (qty.get(it.sku) ?? 0) + it.qty);
  }
  return qty;
}
