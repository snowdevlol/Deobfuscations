"""Fast Lua expression parsing with the upstream statement/literal grammar.

Both paths use the same AST builder. Token positions are preserved
because the analyzer loads the original table constructor from its source span.
"""
from antlr4 import CommonTokenStream, InputStream, Token
from antlr4.atn.PredictionMode import PredictionMode
from antlr4.error.Errors import ParseCancellationException
from luaparser import ast, astnodes as N
from luaparser.parser.LuaLexer import LuaLexer
from luaparser.parser.LuaParser import LuaParser


# Lua's precedence table; power and concatenation associate to the right.
_BINARY = {
    'or': (1, N.OrLoOp), 'and': (2, N.AndLoOp),
    '<': (3, N.LessThanOp), '>': (3, N.GreaterThanOp),
    '<=': (3, N.LessOrEqThanOp), '>=': (3, N.GreaterOrEqThanOp),
    '~=': (3, N.NotEqToOp), '==': (3, N.EqToOp),
    '|': (4, N.BOrOp), '~': (5, N.BXorOp), '&': (6, N.BAndOp),
    '<<': (7, N.BShiftLOp), '>>': (7, N.BShiftROp), '..': (8, N.Concat),
    '+': (9, N.AddOp), '-': (9, N.SubOp), '*': (10, N.MultOp),
    '/': (10, N.FloatDivOp), '//': (10, N.FloorDivOp), '%': (10, N.ModOp),
    '^': (12, N.ExpoOp),
}
_UNARY = {'not': N.ULNotOp, '#': N.ULengthOP, '-': N.UMinusOp, '~': N.UBNotOp}


class ExpressionContext(LuaParser.ExpContext):
    def accept(self, visitor):
        return self.node


class Builder(ast.BuilderVisitor):
    def visitExp(self, ctx):
        if isinstance(ctx, ExpressionContext):
            return ctx.node
        return super().visitExp(ctx)


class FastParser(LuaParser):
    """Keep the upstream statement grammar; parse expressions without lookahead.

    The generated prefix-expression alternatives repeatedly scan whole nested
    functions. A Pratt parser consumes those expressions once, constructing the
    same luaparser nodes. All statement/literal parsing stays upstream.
    """
    def exp(self, _p=0):
        ctx = ExpressionContext(self, self._ctx, self.state)
        self.enterRule(ctx, self.state, self.RULE_exp)
        try:
            ctx.node = self.expression(_p)
        finally:
            self.exitRule()
        return ctx

    def take(self, expected=None):
        token = self._input.LT(1)
        if expected is not None and token.text != expected:
            raise ParseCancellationException(f'line {token.line}: expected {expected!r}')
        self.consume()
        return token

    def expression(self, minimum=0):
        start = self._input.LT(1)
        text = start.text
        if text in _UNARY:
            self.take()
            node = _UNARY[text](self.expression(11))
        elif text in ('nil', 'true', 'false', '...'):
            self.take()
            node = {'nil': N.Nil, 'true': N.TrueExpr, 'false': N.FalseExpr, '...': N.Dots}[text]()
        elif text == 'function':
            node = self.builder.visit(self.functiondef())
        elif text == '{':
            node = self.builder.visit(self.tableconstructor())
        elif start.type in (self.INT, self.HEX, self.FLOAT, self.HEX_FLOAT):
            node = self.builder.visit(self.number())
        elif start.type in (self.NORMALSTRING, self.CHARSTRING, self.LONGSTRING):
            node = self.builder.visit(self.string())
        elif text == '(' or start.type == self.NAME:
            if text == '(':
                self.take('(')
                node = self.expression()
                self.take(')')
                node.wrapped = True
            else:
                node = N.Name(self.take().text)
            node = self.suffix(node)
        else:
            raise ParseCancellationException(f'line {start.line}: expected expression, got {text!r}')
        node.first_token, node.last_token = start, self._input.LT(-1)
        while True:
            op = self._input.LT(1).text
            info = _BINARY.get(op)
            if info is None or info[0] < minimum:
                return node
            precedence, constructor = info
            self.take()
            right = self.expression(precedence if op in ('^', '..') else precedence + 1)
            node = constructor(node, right, first_token=start, last_token=self._input.LT(-1))

    def suffix(self, node):
        start = node.first_token or self._input.LT(-1)
        while True:
            token = self._input.LT(1)
            if token.text == '[':
                self.take('[')
                index = self.expression()
                self.take(']')
                node = N.Index(index, node, notation=N.IndexNotation.SQUARE)
            elif token.text == '.':
                self.take('.')
                if self._input.LA(1) != self.NAME:
                    raise ParseCancellationException('Expected a member name')
                node = N.Index(N.Name(self.take().text), node)
            elif token.text == ':':
                self.take(':')
                if self._input.LA(1) != self.NAME:
                    raise ParseCancellationException('Expected a method name')
                name = N.Name(self.take().text)
                node = N.Invoke(node, name, self.arguments())
            elif token.text in ('(', '{') or token.type in (self.NORMALSTRING, self.CHARSTRING, self.LONGSTRING):
                node = N.Call(node, self.arguments())
            else:
                return node
            node.first_token, node.last_token = start, self._input.LT(-1)

    def arguments(self):
        if self._input.LT(1).text == '(':
            self.take('(')
            values = []
            if self._input.LT(1).text != ')':
                values.append(self.expression())
                while self._input.LT(1).text == ',':
                    self.take(',')
                    values.append(self.expression())
            self.take(')')
            return values
        if self._input.LT(1).text == '{':
            return [self.builder.visit(self.tableconstructor())]
        if self._input.LA(1) in (self.NORMALSTRING, self.CHARSTRING, self.LONGSTRING):
            return [self.builder.visit(self.string())]
        raise ParseCancellationException('Expected function arguments')


def parse(text):
    lexer = LuaLexer(InputStream(text))
    lexer.removeErrorListeners()
    lexer.addErrorListener(ast.BailErrorListener())
    tokens = CommonTokenStream(lexer, channel=Token.DEFAULT_CHANNEL)
    parser = FastParser(tokens)
    parser.builder = Builder(tokens)
    parser.removeErrorListeners()
    parser.addErrorListener(ast.BailErrorListener())
    parser._errHandler = ast.BailErrorStrategy()
    parser._interp.predictionMode = PredictionMode.SLL
    try:
        tree = parser.start_()
    except ParseCancellationException:
        # Keep the upstream parser as a strict compatibility fallback. Invalid
        # Lua raises SyntaxException instead of accepting a recovered tree.
        return ast.parse(text)
    if parser.getNumberOfSyntaxErrors():
        raise ast.SyntaxException('syntax errors')
    return Builder(tokens).visit(tree)
