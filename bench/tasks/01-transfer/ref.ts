type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Account = { id: string; balance_cents: number };
type TransferError = "INVALID_AMOUNT" | "SAME_ACCOUNT" | "INSUFFICIENT_FUNDS";

export function transfer(source: Account, target: Account, amount_cents: number): Result<[Account, Account], TransferError> {
  if (amount_cents <= 0) return { ok: false, error: "INVALID_AMOUNT" };
  if (source.id === target.id) return { ok: false, error: "SAME_ACCOUNT" };
  if (source.balance_cents < amount_cents) return { ok: false, error: "INSUFFICIENT_FUNDS" };
  return {
    ok: true,
    value: [
      { ...source, balance_cents: source.balance_cents - amount_cents },
      { ...target, balance_cents: target.balance_cents + amount_cents },
    ],
  };
}
