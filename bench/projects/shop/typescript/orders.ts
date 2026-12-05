import type { Priced } from "./pricing.js";
import type { Discount } from "./promotions.js";
import { NEXT, type State } from "./states.js";

export type Order = {
  id: string;
  customer: string;
  state: State;
  subtotal_cents: number;
  discounts: Discount[];
  total_cents: number;
  paid_cents: number;
  refunded_cents: number;
};

export function newOrder(id: string, customer: string, priced: Priced): Order {
  return {
    id,
    customer,
    state: priced.total === 0 ? "paid" : "created",
    subtotal_cents: priced.subtotal,
    discounts: priced.discounts,
    total_cents: priced.total,
    paid_cents: 0,
    refunded_cents: 0,
  };
}

/** OVERPAYMENT / REFUND_TOO_LARGE, or null. */
export function amountError(order: Order, eventType: string, amount: number): string | null {
  if (eventType === "pay" && order.paid_cents + amount > order.total_cents) return "OVERPAYMENT";
  if (eventType === "refund" && order.refunded_cents + amount > order.paid_cents) return "REFUND_TOO_LARGE";
  return null;
}

/** Change the order for an accepted event (money is moved by the caller). */
export function apply(order: Order, eventType: string, amount: number): void {
  if (eventType === "pay") {
    order.paid_cents += amount;
    if (order.paid_cents === order.total_cents) order.state = "paid";
  } else if (eventType === "refund") {
    order.refunded_cents += amount;
    if (order.refunded_cents === order.paid_cents) order.state = "refunded";
  } else order.state = NEXT[eventType]!;
}
