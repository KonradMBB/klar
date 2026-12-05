DIGITS = "0123456789"
MIN_LENGTH = 12
MAX_LENGTH = 19


def _luhn_sum(digits: str) -> int:
    # Walk from the rightmost digit; every second digit (odd offset) is doubled.
    total = 0
    for offset, ch in enumerate(reversed(digits)):
        value = int(ch)
        if offset % 2 == 1:
            value *= 2
            if value > 9:
                value -= 9
        total += value
    return total


def is_valid_card(number: str) -> bool:
    """Return True if the card number has 12-19 ASCII digits and passes the Luhn check."""
    # Only the space character is removed; tabs and other whitespace stay and fail below.
    digits = number.replace(" ", "")
    for ch in digits:
        if ch not in DIGITS:
            return False
    if len(digits) < MIN_LENGTH or len(digits) > MAX_LENGTH:
        return False
    return _luhn_sum(digits) % 10 == 0
