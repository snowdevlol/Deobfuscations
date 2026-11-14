"""Local semantic naming hints; names are proposals, never claims of originals."""
from __future__ import annotations
from . import roblox_api
from .dataflow import _service_literal, property_after
from .model import Analysis, Symbol


def _base_symbol(analysis: Analysis, symbol: Symbol) -> Symbol | None:
    ts = symbol.initial_tokens
    prop_idx = None
    for i in range(len(ts) - 1, 0, -1):
        if ts[i - 1].value in {".", ":", "?."} and ts[i].kind == "IDENT":
            prop_idx = i
            break
    if prop_idx is None:
        return None
    for t in reversed(ts[:prop_idx - 1]):
        found = analysis.reference_tokens.get(t.start)
        if found:
            return found
    return None


def _capitalize_identifier(value: str) -> str:
    if not value:
        return value
    return value[0].upper() + value[1:]


def _is_obfuscated(name: str) -> bool:
    if name.startswith(("L", "A")) and "_" in name:
        left, right = name[1:].split("_", 1)
        return bool(left and right and left.isdigit() and right.isdigit())
    if name.startswith("var_"):
        return name[4:].isdigit()
    return name.startswith("v") and name[1:].isdigit()


def propose_name(analysis: Analysis, symbol: Symbol, ordinal: int) -> str:
    ts = symbol.initial_tokens
    service = _service_literal(ts)
    if service in roblox_api.SERVICE_NAMES:
        return roblox_api.SERVICE_NAMES[service]
    prop = property_after(ts)
    base = _base_symbol(analysis, symbol)
    if prop:
        if prop == "Name" and base:
            prefix = base.suggested_name or base.original_name
            if prefix.startswith("LocalPlayer") or prefix == "Player":
                return "PlayerName"
            if prefix == "Character":
                return "CharacterName"
            if prefix.endswith("Player"):
                return prefix + "Name"
        # Keep API-derived field names descriptive but avoid inventing semantics.
        return _capitalize_identifier(prop) if prop not in {"new", "Connect", "WaitForChild"} else "UnknownVariable"
    if len(ts) == 1 and ts[0].kind == "IDENT":
        source = analysis.reference_tokens.get(ts[0].start)
        if source and source.suggested_name:
            return source.suggested_name
    if ts and ts[0].value in roblox_api.ROOTS:
        return _capitalize_identifier(ts[0].value)
    return f"UnknownVariable{ordinal}"


def assign_semantic_names(analysis: Analysis, rename_all: bool = False) -> None:
    ordinal = 1
    # Declaration order allows a simple source chain to reuse an earlier proposal.
    for symbol in sorted(analysis.symbols, key=lambda item: item.token.start):
        symbol.suggested_name = propose_name(analysis, symbol, ordinal)
        if (rename_all or _is_obfuscated(symbol.original_name)) and not symbol.protected_by_type:
            ordinal += 1
