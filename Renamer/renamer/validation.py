"""Static validation for source-preserving Lua/Luau transformations.

This module never executes input. It checks lexical balance, parser diagnostics,
    and that every applied rename still has the expected number of identifier
    occurrences in the transformed source. It is intentionally conservative:
    uncertainty is reported, not guessed.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from .lexer import LexError, tokenize
from .scope_analyzer import analyze

@dataclass
class ValidationReport:
    valid: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _delimiter_errors(tokens) -> list[str]:
    pairs = {")": "(", "]": "[", "}": "{",
    }
    stack: list[tuple[str, int]] = []
    errors: list[str] = []
    for token in tokens:
        if token.kind in {"COMMENT", "STRING", "TEMPLATE_TEXT"}:
            continue
        if token.value in {"(", "[", "{"}:
            stack.append((token.value, token.line))
        elif token.value in pairs:
            if not stack or stack[-1][0] != pairs[token.value]:
                errors.append(f"unmatched '{token.value}' near line {token.line}")
            else:
                stack.pop()
    for opener, line in reversed(stack):
        errors.append(f"unclosed '{opener}' opened near line {line}")
    return errors


def validate_source(source: str) -> ValidationReport:
    try:
        tokens = tokenize(source)
    except LexError as exc:
        return ValidationReport(False, [f"lexical error: {exc}"])
    errors = _delimiter_errors(tokens)
    try:
        analysis = analyze(source)
    except Exception as exc:
        errors.append(f"structural analysis failed: {exc}")
        return ValidationReport(False, errors)
    errors.extend(analysis.parser_errors)
    warnings = list(analysis.warnings)
    # Parser warnings are safe diagnostics, but an incomplete function/block is
    # unsafe to emit as a successful reconstruction.
    unsafe_markers = ("no matching 'end'", "expected ')", "unterminated")
    errors.extend(w for w in warnings if any(marker in w for marker in unsafe_markers))
    return ValidationReport(not errors, errors, warnings)


def validate_transformation(original: str, transformed: str, renamed_offsets: int = 0,
                            *, renames: dict[int, str] | None = None) -> ValidationReport:
    before = validate_source(original)
    if not before.valid:
        return ValidationReport(False, ["input is not safely parseable"] + before.errors, before.warnings)
    after = validate_source(transformed)
    if not after.valid:
        return ValidationReport(False, ["transformed source failed validation"] + after.errors, after.warnings)
    if renamed_offsets and not transformed:
        return ValidationReport(False, ["transformed source is empty"], after.warnings)
    if renamed_offsets:
        # SourceWriter edits only identifier tokens. Recount the emitted names
        # to catch truncated or partially applied edits before writing output.
        original_tokens = tokenize(original)
        transformed_tokens = tokenize(transformed)
        # The caller supplies only the count, so compare total identifier-token
        # cardinality; a source-preserving rename must not add/remove tokens.
        if sum(token.kind == "IDENT" for token in original_tokens) != sum(
            token.kind == "IDENT" for token in transformed_tokens
        ):
            return ValidationReport(False, ["identifier token count changed during rename"], after.warnings)
    if renames is not None:
        # Check every lexical token, not just the identifier count. Only the
        # explicitly approved identifier edits may differ; comments, strings,
        # calls and punctuation must be byte-for-byte unchanged as tokens.
        before_analysis = analyze(original)
        after_analysis = analyze(transformed)
        old_tokens, new_tokens = before_analysis.tokens, after_analysis.tokens
        if len(old_tokens) != len(new_tokens):
            return ValidationReport(False, ["token count changed during rename"], after.warnings)
        old_index = {token.start: i for i, token in enumerate(old_tokens)}
        new_index = {token.start: i for i, token in enumerate(new_tokens)}
        if any(start not in old_index or old_tokens[old_index[start]].kind != "IDENT" for start in renames):
            return ValidationReport(False, ["rename target is not an identifier"], after.warnings)
        for old, new in zip(old_tokens, new_tokens):
            expected = renames.get(old.start, old.value)
            if old.kind != new.kind or expected != new.value:
                return ValidationReport(False, ["unexpected token change during rename"], after.warnings)
        # Compare resolved bindings by declaration-token position rather than
        # name or byte offset. This catches dangling/captured locals when the
        # lightweight analyzer can resolve them; it is not a full Luau proof.
        def binding_map(analysis, index):
            result = {}
            for offset, symbol in analysis.reference_tokens.items():
                if offset in index and symbol.token.start in index:
                    result[index[offset]] = index[symbol.token.start]
            return result
        if binding_map(before_analysis, old_index) != binding_map(after_analysis, new_index):
            return ValidationReport(False, ["local binding changed during rename"], after.warnings)
    return after
