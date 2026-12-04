DIGITS = "0123456789"
LETTERS = "abcdefghijklmnopqrstuvwxyz"


def tokenize(expr):
    tokens = []
    i = 0
    while i < len(expr):
        c = expr[i]
        if c == " ":
            i += 1
        elif c in DIGITS or c in LETTERS:
            kind, chars = ("number", DIGITS) if c in DIGITS else ("name", LETTERS)
            j = i
            while j < len(expr) and expr[j] in chars:
                j += 1
            text = expr[i:j]
            if kind == "number" and len(text) > 1 and text[0] == "0":
                return {"ok": False, "error": "INVALID_NUMBER"}
            tokens.append({"type": kind, "text": text})
            i = j
        elif c in "+-*/%^":
            tokens.append({"type": "op", "text": c})
            i += 1
        elif c in "()":
            tokens.append({"type": "lparen" if c == "(" else "rparen", "text": c})
            i += 1
        else:
            return {"ok": False, "error": "INVALID_CHARACTER"}
    return {"ok": True, "value": tokens}
