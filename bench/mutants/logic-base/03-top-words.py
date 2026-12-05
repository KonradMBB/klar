import re
from typing import TypedDict

from hypothesis import given, strategies as st

LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


class WordCount(TypedDict):
    word: str
    count: int


def _words(text: str) -> list[str]:
    # A word is a maximal run of ASCII letters; every other character separates words.
    words: list[str] = []
    current: list[str] = []
    for ch in text:
        if ch in LETTERS:
            current.append(ch.lower())
        elif current:
            words.append("".join(current))
            current = []
    if current:
        words.append("".join(current))
    return words


def _rank(words: list[str], n: int) -> list[WordCount]:
    counts: dict[str, int] = {}
    for word in words:
        counts[word] = counts.get(word, 0) + 1
    # Count descending, then word ascending: the key tuple encodes both rules.
    ranked = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    return [{"word": word, "count": count} for word, count in ranked[:n]]


def _reference(text: str) -> list[WordCount]:
    # Independent oracle: regex word extraction and the full ranking. The number of
    # distinct words never exceeds len(text), so slicing to len(text) keeps all of them.
    words = [word.lower() for word in re.findall(r"[A-Za-z]+", text)]
    return _rank(words, len(text))


@given(st.text(max_size=200), st.integers(min_value=0, max_value=20))
def prop_matches_reference(text: str, n: int) -> None:
    assert top_words(text, n) == _reference(text)[:n]


@given(st.text(max_size=200), st.integers(min_value=0, max_value=20))
def prop_length_is_min_of_n_and_distinct(text: str, n: int) -> None:
    distinct = {word.lower() for word in re.findall(r"[A-Za-z]+", text)}
    assert len(top_words(text, n)) == min(n, len(distinct))


@given(st.text(max_size=200), st.integers(min_value=0, max_value=20))
def prop_sorted_by_count_desc_then_word_asc(text: str, n: int) -> None:
    keys = [(-item["count"], item["word"]) for item in top_words(text, n)]
    assert keys == sorted(keys)


@given(st.text(max_size=200), st.integers(min_value=0, max_value=20))
def prop_words_are_unique_lowercase_ascii_letters(text: str, n: int) -> None:
    words = [item["word"] for item in top_words(text, n)]
    assert len(set(words)) == len(words)
    for word in words:
        assert word != "" and word.isascii() and word.isalpha() and word == word.lower()


@given(st.text(max_size=200), st.integers(min_value=0, max_value=20))
def prop_counts_are_positive(text: str, n: int) -> None:
    assert all(item["count"] >= 1 for item in top_words(text, n))


def top_words(text: str, n: int) -> list[WordCount]:
    """Return up to n most frequent words, by count descending then word ascending."""
    if n <= 0:
        return []
    return _rank(_words(text), n)
