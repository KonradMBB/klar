class SyntaxFail(Exception):
    def __init__(self, code):
        self.code = code


class _Parser:
    def __init__(self, tokens):
        self.t = tokens
        self.i = 0

    def peek(self):
        return self.t[self.i] if self.i < len(self.t) else None

    def is_op(self, ops):
        p = self.peek()
        return p is not None and p["type"] == "op" and p["text"] in ops

    def expr(self):
        node = self.term()
        while self.is_op("+-"):
            op = self.t[self.i]["text"]
            self.i += 1
            node = ("bin", op, node, self.term())
        return node

    def term(self):
        node = self.unary()
        while self.is_op("*/%"):
            op = self.t[self.i]["text"]
            self.i += 1
            node = ("bin", op, node, self.unary())
        return node

    def unary(self):
        if self.is_op("-"):
            self.i += 1
            return ("neg", self.unary())
        return self.power()

    def power(self):
        base = self.atom()
        if self.is_op("^"):
            self.i += 1
            return ("bin", "^", base, self.unary())
        return base

    def atom(self):
        p = self.peek()
        if p is None:
            raise SyntaxFail("UNEXPECTED_END")
        self.i += 1
        if p["type"] == "number":
            return ("num", int(p["text"]))
        if p["type"] == "name":
            return ("var", p["text"])
        if p["type"] == "lparen":
            node = self.expr()
            q = self.peek()
            if q is None:
                raise SyntaxFail("UNEXPECTED_END")
            if q["type"] != "rparen":
                raise SyntaxFail("UNEXPECTED_TOKEN")
            self.i += 1
            return node
        raise SyntaxFail("UNEXPECTED_TOKEN")


def parse(tokens):
    p = _Parser(tokens)
    try:
        node = p.expr()
        if p.peek() is not None:
            raise SyntaxFail("UNEXPECTED_TOKEN")
    except SyntaxFail as e:
        return {"ok": False, "error": e.code}
    return {"ok": True, "value": node}
