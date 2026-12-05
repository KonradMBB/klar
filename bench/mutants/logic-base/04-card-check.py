from hypothesis import given, strategies as st

DIGITS = "0123456789"
MIN_DIGITS = 12
MAX_DIGITS = 19


def _remove_spaces(number: str) -> str:
    return "".join(ch for ch in number if ch != " ")


def _has_foreign_char(text: str) -> bool:
    # Anything other than a digit or a space (dash, tab, letter, sign) makes the number invalid.
    return any(ch not in DIGITS and ch != " " for ch in text)


def _luhn_total(digits: str) -> int:
    # Walk from the rightmost digit: it is not doubled, every second digit after it is.
    # A doubled value of 10 or more becomes one digit by subtracting 9.
    total = 0
    for position, ch in enumerate(reversed(digits)):
        value = int(ch)
        if position % 2 == 1:
            value *= 2
            if value > 9:
                value -= 9
        total += value
    return total


def _reference_luhn(digits: str) -> bool:
    # Independent formulation for the properties: doubling parity is counted from the left.
    total = 0
    length = len(digits)
    for index, ch in enumerate(digits):
        value = int(ch)
        if (length - index) % 2 == 0:
            value *= 2
            if value > 9:
                value -= 9
        total += value
    return total % 10 == 0


def is_valid_card(number: str) -> bool:
    """Return True when the number has 12 to 19 digits (spaces ignored) and passes Luhn."""
    digits = _remove_spaces(number)
    if not MIN_DIGITS <= len(digits) <= MAX_DIGITS:
        return False
    if any(ch not in DIGITS for ch in digits):
        return False
    return _luhn_total(digits) % 10 == 0


@given(st.text(alphabet=DIGITS, min_size=MIN_DIGITS, max_size=MAX_DIGITS))
def prop_matches_reference(digits: str) -> None:
    assert is_valid_card(digits) == _reference_luhn(digits)


@given(st.text(alphabet=DIGITS, min_size=MIN_DIGITS, max_size=MAX_DIGITS))
def prop_spaces_are_ignored(digits: str) -> None:
    assert is_valid_card(" ".join(digits)) == is_valid_card(digits)


@given(st.text(alphabet=DIGITS, min_size=MIN_DIGITS - 1, max_size=MAX_DIGITS - 1))
def prop_exactly_one_check_digit(body: str) -> None:
    # The last digit enters the sum unchanged, so exactly one of the ten digits fixes the total.
    valid_count = sum(1 for check in DIGITS if is_valid_card(body + check))
    assert valid_count == 1


@given(st.text(min_size=1, max_size=30).filter(_has_foreign_char))
def prop_foreign_character_rejected(text: str) -> None:
    assert not is_valid_card(text)


@given(st.text(alphabet=DIGITS, min_size=MAX_DIGITS + 1, max_size=MAX_DIGITS + 12))
def prop_too_long_rejected(digits: str) -> None:
    assert not is_valid_card(digits)


@given(st.text(alphabet=DIGITS, max_size=MIN_DIGITS - 1))
def prop_too_short_rejected(digits: str) -> None:
    assert not is_valid_card(digits)
