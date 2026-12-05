SHOP = "SHOP"


class Ledger:
    """Account balances in cents."""

    def __init__(self, opening):
        self.balances = dict(opening)

    def has(self, account):
        return account in self.balances

    def can_pay(self, account, amount):
        return self.balances[account] >= amount

    def transfer(self, source, target, amount):
        self.balances[source] -= amount
        self.balances[target] += amount

    def report(self):
        return [{"account": a, "balance_cents": self.balances[a]} for a in sorted(self.balances)]
