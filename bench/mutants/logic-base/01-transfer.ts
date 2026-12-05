import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Account = { id: string; balance_cents: number };

type TransferError = "INVALID_AMOUNT" | "SAME_ACCOUNT" | "INSUFFICIENT_FUNDS";

type TransferCase = { source: Account; target: Account; amount_cents: number };

// Small balances make insufficient funds common enough to be exercised often.
const MAX_CENTS = 1000;

function accountArbitrary(): fc.Arbitrary<Account> {
  return fc.record({
    // Only two ids, so generated pairs often share an id and reach SAME_ACCOUNT.
    id: fc.constantFrom("a", "b"),
    balance_cents: fc.integer({ min: 0, max: MAX_CENTS }),
  });
}

function transferCaseArbitrary(): fc.Arbitrary<TransferCase> {
  return fc.record({
    source: accountArbitrary(),
    target: accountArbitrary(),
    amount_cents: fc.integer({ min: 1, max: MAX_CENTS }),
  });
}

/** Returns the accounts after moving amount_cents, or the first rule the transfer breaks. */
export function transfer(
  source: Account,
  target: Account,
  amount_cents: number,
): Result<[Account, Account], TransferError> {
  // A fractional amount would split a cent, so it is rejected like a non-positive one.
  if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
    return { ok: false, error: "INVALID_AMOUNT" };
  }
  if (source.id === target.id) {
    return { ok: false, error: "SAME_ACCOUNT" };
  }
  if (source.balance_cents < amount_cents) {
    return { ok: false, error: "INSUFFICIENT_FUNDS" };
  }
  const updatedSource: Account = {
    ...source,
    balance_cents: source.balance_cents - amount_cents,
  };
  const updatedTarget: Account = {
    ...target,
    balance_cents: target.balance_cents + amount_cents,
  };
  return { ok: true, value: [updatedSource, updatedTarget] };
}

/** A successful transfer neither creates nor destroys money. */
export function prop_transferConservesTotal(): void {
  fc.assert(
    fc.property(transferCaseArbitrary(), (testCase: TransferCase): boolean => {
      const { source, target, amount_cents: amount } = testCase;
      fc.pre(source.id !== target.id);
      fc.pre(source.balance_cents >= amount);
      const result = transfer(source, target, amount);
      if (!result.ok) {
        return false;
      }
      const [next, other] = result.value;
      const before = source.balance_cents + target.balance_cents;
      const after = next.balance_cents + other.balance_cents;
      return after === before;
    }),
  );
}

/** Only the two balances change, each by exactly amount_cents. */
export function prop_transferMovesAmount(): void {
  fc.assert(
    fc.property(transferCaseArbitrary(), (testCase: TransferCase): boolean => {
      const { source, target, amount_cents: amount } = testCase;
      fc.pre(source.id !== target.id);
      fc.pre(source.balance_cents >= amount);
      const result = transfer(source, target, amount);
      if (!result.ok) {
        return false;
      }
      const [next, other] = result.value;
      const sourcePaid = source.balance_cents - next.balance_cents === amount;
      const targetReceived = other.balance_cents - target.balance_cents === amount;
      return sourcePaid && targetReceived && next.id === source.id && other.id === target.id;
    }),
  );
}

/** Zero and negative amounts are INVALID_AMOUNT for every pair of accounts. */
export function prop_nonPositiveAmountIsInvalid(): void {
  fc.assert(
    fc.property(
      accountArbitrary(),
      accountArbitrary(),
      fc.integer({ min: -MAX_CENTS, max: 0 }),
      (source: Account, target: Account, amount: number): boolean => {
        const result = transfer(source, target, amount);
        return !result.ok && result.error === "INVALID_AMOUNT";
      },
    ),
  );
}

/** SAME_ACCOUNT wins over INSUFFICIENT_FUNDS: a self-transfer is never reported as short. */
export function prop_sameAccountBeforeFunds(): void {
  fc.assert(
    fc.property(
      accountArbitrary(),
      fc.integer({ min: 1, max: MAX_CENTS }),
      (source: Account, amount: number): boolean => {
        // The twin holds no money, so only the order of the checks can give SAME_ACCOUNT.
        const twin: Account = { ...source, balance_cents: 0 };
        const result = transfer(source, twin, amount);
        return !result.ok && result.error === "SAME_ACCOUNT";
      },
    ),
  );
}

/** INSUFFICIENT_FUNDS is reported exactly when the source balance is below the amount. */
export function prop_insufficientFundsExactlyWhenShort(): void {
  fc.assert(
    fc.property(transferCaseArbitrary(), (testCase: TransferCase): boolean => {
      const { source, target, amount_cents: amount } = testCase;
      fc.pre(source.id !== target.id);
      const isShort = source.balance_cents < amount;
      const result = transfer(source, target, amount);
      if (!result.ok) {
        return isShort && result.error === "INSUFFICIENT_FUNDS";
      }
      return !isShort;
    }),
  );
}

/** A transfer does not modify its inputs. */
export function prop_transferDoesNotMutateInputs(): void {
  fc.assert(
    fc.property(transferCaseArbitrary(), (testCase: TransferCase): boolean => {
      const { source, target, amount_cents: amount } = testCase;
      const before = JSON.stringify([source, target]);
      transfer(source, target, amount);
      return JSON.stringify([source, target]) === before;
    }),
  );
}
