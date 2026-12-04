export function take(stock: Map<string, number>, sku: string, wanted: number): number {
  const have = stock.get(sku) ?? 0;
  const given = Math.min(wanted, have);
  stock.set(sku, have - given);
  return given;
}
