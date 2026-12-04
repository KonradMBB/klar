const ALLOWED: Record<string, string[]> = {
  created: ["cancel", "pay"],
  paid: ["cancel", "ship"],
  shipped: ["deliver"],
  delivered: ["refund"],
  cancelled: ["refund"],
  refunded: [],
};

export function allowedEvents(state: string): string[] {
  return [...(ALLOWED[state] ?? [])];
}
