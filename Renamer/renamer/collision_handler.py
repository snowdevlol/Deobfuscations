"""Conservative whole-file name collision avoidance."""
from __future__ import annotations
from .model import Analysis, Symbol


def _is_obfuscated(name: str) -> bool:
    if name.startswith(("L", "A")) and "_" in name:
        left, right = name[1:].split("_", 1)
        return bool(left and right and left.isdigit() and right.isdigit())
    if name.startswith("var_"):
        return name[4:].isdigit()
    if name.startswith("v") and name[1:].isdigit():
        return True
    return False


def _is_generic_local(name: str) -> bool:
    return name in {"x", "y", "z", "tmp", "temp", "v"}


def _global_value_names(analysis: Analysis) -> set[str]:
    sig = [t for t in analysis.tokens if t.kind not in {"COMMENT", "TEMPLATE_TEXT"}]
    protected_offsets = analysis.type_token_indices
    names: set[str] = set()
    brace_depth = 0
    for i, token in enumerate(sig):
        if token.value == "}":
            brace_depth = max(0, brace_depth - 1)
            continue
        if token.kind == "IDENT" and token.start not in protected_offsets:
            if i and sig[i - 1].value in {".", ":", "?.", "::"}:
                pass
            elif brace_depth and i + 1 < len(sig) and sig[i + 1].value == "=" and (i == 0 or sig[i - 1].value in {"{", ","}):
                pass
            elif token.start not in analysis.reference_tokens and token.start not in {s.token.start for s in analysis.symbols}:
                # This includes unresolved globals; renaming must not capture them.
                names.add(token.value)
        if token.value == "{":
            brace_depth += 1
    return names


def choose_renames(analysis: Analysis, preserve_names: bool = False,
                   rename_registers: bool = True, rename_all: bool = False) -> dict[int, str]:
    if preserve_names:
        return {}
    symbols = sorted(analysis.symbols, key=lambda item: item.token.start)
    targets: list[Symbol] = []
    for symbol in symbols:
        obfuscated = _is_obfuscated(symbol.original_name)
        eligible = (obfuscated and (rename_registers or rename_all)) or (
            rename_all and symbol.kind == "local" and _is_generic_local(symbol.original_name)
            and symbol.semantic_confidence == "high"
        )
        if eligible and symbol.suggested_name and not symbol.protected_by_type:
            targets.append(symbol)
    target_ids = {id(s) for s in targets}
    reserved = _global_value_names(analysis)
    for symbol in symbols:
        if id(symbol) not in target_ids:
            reserved.add(symbol.original_name)
    result: dict[int, str] = {}
    for symbol in targets:
        base = symbol.suggested_name
        if base == symbol.original_name:
            continue
        candidate = base
        suffix = 2
        while candidate in reserved:
            candidate = f"{base}_{suffix}"
            suffix += 1
        reserved.add(candidate)
        result[symbol.token.start] = candidate
        for ref in symbol.references:
            result[ref.start] = candidate
    return result
