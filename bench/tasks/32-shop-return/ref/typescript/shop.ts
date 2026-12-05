import { mergeItems, type Catalog, type Item } from "./catalog.js";
import { validDate } from "./dates.js";
import { Ledger, SHOP } from "./ledger.js";
import { amountError, apply, newOrder, type Order } from "./orders.js";
import { priceOrder } from "./pricing.js";
import type { Promotion } from "./promotions.js";
import { allowed } from "./states.js";

export type Config = { catalog: Catalog; promotions: Promotion[]; accounts: Record<string, number> };
export type ShopEvent = {
  type: string;
  date: string;
  id: string;
  customer?: string;
  items?: Item[];
  amount_cents?: number;
  sku?: string;
  qty?: number;
};

const MONEY_EVENTS = ["pay", "refund"];

function checkOrder(e: ShopEvent, orders: Map<string, Order>, ledger: Ledger, catalog: Catalog): string | Map<string, number> {
  if (orders.has(e.id)) return "DUPLICATE_ORDER";
  if (e.customer === SHOP || !ledger.has(e.customer!)) return "UNKNOWN_CUSTOMER";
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

/** Remaining quantities after returning count units of sku. */
function afterReturn(qty: Map<string, number>, sku: string, count: number): Map<string, number> {
  const left = new Map(qty);
  const n = left.get(sku)! - count;
  if (n === 0) left.delete(sku);
  else left.set(sku, n);
  return left;
}

type Returned = { left: Map<string, number>; refund: number };

function checkReturn(e: ShopEvent, order: Order | undefined, qty: Map<string, number>, ledger: Ledger, config: Config): string | Returned {
  if (order === undefined) return "UNKNOWN_ORDER";
  if (!allowed(order.state, "return")) return "INVALID_TRANSITION";
  const have = qty.get(e.sku!) ?? 0;
  if (have === 0) return "NOT_IN_ORDER";
  if (e.qty! < 1 || e.qty! > have) return "INVALID_QTY";
  const left = afterReturn(qty, e.sku!, e.qty!);
  const before = priceOrder(qty, config.catalog, config.promotions).total;
  const after = priceOrder(left, config.catalog, config.promotions).total;
  const refund = Math.min(before - after, order.paid_cents - order.refunded_cents);
  if (refund > 0 && !ledger.canPay(SHOP, refund)) return "INSUFFICIENT_FUNDS";
  return { left, refund };
}

export function runShop(config: Config, events: readonly ShopEvent[]) {
  const ledger = new Ledger(config.accounts);
  const orders = new Map<string, Order>();
  const items = new Map<string, Map<string, number>>(); // order id -> remaining quantities by SKU
  const errors: { index: number; error: string }[] = [];
  let lastDate: string | null = null;
  events.forEach((e, index) => {
    let err: string | null = null;
    let qty: Map<string, number> | null = null;
    let returned: Returned | null = null;
    if (!validDate(e.date)) err = "BAD_DATE";
    else if (lastDate !== null && e.date < lastDate) err = "OUT_OF_ORDER";
    else if (e.type === "order") {
      const checked = checkOrder(e, orders, ledger, config.catalog);
      if (typeof checked === "string") err = checked;
      else qty = checked;
    } else if (e.type === "return") {
      const checked = checkReturn(e, orders.get(e.id), items.get(e.id) ?? new Map(), ledger, config);
      if (typeof checked === "string") err = checked;
      else returned = checked;
    } else err = checkOther(e, orders.get(e.id), ledger);
    if (err !== null) {
      errors.push({ index, error: err });
      return;
    }
    lastDate = e.date;
    if (qty !== null) {
      orders.set(e.id, newOrder(e.id, e.customer!, priceOrder(qty, config.catalog, config.promotions)));
      items.set(e.id, qty);
      return;
    }
    const order = orders.get(e.id)!;
    if (returned !== null) {
      items.set(e.id, returned.left);
      if (returned.refund > 0) {
        ledger.transfer(SHOP, order.customer, returned.refund);
        apply(order, "refund", returned.refund);
      }
      return;
    }
    const amount = e.amount_cents ?? 0;
    if (e.type === "pay") ledger.transfer(order.customer, SHOP, amount);
    else if (e.type === "refund") ledger.transfer(SHOP, order.customer, amount);
    apply(order, e.type, amount);
  });
  const ids = [...orders.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { orders: ids.map((id) => orders.get(id)!), balances: ledger.report(), errors };
}
