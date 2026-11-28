"""Recover lexical references in native closures embedded in Obscura prototypes."""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "deobf"))
from clean import clean_source, tokenize


def format_function(source: str) -> str:
    try:
        from luaparser import ast
    except ImportError:
        formatted = None
    else:
        try:
            formatted = ast.to_lua_source(ast.parse("return " + source)).strip()
        except ast.SyntaxException:
            formatted = None
    if formatted is None:
        formatted = clean_source("return " + source, use_parser=False, width=1000000).strip()
    if not formatted.startswith("return "):
        raise ValueError("Native closure formatting lost its return expression")
    return formatted[len("return ") :]


def native_function(function: dict, captures: list[str]) -> str:
    """Unwrap an immediate closure factory and preserve captured reads and writes.

    Captures must be lexical binding names. Cell identity operations and capture
    parameter shadowing are rejected because they need a representation of cells.
    """
    source = function["native_lua"]
    if not captures:
        return format_function(source)
    factory = re.match(r"\s*function\s*\(([^)]*)\)\s*return\s+(function\b)", source)
    if factory is None:
        raise ValueError(
            f"Native function {function['id']} has an unsupported capture factory"
        )
    parameters = [name.strip() for name in factory[1].split(",") if name.strip()]
    if len(parameters) != len(captures) or any(
        not re.fullmatch(r"[A-Za-z_]\w*", name) for name in parameters + captures
    ):
        raise ValueError(
            f"Native function {function['id']} has an invalid capture signature"
        )
    tokens = tokenize(source)
    if len(tokens) < 2 or tokens[-1].text != "end" or tokens[-2].text != "end":
        raise ValueError(
            f"Native function {function['id']} has statements after its closure"
        )
    closure = source[factory.start(2) : tokens[-1].start].strip()
    mapping = dict(zip(parameters, captures))
    for name in parameters:
        if re.search(
            r"\b(?:local|for)\s+(?:function\s+)?(?:[A-Za-z_]\w*\s*,\s*)*"
            + re.escape(name)
            + r"\b",
            closure,
        ):
            raise ValueError(
                f"Native function {function['id']} shadows a capture parameter"
            )
    for signature in re.finditer(
        r"\bfunction(?:\s+[A-Za-z_]\w*)?\s*\(([^)]*)\)", closure
    ):
        if set(part.strip() for part in signature[1].split(",")) & set(parameters):
            raise ValueError(
                f"Native function {function['id']} shadows a capture parameter"
            )
    tokens = tokenize(closure)
    output = []
    cursor = 0
    index = 0
    while index < len(tokens):
        token = tokens[index]
        if token.kind != "name" or token.text not in mapping:
            index += 1
            continue
        cell = tokens[index : index + 4]
        if len(cell) != 4 or [item.text for item in cell[1:]] != ["[", "1", "]"]:
            raise ValueError(
                f"Native function {function['id']} uses a capture cell as a value"
            )
        output.extend((closure[cursor : token.start], mapping[token.text]))
        cursor = cell[-1].start + len(cell[-1].text)
        index += 4
    output.append(closure[cursor:])
    return format_function("".join(output))
