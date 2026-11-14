"""Small source-preserving lexer for Lua/Luau; it never executes input code."""
from __future__ import annotations
from bisect import bisect_right
from .model import Token

KEYWORDS = {
    "and", "break", "do", "else", "elseif", "end", "false", "for", "function",
    "if", "in", "local", "nil", "not", "or", "repeat", "return", "then", "true",
    "until", "while", "continue", "export", "type",
}
OPERATORS = sorted(("...", "::", "==", "~=", "<=", ">=", "+=", "-=", "*=", "/=", "..=", "%=", "^=", "//", "..", "->", "?."), key=len, reverse=True)


class LexError(ValueError):
    pass


def _long_open(s: str, i: int, limit: int) -> tuple[int, int] | None:
    if i >= limit or s[i] != "[":
        return None
    j = i + 1
    while j < limit and s[j] == "=":
        j += 1
    if j < limit and s[j] == "[":
        return j - i - 1, j + 1
    return None


def _skip_quoted(s: str, i: int, quote: str, limit: int) -> int:
    i += 1
    while i < limit:
        if s[i] == "\\":
            i += 2
        elif s[i] == quote:
            return i + 1
        else:
            i += 1
    raise LexError(f"unterminated {quote} string")


class Lexer:
    def __init__(self, source: str):
        self.source = source
        self.tokens: list[Token] = []
        self.line_starts = [0]
        self.line_starts.extend(i + 1 for i, c in enumerate(source) if c == "\n")

    def line_at(self, offset: int) -> int:
        return bisect_right(self.line_starts, offset)

    def emit(self, kind: str, start: int, end: int, value: str | None = None) -> None:
        self.tokens.append(Token(kind, self.source[start:end] if value is None else value,
                                 start, end, self.line_at(start)))

    def _skip_backtick(self, i: int, end: int) -> int:
        i += 1
        while i < end:
            if self.source[i] == "\\":
                i += 2
            elif self.source[i] == "`":
                return i + 1
            elif self.source[i] == "{":
                close = self._find_interpolation_close(i + 1, end)
                i = close + 1
            else:
                i += 1
        raise LexError("unterminated Luau backtick string")

    def _find_interpolation_close(self, i: int, end: int) -> int:
        depth = 1
        while i < end:
            ch = self.source[i]
            if ch in "'\"":
                i = _skip_quoted(self.source, i, ch, end)
                continue
            if ch == "`":
                i = self._skip_backtick(i, end)
                continue
            if ch == "[":
                opener = _long_open(self.source, i, end)
                if opener:
                    eqs, body = opener
                    closer = "]" + "=" * eqs + "]"
                    close_at = self.source.find(closer, body, end)
                    if close_at < 0:
                        raise LexError("unterminated long string in interpolation")
                    i = close_at + len(closer)
                    continue
            if self.source.startswith("--", i):
                opener = _long_open(self.source, i + 2, end)
                if opener:
                    eqs, body = opener
                    closer = "]" + "=" * eqs + "]"
                    close_at = self.source.find(closer, body, end)
                    if close_at < 0:
                        raise LexError("unterminated long comment in interpolation")
                    i = close_at + len(closer)
                else:
                    nl = self.source.find("\n", i + 2, end)
                    i = end if nl < 0 else nl + 1
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return i
            i += 1
        raise LexError("unterminated Luau interpolation")

    def scan(self, start: int = 0, end: int | None = None) -> list[Token]:
        if end is None:
            end = len(self.source)
        i = start
        s = self.source
        while i < end:
            ch = s[i]
            if ch.isspace():
                i += 1
                continue
            if s.startswith("--", i):
                opener = _long_open(s, i + 2, end)
                if opener:
                    eqs, body = opener
                    closer = "]" + "=" * eqs + "]"
                    close_at = s.find(closer, body, end)
                    if close_at < 0:
                        raise LexError("unterminated long comment")
                    j = close_at + len(closer)
                else:
                    nl = s.find("\n", i + 2, end)
                    j = end if nl < 0 else nl
                self.emit("COMMENT", i, j)
                i = j
                continue
            if ch in "'\"":
                j = _skip_quoted(s, i, ch, end)
                self.emit("STRING", i, j)
                i = j
                continue
            if ch == "`":
                # Template text is opaque; expressions between braces are tokenized normally.
                j = i + 1
                segment = i
                while j < end and s[j] != "`":
                    if s[j] == "\\":
                        j += 2
                        continue
                    if s[j] == "{":
                        close = self._find_interpolation_close(j + 1, end)
                        self.emit("TEMPLATE_TEXT", segment, j)
                        self.emit("TEMPLATE_OPEN", j, j + 1)
                        self.scan(j + 1, close)
                        self.emit("TEMPLATE_CLOSE", close, close + 1)
                        j = close + 1
                        segment = j
                        continue
                    j += 1
                if j >= end:
                    raise LexError("unterminated Luau backtick string")
                self.emit("TEMPLATE_TEXT", segment, j + 1)
                i = j + 1
                continue
            if ch == "[":
                opener = _long_open(s, i, end)
                if opener:
                    eqs, body = opener
                    closer = "]" + "=" * eqs + "]"
                    close_at = s.find(closer, body, end)
                    if close_at < 0:
                        raise LexError("unterminated long string")
                    j = close_at + len(closer)
                    self.emit("STRING", i, j)
                    i = j
                    continue
            if ch.isalpha() or ch == "_":
                j = i + 1
                while j < end and (s[j].isalnum() or s[j] == "_"):
                    j += 1
                kind = "KEYWORD" if s[i:j] in KEYWORDS else "IDENT"
                self.emit(kind, i, j)
                i = j
                continue
            if ch.isdigit():
                j = i + 1
                while j < end and (s[j].isalnum() or s[j] in "._"):
                    # A concatenation operator is not part of a number.
                    if s.startswith("..", j):
                        break
                    j += 1
                self.emit("NUMBER", i, j)
                i = j
                continue
            op = next((candidate for candidate in OPERATORS if s.startswith(candidate, i) and i + len(candidate) <= end), None)
            if op:
                self.emit("SYMBOL", i, i + len(op))
                i += len(op)
            else:
                self.emit("SYMBOL", i, i + 1)
                i += 1
        return self.tokens


def tokenize(source: str) -> list[Token]:
    return Lexer(source).scan()
