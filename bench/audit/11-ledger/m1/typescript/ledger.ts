import { parseLine } from "./parse.js";

type LedgerResult = {
  balances: { account: string; balance_cents: number }[];
  rejected: { line: number; error: string }[];
};

export function runLedger(text: string, opening: Record<string, number>): LedgerResult {
  const balances = new Map<string, number>(Object.entries(opening));
  const rejected: { line: number; error: string }[] = [];
  let lastDate: string | null = null;
  text.split("\n").forEach((raw, i) => {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line === "" || line[0] === "#") return;
    const p = parseLine(line);
    let error: string | null = null;
    if (!p.ok) error = p.error;
    else {
      const t = p.value;
      const fromBal = balances.get(t.from);
      if (lastDate !== null && t.date <= lastDate) error = "OUT_OF_ORDER";
      else if (t.from === t.to) error = "SAME_ACCOUNT";
      else if (fromBal === undefined || !balances.has(t.to)) error = "UNKNOWN_ACCOUNT";
      else if (fromBal < t.amount_cents) error = "INSUFFICIENT_FUNDS";
      if (error === null) {
        balances.set(t.from, (fromBal ?? 0) - t.amount_cents);
        balances.set(t.to, (balances.get(t.to) ?? 0) + t.amount_cents);
        lastDate = t.date;
      }
    }
    if (error !== null) rejected.push({ line: i + 1, error });
  });
  const names = [...balances.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { balances: names.map((account) => ({ account, balance_cents: balances.get(account) ?? 0 })), rejected };
}
