from typing import Literal, TypedDict


class Account(TypedDict):
    id: str
    balance_cents: int


class Ok(TypedDict):
    ok: Literal[True]
    value: list[Account]


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_AMOUNT", "SAME_ACCOUNT", "INSUFFICIENT_FUNDS"]


def transfer(source: Account, target: Account, amount_cents: int) -> Ok | Err:
    """Return the updated [source, target] accounts after moving amount_cents, or an error."""
    if amount_cents <= 0:
        return {"ok": False, "error": "INVALID_AMOUNT"}
    if source["id"] == target["id"]:
        return {"ok": False, "error": "SAME_ACCOUNT"}
    if source["balance_cents"] < amount_cents:
        return {"ok": False, "error": "INSUFFICIENT_FUNDS"}
    # Spread copies keep any extra fields and leave the inputs untouched.
    updated_source: Account = {**source, "balance_cents": source["balance_cents"] - amount_cents}
    updated_target: Account = {**target, "balance_cents": target["balance_cents"] + amount_cents}
    return {"ok": True, "value": [updated_source, updated_target]}
