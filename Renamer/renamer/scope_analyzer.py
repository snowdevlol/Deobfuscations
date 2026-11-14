"""Resolve identifier references to lexical declarations conservatively."""
from __future__ import annotations
from .lexer import LexError, tokenize
from .model import Analysis, Scope, Symbol, Token
from .parser import BLOCK_STARTS, StructuralParser

MEMBER_PREVIOUS = {".", ":", "?."}
ASSIGNMENT_OPERATORS = {"=", "+=", "-=", "*=", "/=", "..=", "%=", "^="}
VALUE_OPERATORS = {"+", "-", "*", "/", "%", "^", "..", "//", "==", "~=", "<", ">", "<=", ">=", "and", "or", "not", "#", "+=", "-=", "*=", "/=", "..=", "%=", "^="}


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


def _assignment_use(tokens: list[Token], idx: int) -> tuple[bool, bool]:
    """Return (is_write, also_read) for a token in a simple assignment LHS."""
    if idx + 1 < len(tokens) and tokens[idx + 1].value in ASSIGNMENT_OPERATORS:
        operator = tokens[idx + 1].value
        return True, operator != "="
    j = idx + 1
    while j < len(tokens):
        token = tokens[j]
        if token.value == "=":
            return True, False
        if token.value == "," or token.kind == "IDENT":
            j += 1
            continue
        # Member/index access means the identifier is the value being mutated,
        # not the binding on the left-hand side.
        if token.value in {".", ":", "?.", "[", "]", "(", ")", "+", "-", "*", "/", "==", "~=", "<", ">", "then", "do", ";"}:
            return False, False
        if j > idx + 1 and token.line > tokens[j - 1].line:
            return False, False
        return False, False
    return False, False


def _assignment_operator(tokens: list[Token], idx: int) -> int | None:
    """Find the assignment operator belonging to an identifier write."""
    if idx + 1 < len(tokens) and tokens[idx + 1].value in ASSIGNMENT_OPERATORS:
        return idx + 1
    for j in range(idx + 1, len(tokens)):
        value = tokens[j].value
        if value in ASSIGNMENT_OPERATORS:
            return j
        if value in {".", ":", "?.", "[", "(", ")", ";", "then", "do"}:
            return None
        if tokens[j].line > tokens[idx].line and value != ",":
            return None
    return None


def _assignment_rhs(tokens: list[Token], operator: int) -> list[Token]:
    """Return one conservative RHS expression, stopping at a new statement."""
    start = operator + 1
    if start >= len(tokens):
        return []
    depth = 0
    end = start
    while end < len(tokens):
        token = tokens[end]
        value = token.value
        if value in {"(", "{", "["}:
            depth += 1
        elif value in {")", "}", "]"} and depth:
            depth -= 1
        elif depth == 0 and value in {";", "until", "else", "elseif", "end", "return"}:
            break
        elif depth == 0 and end > start and token.line > tokens[end - 1].line:
            previous = tokens[end - 1]
            begins_statement = token.kind == "IDENT" or value in BLOCK_STARTS
            previous_can_end = previous.kind in {"IDENT", "NUMBER", "STRING"} or previous.value in {
                ")", "]", "}", "true", "false", "nil"
            }
            if begins_statement and previous_can_end:
                break
        end += 1
    return tokens[start:end]


def _split_rhs_values(tokens: list[Token]) -> list[list[Token]]:
    parts: list[list[Token]] = []
    start = 0
    depth = 0
    for index, token in enumerate(tokens):
        if token.value in {"(", "{", "["}:
            depth += 1
        elif token.value in {")", "}", "]"} and depth:
            depth -= 1
        elif token.value == "," and depth == 0:
            parts.append(tokens[start:index])
            start = index + 1
    if start < len(tokens) or not parts:
        parts.append(tokens[start:])
    return parts


