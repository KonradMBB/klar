import { mergeItems, type Catalog, type Item } from "./catalog.js";
import { validDate } from "./dates.js";
import { Ledger, SHOP } from "./ledger.js";
import { amountError, apply, newOrder, type Order } from "./orders.js";
import { priceOrder } from "./pricing.js";
import type { Promotion } from "./promotions.js";
import { allowed } from "./states.js";

export type Config = {
  catalog: Catalog;
  promotions: Promotion[];
  accounts: Record<string, number>;
  credit_limits?: Record<string, number>;
};
export type ShopEvent = {
  type: string;
  date: string;
  id: string;
  customer?: string;
  items?: Item[];
  amount_cents?: number;
};

const MONEY_EVENTS = ["pay", "refund"];

function checkOrder(e: ShopEvent, orders: Map<string, Order>, ledger: Ledger, catalog: Catalog): string | Map<string, number> {
  if (orders.has(e.id)) return "DUPLICATE_ORDER";
  if (e.customer === SHOP || !ledger.has(e.customer!)) return "UNKNOWN_CUSTOMER";
  if (ledger.inDebt(e.customer!)) return "CREDIT_HOLD";
  return mergeItems(e.items!, catalog);
}

function checkOther(e: ShopEvent, order: Order | undefined, ledger: Ledger): string | null {
  if (order === undefined) return "UNKNOWN_ORDER";
  const amount = e.amount_cents ?? 0;
  if (MONEY_EVENTS.includes(e.type) && amount <= 0) return "INVALID_AMOUNT";
  if (!allowed(order.state, e.type)) return "INVALID_TRANSITION";
  if (MONEY_EVENTS.includes(e.type)) {
    const err = amountError(order, e.type, amount);
    if (err !== null) return err;
    const payer = e.type === "pay" ? order.customer : SHOP;
    if (!ledger.canPay(payer, amount)) return "INSUFFICIENT_FUNDS";
  }
  return null;
}

export function runShop(config: Config, events: readonly ShopEvent[]) {
  const ledger = new Ledger(config.accounts, config.credit_limits);
  const orders = new Map<string, Order>();
  const errors: { index: number; error: string }[] = [];
  let lastDate: string | null = null;
  events.forEach((e, index) => {
    let err: string | null = null;
    let qty: Map<string, number> | null = null;
    if (!validDate(e.date)) err = "BAD_DATE";
    else if (lastDate !== null && e.date < lastDate) err = "OUT_OF_ORDER";
    else if (e.type === "order") {
      const checked = checkOrder(e, orders, ledger, config.catalog);
      if (typeof checked === "string") err = checked;
      else qty = checked;
    } else err = checkOther(e, orders.get(e.id), ledger);
    if (err !== null) {
      errors.push({ index, error: err });
      return;
    }
    lastDate = e.date;
    if (qty !== null) {
      orders.set(e.id, newOrder(e.id, e.customer!, priceOrder(qty, config.catalog, config.promotions)));
      return;
    }
    const order = orders.get(e.id)!;
    const amount = e.amount_cents ?? 0;
    if (e.type === "pay") ledger.transfer(order.customer, SHOP, amount);
    else if (e.type === "refund") ledger.transfer(SHOP, order.customer, amount);
    apply(order, e.type, amount);
  });
  const ids = [...orders.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { orders: ids.map((id) => orders.get(id)!), balances: ledger.report(), errors };
}
