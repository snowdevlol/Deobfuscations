"""Bounded static type and value-flow hints for Lua/Luau symbols.

This module never executes source. It uses the structural parser's binding map,
annotations, aliases, and function return summaries to attach conservative facts.
"""
from __future__ import annotations

from .model import Analysis, Symbol, Token
from . import roblox_api


_BUILTIN_TYPES = {
    "string": "String", "number": "Number", "boolean": "Boolean",
    "nil": "Nil", "any": "Unknown", "unknown": "Unknown",
    "thread": "Thread", "function": "Function",
}
_ROBLOX_TYPES = {
    "Player": "RobloxPlayer", "Instance": "RobloxInstance",
    "Model": "RobloxInstance", "BasePart": "RobloxInstance",
    "Part": "RobloxInstance", "Humanoid": "RobloxInstance",
    "Folder": "RobloxInstance", "Tool": "RobloxInstance",
    "Vector3": "Vector3", "Vector2": "Vector2", "CFrame": "CFrame",
    "Color3": "Color3", "UDim2": "UDim2", "Enum": "Enum",
}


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


def _split_type_parts(tokens: list[str]) -> list[list[str]]:
    parts: list[list[str]] = []
    current: list[str] = []
    stack: list[str] = []
    pairs = {"<": ">", "(": ")", "{": "}", "[": "]"}
    for value in tokens:
        if value == "," and not stack:
            parts.append(current)
            current = []
        else:
            current.append(value)
            if value in pairs:
                stack.append(pairs[value])
            elif stack and value == stack[-1]:
                stack.pop()
    if current or not parts:
        parts.append(current)
    return parts


def _type_arguments(tokens: list[str]) -> list[list[str]]:
    try:
        start = tokens.index("<") + 1
    except ValueError:
        return []
    depth = 0
    body: list[str] = []
    for value in tokens[start:]:
        if value == ">" and depth == 0:
            break
        if value == "<":
            depth += 1
        elif value == ">":
            depth -= 1
        body.append(value)
    return _split_type_parts(body)


def _resolve_type(analysis: Analysis, type_tokens: list[str], seen: set[str] | None = None) -> str:
    seen = set() if seen is None else seen
    tokens = [value for value in type_tokens if value not in {"?", "|", "&"}]
    if not tokens:
        return "Unknown"
    if "{" in tokens:
        return "Table"
    if "->" in tokens or "function" in tokens:
        return "Function"
    head = next((value for value in tokens if value not in {"(", ")", "<", ">", "..."}), "")
    if not head:
        return "Unknown"
    if head in _BUILTIN_TYPES:
        return _BUILTIN_TYPES[head]
    if head in _ROBLOX_TYPES:
        return _ROBLOX_TYPES[head]
    alias = analysis.type_aliases.get(head)
    if alias and head not in seen:
        params, body = alias
        args = _type_arguments(tokens)
        substitutions = {param: args[index] for index, param in enumerate(params) if index < len(args)}
        expanded = [sub for value in body for sub in substitutions.get(value, [value])]
        if expanded == body and head not in seen:
            # Preserve a named alias as an opaque but useful type instead of guessing its shape.
            if any(value in {"{", "function", "->"} for value in body):
                return _resolve_type(analysis, body, seen | {head})
            if len(body) == 1 and body[0] == head:
                return "Unknown"
        return _resolve_type(analysis, expanded, seen | {head})
    if head in roblox_api.ROOTS:
        return roblox_api.ROOTS[head]
    return "Unknown"


def _split_call_arguments(tokens: list[Token]) -> list[list[Token]]:
    if len(tokens) < 3 or tokens[1].value != "(":
        return []
    depth = 0
    start = 2
    parts: list[list[Token]] = []
    for index in range(2, len(tokens)):
        value = tokens[index].value
        if value == "(" or value == "{" or value == "[":
            depth += 1
        elif value == ")":
            if depth == 0:
                if index > start:
                    parts.append(tokens[start:index])
                break
            depth -= 1
        elif value in {"}", "]"} and depth:
            depth -= 1
        elif value == "," and depth == 0:
            parts.append(tokens[start:index])
            start = index + 1
    return parts


