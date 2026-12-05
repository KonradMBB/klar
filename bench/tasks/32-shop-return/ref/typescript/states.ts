export type State = "created" | "paid" | "shipped" | "delivered" | "cancelled" | "refunded";

const ALLOWED: Record<State, string[]> = {
  created: ["cancel", "pay"],
  paid: ["cancel", "ship"],
  shipped: ["deliver"],
  delivered: ["refund", "return"],
  cancelled: ["refund"],
  refunded: [],
};

export const NEXT: Record<string, State> = { ship: "shipped", deliver: "delivered", cancel: "cancelled" };

export function allowed(state: State, eventType: string): boolean {
  return ALLOWED[state].includes(eventType);
}
