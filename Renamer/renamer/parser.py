"""Conservative structural parser for scopes/declarations (not a complete Luau grammar).

The parser intentionally records source positions and only accepts transformations
whose identifier binding can be proven by lexical scope rules.
"""
from __future__ import annotations
from .model import Scope, Symbol, Token

BLOCK_STARTS = {"local", "function", "if", "for", "while", "repeat", "do", "return", "break", "continue", "type", "export"}
BLOCK_STOPS = {"end", "else", "elseif", "until"}


class StructuralParser:
    def __init__(self, tokens: list[Token], source_length: int):
        self.tokens = [t for t in tokens if t.kind not in {"COMMENT", "TEMPLATE_TEXT"}]
        self.i = 0
        self.length = source_length
        self.symbols: list[Symbol] = []
        self.type_offsets: set[int] = set()
        self.warnings: list[str] = []
        self.root = Scope(0, source_length, None, label="chunk")

    def cur(self, n: int = 0) -> Token | None:
        p = self.i + n
        return self.tokens[p] if 0 <= p < len(self.tokens) else None

    def val(self, n: int = 0) -> str:
        t = self.cur(n)
        return t.value if t else "<eof>"

    def take(self) -> Token | None:
        t = self.cur()
        if t is not None:
            self.i += 1
        return t

    def add_scope(self, parent: Scope, start: int, label: str) -> Scope:
        scope = Scope(start, self.length, parent, label=label)
        parent.children.append(scope)
        return scope

    def declare(self, scope: Scope, token: Token, kind: str, visible_from: int) -> Symbol:
        symbol = Symbol(token.value, token, scope, kind, visible_from)
        scope.symbols.append(symbol)
        self.symbols.append(symbol)
        return symbol

    def _balanced_skip_type(self, stops: set[str], start_line: int | None = None) -> None:
        """Skip a type expression; all its identifiers are deliberately protected."""
        stack: list[str] = []
        pairs = {"<": ">", "(": ")", "{": "}", "[": "]"}
        while self.cur():
            t = self.cur()
            v = t.value
            if not stack and (v in stops or v in BLOCK_STOPS or v == ";"):
                break
            if not stack and v in {"local", "return", "if", "for", "while", "repeat", "do", "break", "continue", "function"}:
                break
            if start_line is not None and not stack and t.line > start_line and v in BLOCK_STARTS:
                break
            if t.kind in {"IDENT", "KEYWORD"}:
                self.type_offsets.add(t.start)
            if v in pairs:
                stack.append(pairs[v])
            elif stack and v == stack[-1]:
                stack.pop()
            self.i += 1

    def _consume_params(self, scope: Scope) -> int:
        """Consume a parenthesized parameter list and return the first body token offset."""
        if self.val() != "(":
            self.warnings.append(f"expected '(' before function parameters near line {self.cur().line if self.cur() else '?'}")
            return self.cur().start if self.cur() else self.length
        self.take()
        params: list[Token] = []
        while self.cur() and self.val() != ")":
            t = self.cur()
            if t.kind == "IDENT":
                params.append(self.take())
                if self.val() == "?":
                    self.take()
                if self.val() == ":":
                    self.take()
                    self._balanced_skip_type({",", ")"})
            elif self.val() == "...":
                self.take()
                if self.val() == ":":
                    self.take()
                    self._balanced_skip_type({",", ")"})
            elif self.val() == ",":
                self.take()
            else:
                # Keep moving on malformed/extension syntax instead of hanging.
                self.take()
        close = self.take() if self.val() == ")" else None
        body_start = self.cur().start if self.cur() else (close.end if close else self.length)
        for param in params:
            self.declare(scope, param, "parameter", body_start)
        return body_start

    def _skip_function_generics(self) -> None:
        if self.val() != "<":
            return
        self._balanced_skip_type({">"})
        if self.val() == ">":
            self.type_offsets.add(self.cur().start)
            self.take()

    def parse_function(self, parent: Scope, local_symbol: Symbol | None = None, method: bool = False) -> None:
        function_token = self.take()  # function
        if function_token is None:
            return
        # Function statements have a name/path before the type parameters or '(' .
        while self.cur() and self.val() not in {"(", "<", "end"}:
            self.take()
        self._skip_function_generics()
        start = self.cur().start if self.cur() else function_token.end
        fn_scope = self.add_scope(parent, start, "function")
        if method:
            # The implicit self parameter has no token and therefore cannot be renamed.
            pass
        body_start = self._consume_params(fn_scope)
        # Return annotations and generic constraints occur between ')' and body.
        if self.val() == ":":
            colon_line = self.cur().line
            self.take()
            self._balanced_skip_type(set(), start_line=colon_line)
        # Some annotations use '->' in other dialects; preserve them rather than bind names.
        if self.val() == "->":
            self.type_offsets.add(self.cur().start)
            self.take()
            self._balanced_skip_type(set(), start_line=self.cur(-1).line if self.i else None)
        fn_scope.start = min(fn_scope.start, body_start)
        if local_symbol:
            # A local function is recursively visible inside its own body.
            local_symbol.declaration_end = body_start
        self.parse_block(fn_scope, {"end"})
        if self.val() == "end":
            end_token = self.take()
            fn_scope.end = end_token.end
        else:
            fn_scope.end = self.cur(-1).end if self.i else self.length
            self.warnings.append(f"function opened near line {function_token.line} has no matching 'end'")

    def parse_block(self, scope: Scope, stops: set[str]) -> None:
        while self.cur() and self.val() not in stops:
            before = self.i
            self.parse_statement(scope)
            if self.i == before:
                self.take()

    def _scan_expr(self, scope: Scope, stops: set[str] | None = None, start_line: int | None = None) -> int:
        """Consume an expression/statement tail, parsing anonymous function bodies."""
        stops = stops or set()
        stack: list[str] = []
        pairs = {"(": ")", "{": "}", "[": "]"}
        last_line = start_line if start_line is not None else (self.cur(-1).line if self.i else 1)
        while self.cur():
            t = self.cur()
            v = t.value
            if not stack:
                if v in stops or v in BLOCK_STOPS or v == ";":
                    break
                if t.line > last_line and v in BLOCK_STARTS:
                    break
                if t.line > last_line and self.i:
                    previous = self.cur(-1)
                    previous_can_end = (previous.kind in {"IDENT", "NUMBER", "STRING", "TEMPLATE_TEXT"}
                                        or previous.value in {")", "]", "}", "true", "false", "nil", "...", "TEMPLATE_CLOSE"})
                    starts_statement = t.kind == "IDENT" or v in BLOCK_STARTS
                    if previous_can_end and starts_statement:
                        break
            if v == "function":
                self.parse_function(scope)
                last_line = self.cur(-1).line if self.i else last_line
                continue
            if v in pairs:
                stack.append(pairs[v])
            elif stack and v == stack[-1]:
                stack.pop()
            elif not stack and v in {"end", "else", "elseif", "until"}:
                break
            last_line = t.line
            self.i += 1
        return self.cur(-1).end if self.i else 0

    def _parse_local(self, scope: Scope) -> None:
        local_token = self.take()
        if self.val() == "function":
            name = self.cur(1) if self.cur(1) and self.cur(1).kind == "IDENT" else None
            sym = self.declare(scope, name, "local-function", name.end if name else local_token.end) if name else None
            self.parse_function(scope, local_symbol=sym)
            return
        names: list[Token] = []
        while self.cur() and self.cur().kind == "IDENT":
            names.append(self.take())
            if self.val() == "?":
                self.type_offsets.add(self.cur().start)
                self.take()
            if self.val() == ":":
                colon_line = self.cur().line
                self.take()
                self._balanced_skip_type({",", "="}, start_line=colon_line)
            if self.val() == ",":
                self.take()
                continue
            break
        if not names:
            self.warnings.append(f"could not parse local declaration near line {local_token.line}")
            self._scan_expr(scope)
            return
        if self.val() == "=" or self.val() in {"+=", "-=", "*=", "/=", "..=", "%=", "^="}:
            self.take()
            rhs_start = self.i
            rhs_end = self._scan_expr(scope)
            visibility = rhs_end
            rhs = self.tokens[rhs_start:self.i]
            initialized = True
        else:
            visibility = self.cur(-1).end if self.i else names[-1].end
            rhs = []
            initialized = False
        for name in names:
            symbol = self.declare(scope, name, "local", visibility)
            symbol.initial_tokens = rhs
            symbol.statement_start = local_token.start
            symbol.statement_end = visibility
            symbol.has_initializer = initialized

    def _parse_if(self, parent: Scope) -> None:
        first = self.take()
        branch_no = 0
        while self.cur():
            while self.cur() and self.val() != "then" and self.val() not in BLOCK_STOPS:
                self._scan_expr(parent, {"then"}, start_line=(self.cur(-1).line if self.i else first.line))
                if self.val() != "then":
                    break
            if self.val() == "then":
                then = self.take()
            else:
                break
            branch_no += 1
            branch = self.add_scope(parent, then.end, f"if-branch-{branch_no}")
            self.parse_block(branch, {"elseif", "else", "end"})
            branch.end = self.cur(-1).end if self.i else self.length
            if self.val() == "elseif":
                self.take()
                continue
            if self.val() == "else":
                else_token = self.take()
                branch_no += 1
                else_scope = self.add_scope(parent, else_token.end, f"if-branch-{branch_no}")
                self.parse_block(else_scope, {"end"})
                else_scope.end = self.cur(-1).end if self.i else self.length
            break
        if self.val() == "end":
            end = self.take()
            for child in parent.children:
                if child.label.startswith("if-branch-") and child.end < end.start:
                    child.end = end.end

    def _parse_loop(self, parent: Scope, is_for: bool) -> None:
        kw = self.take()
        names: list[Token] = []
        if is_for:
            while self.cur() and self.val() not in {"=", "in", "do", "end"}:
                if self.cur().kind == "IDENT":
                    names.append(self.take())
                    if self.val() == ":":
                        colon_line = self.cur().line
                        self.take()
                        self._balanced_skip_type({",", "=", "in"}, start_line=colon_line)
                    if self.val() == ",":
                        self.take()
                        continue
                    if self.val() in {"=", "in", "do", "end"}:
                        break
                else:
                    self.take()
        # Header expressions (condition, iterator, numeric bounds) are parent-scope uses.
        while self.cur() and self.val() != "do" and self.val() != "end":
            self._scan_expr(parent, {"do"}, start_line=(self.cur(-1).line if self.i else kw.line))
            if self.val() != "do":
                break
        if self.val() != "do":
            self.warnings.append(f"loop near line {kw.line} has no 'do'")
            return
        do_token = self.take()
        loop_scope = self.add_scope(parent, do_token.end, "for-loop" if is_for else "while-loop")
        for name in names:
            self.declare(loop_scope, name, "loop-variable", do_token.end)
        self.parse_block(loop_scope, {"end"})
        if self.val() == "end":
            loop_scope.end = self.take().end

    def _parse_repeat(self, parent: Scope) -> None:
        kw = self.take()
        repeat_scope = self.add_scope(parent, kw.end, "repeat-loop")
        self.parse_block(repeat_scope, {"until"})
        if self.val() == "until":
            self.take()
            end = self._scan_expr(repeat_scope, start_line=(self.cur(-1).line if self.i else kw.line))
            repeat_scope.end = end or (self.cur(-1).end if self.i else kw.end)
        else:
            self.warnings.append(f"repeat near line {kw.line} has no 'until'")

    def _parse_type_alias(self, scope: Scope) -> None:
        first = self.take()
        exported = first.value == "export"
        if exported and self.val() == "type":
            first = self.take()
        name = self.take() if self.cur() and self.cur().kind == "IDENT" else None
        if name:
            self.type_offsets.add(name.start)
        # Alias/generic/type-body identifiers are not value references.
        self._skip_function_generics()
        if self.val() == "=":
            self.take()
        last_line = self.cur(-1).line if self.i else first.line
        depth = 0
        while self.cur():
            t = self.cur()
            if depth == 0 and (t.value in BLOCK_STOPS or t.value == ";"):
                break
            if depth == 0 and t.line > last_line and t.value in BLOCK_STARTS:
                break
            if t.kind in {"IDENT", "KEYWORD"}:
                self.type_offsets.add(t.start)
            if t.value in {"{", "(", "[", "<"}:
                depth += 1
            elif t.value in {"}", ")", "]", ">"} and depth:
                depth -= 1
            last_line = t.line
            self.i += 1

    def parse_statement(self, scope: Scope) -> None:
        v = self.val()
        if v == ";":
            self.take()
        elif v == "local":
            self._parse_local(scope)
        elif v == "function":
            # Named function statement; first path component is a value assignment target.
            self.parse_function(scope)
        elif v == "if":
            self._parse_if(scope)
        elif v == "while":
            self._parse_loop(scope, False)
        elif v == "for":
            self._parse_loop(scope, True)
        elif v == "repeat":
            self._parse_repeat(scope)
        elif v == "do":
            start = self.take()
            child = self.add_scope(scope, start.end, "do-block")
            self.parse_block(child, {"end"})
            if self.val() == "end":
                child.end = self.take().end
        elif v in {"type", "export"}:
            self._parse_type_alias(scope)
        else:
            start = self.cur()
            self._scan_expr(scope, start_line=start.line if start else None)
            if self.val() == ";":
                self.take()

    def parse(self) -> tuple[Scope, list[Symbol], set[int], list[str]]:
        self.parse_block(self.root, set())
        return self.root, self.symbols, self.type_offsets, self.warnings