def _infer_expression(analysis: Analysis, tokens: list[Token], seen: set[int] | None = None, return_index: int = 0) -> str:
    if not tokens:
        return "Unknown"
    seen = set() if seen is None else seen
    service = _service_literal(tokens)
    if service in roblox_api.SERVICES:
        return "RobloxService"
    first = tokens[0].value
    if tokens[0].kind in {"STRING", "TEMPLATE_TEXT"}:
        return "String"
    if tokens[0].kind == "NUMBER":
        return "Number"
    if first in {"true", "false"}:
        return "Boolean"
    if first == "nil":
        return "Nil"
    if first == "TEMPLATE_OPEN":
        return "String"
    if first == "{":
        return "Table"
    if first == "function":
        return "Function"
    prop = property_after(tokens)
    if prop in roblox_api.SERVICE_METHODS:
        return "Function"
    if prop in roblox_api.INSTANCE_PROPERTIES:
        return roblox_api.INSTANCE_PROPERTIES[prop]
    if first in roblox_api.ROOTS:
        return roblox_api.ROOTS[first]
    if any(token.value == "new" for token in tokens) and any(token.value == "Instance" for token in tokens):
        return "RobloxInstance"
    if any(token.value in {"WaitForChild", "FindFirstChild", "Clone"} for token in tokens):
        return "RobloxInstance"
    if tokens[0].kind == "IDENT":
        source = analysis.reference_tokens.get(tokens[0].start)
        if source and (source.kind == "local-function" or source.function_like):
            return _function_return_type(analysis, source, tokens, return_index, seen)
        if len(tokens) == 1 and source:
            return source.inferred_type
    return "Unknown"


def _function_return_type(analysis: Analysis, function: Symbol, call_tokens: list[Token], return_index: int, seen: set[int]) -> str:
    marker = id(function)
    if marker in seen:
        return "Unknown"
    seen = seen | {marker}
    if function.return_type:
        return_parts = _split_type_parts(function.return_type.split())
        selected = return_parts[min(return_index, len(return_parts) - 1)] if return_parts else []
        if len(selected) >= 2 and selected[0] == "(" and selected[-1] == ")":
            selected_parts = _split_type_parts(selected[1:-1])
            selected = selected_parts[min(return_index, len(selected_parts) - 1)] if selected_parts else []
        if len(selected) == 1 and selected[0] in function.type_parameters:
            generic = selected[0]
            parameter_index = next((idx for idx, param in enumerate(function.function_parameters) if param.declared_type.split()[:1] == [generic]), None)
            args = _split_call_arguments(call_tokens)
            if parameter_index is not None and parameter_index < len(args):
                return _infer_expression(analysis, args[parameter_index], seen)
        resolved = _resolve_type(analysis, selected)
        if resolved != "Unknown":
            return resolved
    observed: list[str] = []
    for group in function.return_value_groups:
        if return_index < len(group):
            observed.append(_infer_expression(analysis, group[return_index], seen))
    known = {value for value in observed if value != "Unknown"}
    if len(known) == 1:
        return known.pop()
    return "Unknown"


def infer_symbol(analysis: Analysis, symbol: Symbol) -> str:
    declared = _resolve_type(analysis, symbol.declared_type.split()) if symbol.declared_type else "Unknown"
    if declared != "Unknown":
        return declared
    expressions = symbol.assignment_tokens or ([symbol.initial_tokens] if symbol.initial_tokens else [])
    indices = symbol.assignment_value_indices or [symbol.value_index] * len(expressions)
    observed = [
        _infer_expression(analysis, expression, return_index=indices[index] if index < len(indices) else symbol.value_index)
        for index, expression in enumerate(expressions)
        if expression
    ]
    known = {value for value in observed if value != "Unknown"}
    # Unknown evidence is common for external calls. Conflicting known types,
    # however, indicate register reuse and must not acquire a permanent role.
    if len(known) == 1:
        return next(iter(known))
    if len(known) > 1:
        return "Unknown"
    return "Unknown"


def analyze_dataflow(analysis: Analysis) -> None:
    # A small fixed point carries annotations and local aliases across declaration chains.
    for _ in range(max(2, len(analysis.symbols) + 1)):
        changed = False
        for symbol in analysis.symbols:
            expressions = symbol.assignment_tokens or ([symbol.initial_tokens] if symbol.initial_tokens else [])
            indices = symbol.assignment_value_indices or [symbol.value_index] * len(expressions)
            observed = {
                _infer_expression(analysis, expression, return_index=indices[index] if index < len(indices) else symbol.value_index)
                for index, expression in enumerate(expressions) if expression
            }
            known = {value for value in observed if value != "Unknown"}
            symbol.flow_conflicted = len(known) > 1
            inferred = infer_symbol(analysis, symbol)
            if inferred != "Unknown" and inferred != symbol.inferred_type:
                symbol.inferred_type = inferred
                changed = True
        for function in analysis.symbols:
            if function.kind != "local-function" or function.return_type or not function.return_value_groups:
                continue
            inferred_returns = []
            for group in function.return_value_groups:
                inferred_returns.append([_infer_expression(analysis, expression) for expression in group])
            if inferred_returns:
                first_types = {group[0] for group in inferred_returns if group and group[0] != "Unknown"}
                if len(first_types) == 1:
                    function.inferred_type = "Function"
        if not changed:
            break
