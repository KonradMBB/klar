from lexer import tokenize
from parser import parse


class EvalFail(Exception):
    def __init__(self, code):
        self.code = code


def _trunc_div(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def _eval(node, env):
    kind = node[0]
    if kind == "num":
        return node[1]
    if kind == "var":
        if node[1] not in env:
            raise EvalFail("UNKNOWN_VARIABLE")
        return env[node[1]]
    if kind == "neg":
        return -_eval(node[1], env)
    _, op, left, right = node
    a = _eval(left, env)
    b = _eval(right, env)
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    if op in "/%":
        if b == 0:
            raise EvalFail("DIVISION_BY_ZERO")
        q = _trunc_div(a, b)
        return q if op == "/" else a - b * q
    if b <= 0:
        raise EvalFail("NEGATIVE_EXPONENT")
    return a ** b


def evaluate(expr, vars):
    tokens = tokenize(expr)
    if not tokens["ok"]:
        return tokens
    tree = parse(tokens["value"])
    if not tree["ok"]:
        return tree
    try:
        return {"ok": True, "value": _eval(tree["value"], vars)}
    except EvalFail as e:
        return {"ok": False, "error": e.code}
