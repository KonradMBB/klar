from typing import TypedDict

ASCII_LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


class WordCount(TypedDict):
    word: str
    count: int


def _split_words(text: str) -> list[str]:
    # Any character that is not an ASCII letter ends the current word.
    words: list[str] = []
    current: list[str] = []
    for ch in text:
        if ch in ASCII_LETTERS:
            current.append(ch)
            continue
        if current:
            words.append("".join(current).lower())
            current = []
    if current:
        words.append("".join(current).lower())
    return words


def _sort_key(entry: WordCount) -> tuple[int, str]:
    return (-entry["count"], entry["word"])


def top_words(text: str, n: int) -> list[WordCount]:
    """Return the n most frequent lowercase words with counts, ties sorted alphabetically."""
    if n <= 0:
        return []
    counts: dict[str, int] = {}
    for word in _split_words(text):
        counts[word] = counts.get(word, 0) + 1
    entries: list[WordCount] = [{"word": word, "count": counts[word]} for word in counts]
    return sorted(entries, key=_sort_key)[:n]
