#!/usr/bin/env python3
"""Conservative static ExFuscator Lua normalizer, not an ExVM decompiler.

It never evaluates Lua. Output retains the VM, guards and effects. The marker
is a heuristic, not authentication or proof of a particular ExVM version.
"""
from __future__ import annotations

import argparse
import contextlib
from dataclasses import dataclass
import importlib.util
from pathlib import Path
import sys

from luaparser import ast, astnodes as N

MAX_INPUT = 1024 * 1024
MAX_NODES = 250_000
MAX_EXPRESSION_DEPTH = 32
LIMIT = 2 ** 31 - 1
BANNER = ('-- PARTIAL STATIC NORMALIZATION; NOT RECOVERED SOURCE.\n'
          '-- UNRESOLVED: ExVM bytecode, handlers, control flow, encryption, and runtime environment.\n'
          '-- Original VM and guards remain; this is not a verified equivalent or a decompiler result.\n')


class Unsupported(ValueError):
    pass


@dataclass(frozen=True)
class Result:
    source: str
    strings: int
    expressions: int


_FAST_PARSER = None
_FAST_PARSER_TRIED = False


def _fast_parser():
    """Load the optional repository parser once.

    Re-executing the module on every call rebuilt the ANTLR parser state and
    dominated analysis time on large wrappers (one 140 KB fixture spent ~12 s
    of a 16 s run just re-importing). Loading it once keeps the same grammar
    fallback while removing that repeated cost.
    """
    global _FAST_PARSER, _FAST_PARSER_TRIED
    if _FAST_PARSER_TRIED:
        return _FAST_PARSER
    _FAST_PARSER_TRIED = True
    optional = Path(__file__).resolve().parent.parent / 'GoofyScrator' / 'lua_parse.py'
    if optional.is_file():
        try:
            spec = importlib.util.spec_from_file_location('_exfuscator_fast_lua_parser', optional)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            _FAST_PARSER = module
        except Exception:  # optional accelerator; luaparser remains authoritative
            _FAST_PARSER = None
    return _FAST_PARSER


def _parse(text):
    # The optional repository parser avoids pathological upstream lookahead.
    # When the separate Goofy directory is not present, luaparser works alone.
    module = _fast_parser()
    if module is not None:
        return module.parse(text)
    return ast.parse(text)


def _walk(root):
    stack = [root]
    count = 0
    while stack:
        value = stack.pop()
        if isinstance(value, N.Node):
            count += 1
            if count > MAX_NODES:
                raise Unsupported('AST node limit')
            yield value
            for key, child in vars(value).items():
                if not key.startswith('_') and key not in ('comments',):
                    stack.append(child)
        elif isinstance(value, (tuple, list)):
            stack.extend(reversed(value))


def _range(node, text):
    first, last = node.first_token, node.last_token
    if first is None or last is None:
        return None
    start, end = first.start, last.stop + 1
    if not isinstance(start, int) or not isinstance(end, int) or not 0 <= start < end <= len(text):
        return None
    return start, end


def _decode_printable_string(literal):
    """Decode only simple ASCII and decimal escapes, independent of parser bytes."""
    if (len(literal) < 2 or literal[0] not in ('"', "'") or literal[-1] != literal[0]
            or len(literal) > 2048):
        return None
    quote = literal[0]
    out = bytearray()
    escaped = False
    i = 1
    while i < len(literal) - 1:
        char = literal[i]
        i += 1
        if char == '\\':
            escaped = True
            if i >= len(literal) - 1:
                return None
            char = literal[i]
            if '0' <= char <= '9':
                begin = i
                while i < len(literal) - 1 and i < begin + 3 and '0' <= literal[i] <= '9':
                    i += 1
                value = int(literal[begin:i])
                if value > 255:
                    return None
            elif char in ('\\', '"', "'"):
                value = ord(char)
                i += 1
            else:
                return None
        else:
            if char == quote:
                return None
            value = ord(char)
        if not 32 <= value <= 126:
            return None
        out.append(value)
    if not escaped:
        return None
    return bytes(out)


def _quote_printable(value):
    return '"' + ''.join('\\"' if b == 34 else '\\\\' if b == 92 else chr(b) for b in value) + '"'


def _integer(node, depth=0):
    if depth > MAX_EXPRESSION_DEPTH:
        return None
    if isinstance(node, N.Number):
        n = node.n
        return n if isinstance(n, int) and not isinstance(n, bool) and -LIMIT <= n <= LIMIT else None
    if isinstance(node, N.UMinusOp):
        x = _integer(node.operand, depth + 1)
        return None if x is None else -x
    if type(node) not in (N.AddOp, N.SubOp, N.MultOp):
        return None
    left, right = _integer(node.left, depth + 1), _integer(node.right, depth + 1)
    if left is None or right is None:
        return None
    if isinstance(node, N.AddOp):
        value = left + right
    elif isinstance(node, N.SubOp):
        value = left - right
    else:
        value = left * right
    return value if -LIMIT <= value <= LIMIT else None