def _record_subsequent_assignments(sig: list[Token], symbols: list[Symbol], refs: dict[int, Symbol]) -> None:
    """Attach RHS expressions to writes that are not local declarations.

    This is deliberately a bounded token pass. It records evidence only; it never
    evaluates calls, follows URLs, or attempts to execute Lua/Luau.
    """
    seen_operators: set[int] = set()
    for index, token in enumerate(sig):
        symbol = refs.get(token.start)
        if symbol is None:
            continue
        is_write, _ = _assignment_use(sig, index)
        if not is_write:
            continue
        operator = _assignment_operator(sig, index)
        if operator is None or operator in seen_operators:
            continue
        seen_operators.add(operator)
        lhs: list[Symbol] = []
        cursor = operator - 1
        while cursor >= 0:
            current = sig[cursor]
            if current.kind == "IDENT":
                resolved = refs.get(current.start)
                if resolved is not None:
                    lhs.append(resolved)
                cursor -= 1
                if cursor >= 0 and sig[cursor].value == ",":
                    cursor -= 1
                    continue
            break
        lhs.reverse()
        if not lhs:
            lhs = [symbol]
        rhs_values = _split_rhs_values(_assignment_rhs(sig, operator))
        for value_index, target in enumerate(lhs):
            rhs = rhs_values[value_index] if value_index < len(rhs_values) else (rhs_values[0] if len(rhs_values) == 1 else [])
            if rhs and rhs not in target.assignment_tokens:
                target.assignment_tokens.append(rhs)
                target.assignment_value_indices.append(value_index)


def _crosses_function_boundary(root: Scope, symbol: Symbol, offset: int) -> bool:
    current: Scope | None = _deepest_scope(root, offset)
    crossed = False
    while current is not None and current is not symbol.scope:
        if current.label == "function":
            crossed = True
        current = current.parent
    return crossed


def analyze(source: str) -> Analysis:
    tokens = tokenize(source)
    parser = StructuralParser(tokens, len(source))
    root, symbols, type_offsets, warnings, type_aliases = parser.parse()
    sig = [t for t in tokens if t.kind not in {"COMMENT", "TEMPLATE_TEXT"}]
    type_offsets = _cast_type_offsets(sig, type_offsets)
    typeof_offsets = _typeof_argument_offsets(sig) & type_offsets
    declared = {s.token.start for s in symbols}
    by_name: dict[tuple[int, str], list[Symbol]] = {}
    for symbol in symbols:
        by_name.setdefault((id(symbol.scope), symbol.original_name), []).append(symbol)
    refs: dict[int, Symbol] = {}
    return_offsets = {
        token.start
        for function in symbols
        for expression in function.return_expressions
        for token in expression
    }
    for symbol in symbols:
        if symbol.has_initializer:
            symbol.write_count = 1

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
            is_write, also_read = _assignment_use(sig, idx)
            if is_write:
                resolved.write_count += 1
                if idx + 2 < len(sig) and sig[idx + 1].value in {"+=", "-="} and sig[idx + 2].value == "1":
                    resolved.update_by_one = True
            if not is_write or also_read:
                resolved.read_count += 1
            if token.start in return_offsets:
                resolved.returned = True
            if _crosses_function_boundary(root, resolved, token.start):
                resolved.captured = True
                if is_write:
                    resolved.mutated_in_closure = True
            if idx + 2 < len(sig) and sig[idx + 1].value in MEMBER_PREVIOUS and sig[idx + 2].kind == "IDENT":
                resolved.usage_properties.add(sig[idx + 2].value)
            for adjacent in (idx - 1, idx + 1):
                if 0 <= adjacent < len(sig) and sig[adjacent].value in VALUE_OPERATORS:
                    resolved.operator_uses.add(sig[adjacent].value)
        if token.value == "{":
            brace_stack.append(idx)

    _record_subsequent_assignments(sig, symbols, refs)
    return Analysis(source, tokens, root, symbols, warnings, [], type_offsets, refs, type_aliases)
