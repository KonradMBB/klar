from typing import Literal, TypedDict

from hypothesis import given, assume, strategies as st


class Account(TypedDict):
    id: str
    balance_cents: int


class Ok(TypedDict):
    ok: Literal[True]
    value: list[Account]


class Err(TypedDict):
    ok: Literal[False]
    error: Literal["INVALID_AMOUNT", "SAME_ACCOUNT", "INSUFFICIENT_FUNDS"]


ACCOUNTS = st.fixed_dictionaries(
    {
        "id": st.text(alphabet="ab", max_size=2),
        "balance_cents": st.integers(min_value=-1000, max_value=1000),
    }
)
AMOUNTS = st.integers(min_value=-1000, max_value=1000)


def transfer(source: Account, target: Account, amount_cents: int) -> Ok | Err:
    """Return the updated pair of accounts, or the first rule the transfer breaks."""
    # The rules are checked in the order the task lists them; the first failure wins.
    if amount_cents <= 0:
        return {"ok": False, "error": "INVALID_AMOUNT"}
    if source["id"] == target["id"]:
        return {"ok": False, "error": "SAME_ACCOUNT"}
    if source["balance_cents"] < amount_cents:
        return {"ok": False, "error": "INSUFFICIENT_FUNDS"}
    # New dicts are built so the inputs are never modified.
    updated_source: Account = {
        **source,
        "balance_cents": source["balance_cents"] - amount_cents,
    }
    updated_target: Account = {
        **target,
        "balance_cents": target["balance_cents"] + amount_cents,
    }
    return {"ok": True, "value": [updated_source, updated_target]}


@given(ACCOUNTS, ACCOUNTS, AMOUNTS)
def prop_success_only_when_all_rules_pass(
    source: Account, target: Account, amount_cents: int
) -> None:
    result = transfer(source, target, amount_cents)
    rules_pass = (
        amount_cents > 0
        and source["id"] != target["id"]
        and source["balance_cents"] >= amount_cents
    )
    assert result["ok"] == rules_pass


@given(ACCOUNTS, ACCOUNTS, AMOUNTS)
def prop_error_code_follows_task_order(
    source: Account, target: Account, amount_cents: int
) -> None:
    result = transfer(source, target, amount_cents)
    if result["ok"]:
        return
    if amount_cents <= 0:
        assert result["error"] == "INVALID_AMOUNT"
    elif source["id"] == target["id"]:
        assert result["error"] == "SAME_ACCOUNT"
    else:
        assert result["error"] == "INSUFFICIENT_FUNDS"


@given(ACCOUNTS, ACCOUNTS, AMOUNTS)
def prop_source_and_target_move_by_exactly_amount(
    source: Account, target: Account, amount_cents: int
) -> None:
    result = transfer(source, target, amount_cents)
    assume(result["ok"])
    updated_source, updated_target = result["value"]
    assert updated_source["balance_cents"] == source["balance_cents"] - amount_cents
    assert updated_target["balance_cents"] == target["balance_cents"] + amount_cents
    assert updated_source["id"] == source["id"]
    assert updated_target["id"] == target["id"]


@given(ACCOUNTS, ACCOUNTS, AMOUNTS)
def prop_total_balance_is_conserved(
    source: Account, target: Account, amount_cents: int
) -> None:
    result = transfer(source, target, amount_cents)
    assume(result["ok"])
    updated_source, updated_target = result["value"]
    before = source["balance_cents"] + target["balance_cents"]
    after = updated_source["balance_cents"] + updated_target["balance_cents"]
    assert after == before


@given(ACCOUNTS, ACCOUNTS, AMOUNTS)
def prop_inputs_are_not_modified(source: Account, target: Account, amount_cents: int) -> None:
    source_before = {**source}
    target_before = {**target}
    transfer(source, target, amount_cents)
    assert source == source_before
    assert target == target_before