def _break_semicolons(text):
    """Add whitespace only after semicolon tokens, never within literals/comments."""
    from antlr4 import InputStream, Token
    from luaparser.parser.LuaLexer import LuaLexer
    lexer = LuaLexer(InputStream(text))
    offsets = []
    while True:
        token = lexer.nextToken()
        if token.type == Token.EOF:
            break
        if token.text == ';' and token.start >= 0 and token.stop + 1 < len(text):
            if text[token.stop + 1] not in ('\r', '\n'):
                offsets.append(token.stop + 1)
        if len(offsets) > MAX_NODES:
            raise Unsupported('formatting limit')
    chunks, previous = [], 0
    for offset in offsets:
        chunks.extend((text[previous:offset], '\n'))
        previous = offset
    chunks.append(text[previous:])
    return ''.join(chunks)


def normalize(text, *, require_marker=True):
    """Normalize a limited set of pure literals, leaving all other Lua intact."""
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_INPUT or '\0' in text:
        raise Unsupported('invalid input size or encoding')
    try:
        tree = _parse(text)
    except Exception as exc:
        raise Unsupported('input is not supported Lua syntax') from exc
    nodes = list(_walk(tree))
    # Advisory identification only. A marker can be forged and is not a proof
    # that this file is genuine, safe, or supported by a VM decompiler.
    found = False
    candidates = []
    for node in nodes:
        span = _range(node, text)
        if span is None:
            continue
        start, end = span
        original = text[start:end]
        if isinstance(node, N.String):
            decoded = _decode_printable_string(original)
            # Marker can be a normal quoted literal too.
            if decoded == b'EXF1' or original in ('"EXF1"', "'EXF1'"):
                found = True
            if decoded is not None:
                replacement = _quote_printable(decoded)
                if len(replacement) < len(original):
                    candidates.append((start, end, replacement, 'string'))
        elif isinstance(node, (N.AddOp, N.SubOp, N.MultOp, N.UMinusOp)):
            number = _integer(node)
            if number is not None and '--' not in original:
                replacement = '(' + str(number) + ')'
                if len(replacement) < len(original):
                    candidates.append((start, end, replacement, 'expression'))
    if require_marker and not found:
        raise Unsupported('no ExFuscator marker; input not recognized')
    # Prefer the widest pure expression. Never apply overlapping source edits.
    candidates.sort(key=lambda item: (item[0], -(item[1] - item[0])))
    chosen = []
    end = -1
    for candidate in candidates:
        if candidate[0] >= end:
            chosen.append(candidate)
            end = candidate[1]
    chunks = []
    end = 0
    for start, stop, replacement, kind in chosen:
        chunks.extend((text[end:start], replacement))
        end = stop
    chunks.append(text[end:])
    source = BANNER + _break_semicolons(''.join(chunks))
    try:
        _parse(source)  # Syntax check only: no load, eval, or Lua execution.
    except Exception as exc:
        raise Unsupported('could not validate normalized Lua syntax') from exc
    return Result(source, sum(x[3] == 'string' for x in chosen),
                  sum(x[3] == 'expression' for x in chosen))


@contextlib.contextmanager
def _cli_budget():
    """Best-effort CPU-time and address-space cap on supported Unix hosts.

    These limits do not make the parser a security sandbox.
    """
    try:
        import resource
        import signal
    except ImportError:
        yield
        return
    old_soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    cap = 768 * 1024 * 1024
    if hard != resource.RLIM_INFINITY:
        cap = min(cap, hard)
    if old_soft != resource.RLIM_INFINITY:
        cap = min(cap, old_soft)
    resource.setrlimit(resource.RLIMIT_AS, (cap, hard))
    def timed_out(_signal, _frame):
        raise TimeoutError('analysis time limit')
    previous = signal.signal(signal.SIGALRM, timed_out)
    signal.alarm(90)
    try:
        yield
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, previous)
        resource.setrlimit(resource.RLIMIT_AS, (old_soft, hard))


def main(argv=None):
    parser = argparse.ArgumentParser(description='Partial static ExFuscator Lua normalization, not VM recovery.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        if args.output.suffix.lower() not in ('.lua', '.luau'):
            raise Unsupported('output must end in .lua or .luau')
        if args.input.resolve() == args.output.resolve():
            raise Unsupported('input and output must differ')
        if args.input.stat().st_size > MAX_INPUT:
            raise Unsupported('input size limit')
        with _cli_budget():
            text = args.input.read_bytes().decode('utf8')
            result = normalize(text)
            with args.output.open('x', encoding='utf8', newline='\n') as output:
                output.write(result.source)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Analysis failed: {exc}\n')
    print(f'Partial Lua written: {result.strings} string literals and {result.expressions} arithmetic expressions normalized.')
    print('UNRESOLVED: ExVM and program source have not been recovered. Do not treat this as deobfuscated source.')


if __name__ == '__main__':
    main()
