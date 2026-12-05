export const SHOP = "SHOP";

/** Account balances in cents. */
export class Ledger {
  private balances: Map<string, number>;
  private limits: Map<string, number>;

  constructor(opening: Record<string, number>, limits: Record<string, number> = {}) {
    this.balances = new Map(Object.entries(opening));
    this.limits = new Map(Object.entries(limits));
  }

  limit(account: string): number {
    return this.limits.get(account) ?? 0;
  }

  inDebt(account: string): boolean {
    return this.balances.get(account)! < 0;
  }

  has(account: string): boolean {
    return this.balances.has(account);
  }

  canPay(account: string, amount: number): boolean {
    return this.balances.get(account)! - amount >= -this.limit(account);
  }

  transfer(source: string, target: string, amount: number): void {
    this.balances.set(source, this.balances.get(source)! - amount);
    this.balances.set(target, this.balances.get(target)! + amount);
  }

  report(): { account: string; balance_cents: number; available_cents: number }[] {
    const names = [...this.balances.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return names.map((account) => {
      const balance = this.balances.get(account)!;
      return { account, balance_cents: balance, available_cents: balance + this.limit(account) };
    });
  }
}
