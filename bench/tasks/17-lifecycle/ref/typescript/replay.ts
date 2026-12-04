import { allowedEvents } from "./states.js";

type Event = { type: string; id: string; total_cents?: number; amount_cents?: number };
type Order = { id: string; state: string; paid_cents: number; refunded_cents: number; total: number };
const NEXT: Record<string, string> = { ship: "shipped", deliver: "delivered", cancel: "cancelled" };

export function replay(events: readonly Event[]) {
  const orders = new Map<string, Order>();
  const errors: { index: number; error: string }[] = [];
  events.forEach((e, index) => {
    const o = orders.get(e.id);
    const amount = e.total_cents ?? e.amount_cents ?? 0;
    let error: string | null = null;
    if (e.type === "create" && o !== undefined) error = "DUPLICATE_ORDER";
    else if (e.type !== "create" && o === undefined) error = "UNKNOWN_ORDER";
    else if (["create", "pay", "refund"].includes(e.type) && amount <= 0) error = "INVALID_AMOUNT";
    else if (o !== undefined && !allowedEvents(o.state).includes(e.type)) error = "INVALID_TRANSITION";
    else if (o !== undefined && e.type === "pay" && o.paid_cents + amount > o.total) error = "OVERPAYMENT";
    else if (o !== undefined && e.type === "refund" && o.refunded_cents + amount > o.paid_cents) error = "REFUND_TOO_LARGE";
    if (error !== null) {
      errors.push({ index, error });
      return;
    }
    if (o === undefined) {
      orders.set(e.id, { id: e.id, state: "created", paid_cents: 0, refunded_cents: 0, total: amount });
    } else if (e.type === "pay") {
      o.paid_cents += amount;
      if (o.paid_cents === o.total) o.state = "paid";
    } else if (e.type === "refund") {
      o.refunded_cents += amount;
      if (o.refunded_cents === o.paid_cents) o.state = "refunded";
    } else o.state = NEXT[e.type]!;
  });
  const ids = [...orders.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    orders: ids.map((id) => {
      const o = orders.get(id)!;
      return { id, state: o.state, paid_cents: o.paid_cents, refunded_cents: o.refunded_cents };
    }),
    errors,
  };
}
