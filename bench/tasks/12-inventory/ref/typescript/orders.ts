import { take } from "./stock.js";

type Line = { sku: string; ordered: number; allocated: number };
type Order = { id: string; cancelled: boolean; lines: Line[] };
type Event =
  | { type: "order"; id: string; lines: { sku: string; qty: number }[] }
  | { type: "restock"; sku: string; qty: number }
  | { type: "cancel"; id: string };

function fill(stock: Map<string, number>, orders: Order[]): void {
  for (const o of orders) {
    if (o.cancelled) continue;
    for (const l of o.lines) l.allocated += take(stock, l.sku, l.ordered - l.allocated);
  }
}

function status(o: Order): string {
  if (o.cancelled) return "cancelled";
  if (o.lines.every((l) => l.allocated === l.ordered)) return "complete";
  if (o.lines.every((l) => l.allocated === 0)) return "waiting";
  return "partial";
}

export function processEvents(initial: Record<string, number>, events: readonly Event[]) {
  const stock = new Map(Object.entries(initial));
  const orders: Order[] = [];
  const byId = new Map<string, Order>();
  const errors: { index: number; error: string }[] = [];
  events.forEach((e, index) => {
    let error: string | null = null;
    if (e.type === "order") {
      if (byId.has(e.id)) error = "DUPLICATE_ORDER";
      else if (e.lines.length === 0) error = "EMPTY_ORDER";
      else if (e.lines.some((l) => l.qty < 1)) error = "INVALID_QTY";
      else if (e.lines.some((l) => !stock.has(l.sku))) error = "UNKNOWN_SKU";
      else {
        const o: Order = { id: e.id, cancelled: false, lines: e.lines.map((l) => ({ sku: l.sku, ordered: l.qty, allocated: 0 })) };
        for (const l of o.lines) l.allocated = take(stock, l.sku, l.ordered);
        orders.push(o);
        byId.set(o.id, o);
      }
    } else if (e.type === "restock") {
      if (!stock.has(e.sku)) error = "UNKNOWN_SKU";
      else if (e.qty < 1) error = "INVALID_QTY";
      else {
        stock.set(e.sku, (stock.get(e.sku) ?? 0) + e.qty);
        fill(stock, orders);
      }
    } else {
      const o = byId.get(e.id);
      if (o === undefined) error = "UNKNOWN_ORDER";
      else if (o.cancelled) error = "ALREADY_CANCELLED";
      else {
        for (const l of o.lines) {
          stock.set(l.sku, (stock.get(l.sku) ?? 0) + l.allocated);
          l.allocated = 0;
        }
        o.cancelled = true;
        fill(stock, orders);
      }
    }
    if (error !== null) errors.push({ index, error });
  });
  const skus = [...stock.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    stock: skus.map((sku) => ({ sku, qty: stock.get(sku) ?? 0 })),
    orders: orders.map((o) => ({ id: o.id, status: status(o), lines: o.lines })),
    errors,
  };
}
