"""Bounded static hints for definitions, uses, aliases and common initial values."""
from __future__ import annotations
from .model import Analysis, Symbol, Token
from . import roblox_api


def _service_literal(tokens: list[Token]) -> str | None:
    for i, token in enumerate(tokens):
        if token.value == "GetService" and i + 2 < len(tokens) and tokens[i + 1].value == "(":
            raw = tokens[i + 2].value
            if len(raw) >= 2 and raw[0] in "'\"" and raw[-1] == raw[0]:
                content = raw[1:-1]
                if "\\" not in content:
                    return content
    return None


def property_after(tokens: list[Token]) -> str | None:
    for i in range(len(tokens) - 1, 0, -1):
        if tokens[i - 1].value in {".", ":", "?."} and tokens[i].kind == "IDENT":
            return tokens[i].value
    return None


def infer_symbol(analysis: Analysis, symbol: Symbol) -> str:
    ts = symbol.initial_tokens
    if not ts:
        return "Unknown"
    service = _service_literal(ts)
    if service in roblox_api.SERVICES:
        return "RobloxService"
    first = ts[0].value
    if first in {"'", '"'}:
        return "String"
    if ts[0].kind == "STRING" or ts[0].kind == "TEMPLATE_TEXT":
        return "String"
    if ts[0].kind == "NUMBER":
        return "Number"
    if first in {"true", "false"}:
        return "Boolean"
    if first == "nil":
        return "Nil"
    if first == "{" or first == "TEMPLATE_OPEN":
        return "Table"
    if first == "function":
        return "Function"
    if first in roblox_api.ROOTS:
        return roblox_api.ROOTS[first]
    prop = property_after(ts)
    if prop in roblox_api.INSTANCE_PROPERTIES:
        return roblox_api.INSTANCE_PROPERTIES[prop]
    if any(t.value == "new" for t in ts) and any(t.value == "Instance" for t in ts):
        return "RobloxInstance"
    if any(t.value in {"WaitForChild", "FindFirstChild", "Clone", "GetService"} for t in ts):
        return "RobloxInstance" if "GetService" not in [t.value for t in ts] else "RobloxService"
    if len(ts) == 1 and ts[0].kind == "IDENT":
        source_symbol = analysis.reference_tokens.get(ts[0].start)
        if source_symbol:
            return source_symbol.inferred_type
    return "Unknown"


def analyze_dataflow(analysis: Analysis) -> None:
    # Repeat for aliases so a simple chain can carry a known type across declarations.
    for _ in range(2):
        for symbol in analysis.symbols:
            inferred = infer_symbol(analysis, symbol)
            if inferred != "Unknown" or symbol.inferred_type == "Unknown":
                symbol.inferred_type = inferred
