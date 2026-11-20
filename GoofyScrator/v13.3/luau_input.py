"""Strict, static lowering of a small Luau syntax subset for the v13 inspector.

Type annotations, type aliases, generics and casts have no runtime value. Luau
binary numbers and digit separators are converted to equivalent Lua literals.
All other Luau constructs remain untouched and must pass the existing strict
Lua parser and exact VM fingerprints. Neither input nor output is executed.
"""
import contextlib
import io
import re
import sys
from pathlib import Path

from inspect_v13 import MAX_AST_NODES, MAX_INPUT, Unsupported

_BINARY = re.compile(rb'0[bB][01]+(?:_[01]+)*\Z')
_DECIMAL = re.compile(rb'(?:[0-9](?:_?[0-9])*(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.[0-9](?:_?[0-9])*)(?:[eE][+-]?[0-9](?:_?[0-9])*)?\Z')
_HEX = re.compile(rb'0[xX](?:[0-9a-fA-F](?:_?[0-9a-fA-F])*(?:\.(?:[0-9a-fA-F](?:_?[0-9a-fA-F])*)?)?|\.[0-9a-fA-F](?:_?[0-9a-fA-F])*)(?:[pP][+-]?[0-9](?:_?[0-9])*)?\Z')


def _lower_number(value):
    if _BINARY.fullmatch(value):
        digits = value[2:].replace(b'_', b'').lstrip(b'0')
        if len(digits) > 53:
            raise Unsupported('binary literal exceeds exact numeric range')
        result = int(digits or b'0', 2)
        return str(result).encode('ascii')
    if b'_' not in value:
        return value
    if not (_DECIMAL.fullmatch(value) or _HEX.fullmatch(value)):
        raise Unsupported('unsupported numeric separator')
    return value.replace(b'_', b'')


def lower_luau(text):
    """Return an equal-length Lua source for a conservative Luau subset.

    Edits use structural parse-tree byte spans, never regex over source. Masked
    spans retain newlines, string bytes, comments and token offsets. A failed
    tree or unsupported construct is rejected by this function or the Lua
    parser. Callers must still verify the original supported VM fingerprints.
    """
    if not isinstance(text, str) or not text.isascii() or len(text) > MAX_INPUT:
        raise Unsupported('unsupported Luau input')
    try:
        from tree_sitter import Language, Parser
        import tree_sitter_luau
        parser = Parser(Language(tree_sitter_luau.language()))
        raw = text.encode('ascii')
        tree = parser.parse(raw)
    except (ImportError, TypeError, ValueError, AttributeError):
        raise Unsupported('Luau structural parser unavailable') from None
    if tree.root_node.has_error:
        raise Unsupported('unsupported Luau syntax')
    out = bytearray(raw)
    count = 0

    def mask(start, end):
        for i in range(start, end):
            if out[i] not in (10, 13):
                out[i] = 32

    def annotations(node):
        children = node.children
        for i, child in enumerate(children):
            if child.type == ':':
                if i + 1 >= len(children) or not children[i + 1].is_named:
                    raise Unsupported('unsupported type annotation')
                mask(child.start_byte, children[i + 1].end_byte)

    pending = [tree.root_node]
    while pending:
        node = pending.pop()
        count += 1
        if count > MAX_AST_NODES:
            raise Unsupported('Luau AST node limit exceeded')
        if node.type == 'type_definition':
            mask(node.start_byte, node.end_byte)
            continue
        if node.type == 'generic_type_list':
            if node.parent is None or node.parent.type not in ('function_declaration', 'function_definition'):
                raise Unsupported('unsupported generic syntax')
            mask(node.start_byte, node.end_byte)
            continue
        if node.type == 'cast_expression':
            # Parentheses preserve single-value adjustment for calls/varargs;
            # do not assume an unparenthesized cast has identical arity.
            if node.parent is None or node.parent.type != 'parenthesized_expression':
                raise Unsupported('unparenthesized type casts are unsupported')
            children = node.children
            op = next((i for i, child in enumerate(children) if child.type == '::'), None)
            if op is None or op == 0 or op + 1 >= len(children) or not children[op + 1].is_named:
                raise Unsupported('unsupported type cast')
            mask(children[op].start_byte, children[op + 1].end_byte)
            pending.extend(children[:op])
            continue
        if node.type in ('variable_list', 'parameter', 'function_declaration', 'function_definition'):
            annotations(node)
            # Do not process masked annotation subtrees as expressions.
            children = node.children
            skip = {i + 1 for i, child in enumerate(children) if child.type == ':'}
            pending.extend(child for i, child in enumerate(children) if i not in skip)
            continue
        if node.type == 'number' and node.is_named:
            original = raw[node.start_byte:node.end_byte]
            lowered = _lower_number(original)
            if len(lowered) > len(original):
                raise Unsupported('numeric lowering changed token width')
            out[node.start_byte:node.end_byte] = lowered + b' ' * (len(original) - len(lowered))
            continue
        pending.extend(node.children)
    return out.decode('ascii')


def parse_source(text):
    """Return normalized text and AST, lowering only after strict Lua fails."""
    if not isinstance(text, str) or not text.isascii() or len(text) > MAX_INPUT:
        raise Unsupported('source must be ASCII and within the input limit')
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from lua_parse import parse
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
        return text, tree
    except Unsupported:
        raise
    except Exception:
        pass
    lowered = lower_luau(text)
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(lowered)
    except Unsupported:
        raise
    except Exception:
        raise Unsupported('Luau construct not supported by static analyzer') from None
    return lowered, tree
