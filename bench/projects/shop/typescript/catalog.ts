export type Product = { price_cents: number; category: string };
export type Catalog = Record<string, Product>;
export type Item = { sku: string; qty: number };

/** Check the items in order and add up quantities per SKU. Returns the quantities or an error code. */
export function mergeItems(items: readonly Item[], catalog: Catalog): Map<string, number> | string {
  if (items.length === 0) return "EMPTY_ORDER";
  const qty = new Map<string, number>();
  for (const item of items) {
    if (!Object.hasOwn(catalog, item.sku)) return "UNKNOWN_SKU";
    if (item.qty < 1) return "INVALID_QTY";
    qty.set(item.sku, (qty.get(item.sku) ?? 0) + item.qty);
  }
  return qty;
}

export function lineTotal(sku: string, qty: number, catalog: Catalog): number {
  return catalog[sku]!.price_cents * qty;
}
