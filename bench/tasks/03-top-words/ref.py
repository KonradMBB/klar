import re


def top_words(text, n):
    counts = {}
    for w in re.findall(r"[A-Za-z]+", text):
        w = w.lower()
        counts[w] = counts.get(w, 0) + 1
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [{"word": w, "count": c} for w, c in ranked[:n]]
