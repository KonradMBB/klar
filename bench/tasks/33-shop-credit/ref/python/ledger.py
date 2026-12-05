SHOP = "SHOP"


class Ledger:
    """Account balances in cents."""

    def __init__(self, opening, limits=None):
        self.balances = dict(opening)
        self.limits = dict(limits or {})

    def limit(self, account):
        return self.limits.get(account, 0)

    def in_debt(self, account):
        return self.balances[account] < 0

    def has(self, account):
        return account in self.balances

    def can_pay(self, account, amount):
        return self.balances[account] - amount >= -self.limit(account)

    def transfer(self, source, target, amount):
        self.balances[source] -= amount
        self.balances[target] += amount

    def report(self):
        return [
            {"account": a, "balance_cents": self.balances[a], "available_cents": self.balances[a] + self.limit(a)}
            for a in sorted(self.balances)
        ]
