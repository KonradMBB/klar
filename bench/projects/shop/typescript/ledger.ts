export const SHOP = "SHOP";

/** Account balances in cents. */
export class Ledger {
  private balances: Map<string, number>;

  constructor(opening: Record<string, number>) {
    this.balances = new Map(Object.entries(opening));
  }

  has(account: string): boolean {
    return this.balances.has(account);
  }

  canPay(account: string, amount: number): boolean {
    return this.balances.get(account)! >= amount;
  }

  transfer(source: string, target: string, amount: number): void {
    this.balances.set(source, this.balances.get(source)! - amount);
    this.balances.set(target, this.balances.get(target)! + amount);
  }

  report(): { account: string; balance_cents: number }[] {
    const names = [...this.balances.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return names.map((account) => ({ account, balance_cents: this.balances.get(account)! }));
  }
}
