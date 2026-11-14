"""Resolve identifier references to lexical declarations conservatively."""
from __future__ import annotations
from .lexer import LexError, tokenize
from .model import Analysis, Scope, Symbol, Token
from .parser import StructuralParser

MEMBER_PREVIOUS = {".", ":", "?."}


def _deepest_scope(scope: Scope, offset: int) -> Scope:
    for child in scope.children:
        if child.contains(offset):
            return _deepest_scope(child, offset)
    return scope


def _is_table_key(tokens: list[Token], idx: int, open_braces: int) -> bool:
    return open_braces > 0 and idx > 0 and idx + 1 < len(tokens) and tokens[idx - 1].value in {"{", ","} and tokens[idx + 1].value == "="


def _cast_type_offsets(tokens: list[Token], initial: set[int]) -> set[int]:
    protected = set(initial)
    for i, token in enumerate(tokens):
        if token.value != "::":
            continue
        # ::label:: is a label, not a Luau type cast.
        if i + 2 < len(tokens) and tokens[i + 1].kind == "IDENT" and tokens[i + 2].value == "::":
            protected.add(tokens[i + 1].start)
            continue
        stack: list[str] = []
        j = i + 1
        while j < len(tokens):
            t = tokens[j]
            if not stack and (t.value in {",", ";", "=", "+", "-", "*", "/", "..", "and", "or", ")", "]", "}", "then", "do", "end"}):
                break
            if t.kind in {"IDENT", "KEYWORD"}:
                protected.add(t.start)
            if t.value in {"<", "(", "{", "["}:
                stack.append({"<": ">", "(": ")", "{": "}", "[": "]"}[t.value])
            elif stack and t.value == stack[-1]:
                stack.pop()
            j += 1
    return protected


def _typeof_argument_offsets(tokens: list[Token]) -> set[int]:
    offsets: set[int] = set()
    for i, token in enumerate(tokens):
        if token.value != "typeof" or i + 1 >= len(tokens) or tokens[i + 1].value != "(":
            continue
        depth = 1
        j = i + 2
        while j < len(tokens) and depth:
            if tokens[j].value == "(":
                depth += 1
            elif tokens[j].value == ")":
                depth -= 1
                if not depth:
                    break
            if depth and tokens[j].kind == "IDENT":
                offsets.add(tokens[j].start)
            j += 1
    return offsets


def analyze(source: str) -> Analysis:
    tokens = tokenize(source)
    parser = StructuralParser(tokens, len(source))
    root, symbols, type_offsets, warnings = parser.parse()
    sig = [t for t in tokens if t.kind not in {"COMMENT", "TEMPLATE_TEXT"}]
    type_offsets = _cast_type_offsets(sig, type_offsets)
    typeof_offsets = _typeof_argument_offsets(sig) & type_offsets
    declared = {s.token.start for s in symbols}
    by_name: dict[tuple[int, str], list[Symbol]] = {}
    for symbol in symbols:
        by_name.setdefault((id(symbol.scope), symbol.original_name), []).append(symbol)
    refs: dict[int, Symbol] = {}

    def resolve(name: str, offset: int) -> Symbol | None:
        current: Scope | None = _deepest_scope(root, offset)
        while current is not None:
            candidates = by_name.get((id(current), name), ())
            visible = [s for s in candidates if s.declaration_end <= offset]
            if visible:
                return max(visible, key=lambda s: s.token.start)
            current = current.parent
        return None

    # Curly depth keeps table keys protected while allowing ordinary assignment LHSs.
    brace_stack: list[int] = []
    for idx, token in enumerate(sig):
        if token.value == "}":
            if brace_stack:
                brace_stack.pop()
            continue
        if token.kind != "IDENT" or token.start in declared:
            if token.value == "{":
                brace_stack.append(idx)
            continue
        if token.start in type_offsets:
            if token.start in typeof_offsets and not (idx and sig[idx - 1].value in MEMBER_PREVIOUS):
                protected_symbol = resolve(token.value, token.start)
                if protected_symbol:
                    protected_symbol.protected_by_type = True
            continue
        if idx > 0 and sig[idx - 1].value in MEMBER_PREVIOUS | {"::"}:
            continue
        if _is_table_key(sig, idx, len(brace_stack)):
            continue
        # Identifiers in `typeof(...)` within a type annotation are protected above.
        resolved = resolve(token.value, token.start)
        if resolved is not None:
            resolved.references.append(token)
            refs[token.start] = resolved
        if token.value == "{":
            brace_stack.append(idx)

    return Analysis(source, tokens, root, symbols, warnings, [], type_offsets, refs)
