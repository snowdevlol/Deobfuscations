#!/usr/bin/env python3
"""Conservative, static cleanup of Lua partial lifts; never executes input.

An unresolved handler, resolver, capture, or pack is not evidence of a no-op.
No pass removes the lifter's execution barrier or fabricates those semantics.
"""
import argparse
import math
import operator
from pathlib import Path

from luaparser import astnodes as N
from exfuscator import Unsupported, _cli_budget, _parse, _range, _walk

MAX_OUTPUT = 8 * 1024 * 1024
KEYWORDS = frozenset('and break do else elseif end false for function goto if in local nil not or repeat return then true until while'.split())


def _apply(source, edits):
    # Refuse overlapping edits rather than guessing how to combine them.
    edits.sort()
    if any(edits[i][1] > edits[i + 1][0] for i in range(len(edits) - 1)):
        raise Unsupported('overlapping cleanup edits')
    parts, cursor = [], 0
    for start, end, replacement in edits:
        parts.extend((source[cursor:start], replacement))
        cursor = end
    parts.append(source[cursor:])
    return ''.join(parts)


def strip_lifter_noise(source, tree, report):
    # DECOY is a canonical opcode name, not a proof that its handler is inert.
    # The top-level execution barrier and all unknown operations must remain.
    return source


def _literal_condition(node):
    if isinstance(node, N.TrueExpr): return True
    if isinstance(node, N.FalseExpr): return False
    ops = {N.EqToOp: operator.eq, N.NotEqToOp: operator.ne,
           N.LessThanOp: operator.lt, N.LessOrEqThanOp: operator.le,
           N.GreaterThanOp: operator.gt, N.GreaterOrEqThanOp: operator.ge}
    fn = ops.get(type(node))
    if not fn or not isinstance(node.left, N.Number) or not isinstance(node.right, N.Number):
        return None
    left, right = node.left.n, node.right.n
    # Lua 5.2 numeric values are doubles. Limit large integer literals to
    # avoid differences in parsing/rounding between Python and Lua versions.
    if not all(isinstance(x, (int, float)) and abs(x) <= 2**53 and math.isfinite(x)
               for x in (left, right)):
        return None
    return fn(float(left), float(right))


def remove_opaque_predicates(source, tree, report):
    """Simplify only literal conditions with a single goto and no else."""
    edits = []
    for node in _walk(tree):
        if not isinstance(node, N.If) or node.orelse is not None: continue
        value = _literal_condition(node.test)
        if value is None or len(node.body.body) != 1 or not isinstance(node.body.body[0], N.Goto): continue
        label = node.body.body[0].label.id
        if not label.startswith('pc_') or not label[3:].isdigit(): continue
        pos = _range(node, source)
        # Do not discard user or UNRESOLVED comments embedded in the region.
        if pos is None or '--' in source[pos[0]:pos[1]]: continue
        edits.append((*pos, f'goto {label}' if value else 'do end'))
    report['opaque_predicates_removed'] += len(edits)
    return _apply(source, edits)


def resolve_placeholders(source, tree, report):
    # Placeholders do not identify a host environment, pack representation or
    # upvalue lifetime. Leave each explicit rather than silently approximating.
    return source


def unflatten_control_flow(source, tree, report):
    """Eliminate jumps immediately followed by their label in the same block."""
    edits = []
    for block in _walk(tree):
        if not isinstance(block, N.Block): continue
        for first, second in zip(block.body, block.body[1:]):
            if not isinstance(first, N.Goto) or not isinstance(second, N.Label): continue
            if first.label.id != second.id.id: continue
            pos = _range(first, source)
            if pos is not None:
                edits.append((*pos, ''))
    report['fallthrough_gotos_removed'] += len(edits)
    return _apply(source, edits)


def clean_expressions(source, tree, report):
    """Change only literal identifier-style string keys to Lua dot notation."""
    edits = []
    for node in _walk(tree):
        if not isinstance(node, N.Index) or node.notation != N.IndexNotation.SQUARE:
            continue
        if not isinstance(node.idx, N.String): continue
        pos = _range(node.idx, source)
        if pos is None: continue
        a, b = pos
        raw = source[a:b]
        if a == 0 or b >= len(source) or source[a - 1] != '[' or source[b] != ']': continue
        if len(raw) < 3 or raw[0] not in ('"', "'") or raw[-1] != raw[0]: continue
        name = raw[1:-1]
        if (not name.isascii() or not name.isidentifier() or name in KEYWORDS): continue
        edits.append((a - 1, b + 1, '.' + name))
    report['dot_fields'] += len(edits)
    return _apply(source, edits)


def rename_and_format(source, tree, report):
    # Source names and lexical lifetimes cannot be inferred from rN names.
    # Keep text and comments unchanged instead of inventing names or scopes.
    return source


PASSES = (('decoy', strip_lifter_noise), ('opaque', remove_opaque_predicates),
          ('resolve', resolve_placeholders), ('unflatten', unflatten_control_flow),
          ('expressions', clean_expressions), ('format', rename_and_format))


def _checked_parse(source):
    try:
        return _parse(source)
    except (TimeoutError, MemoryError, RecursionError):
        raise
    except Exception as exc:
        raise Unsupported('invalid Lua syntax in cleanup') from exc


def cleanup(source, disabled=()):
    if not isinstance(source, str) or '\0' in source or len(source.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('invalid or oversized partial lift')
    disabled = frozenset(disabled)
    if disabled - {name for name, _ in PASSES}:
        raise ValueError('unknown cleanup pass')
    report = dict(decoys_removed=0, opaque_predicates_removed=0,
                  flattened_blocks_removed=0, fallthrough_gotos_removed=0, dot_fields=0)
    tree = _checked_parse(source)
    for name, transform in PASSES:
        if name in disabled: continue
        result = transform(source, tree, report)
        if result != source:
            if len(result.encode('utf8')) > MAX_OUTPUT: raise Unsupported('output size limit')
            tree = _checked_parse(result)
            source = result
    return source, report


def add_options(parser):
    for name, _ in PASSES:
        parser.add_argument('--no-' + name, action='store_true', help='disable ' + name + ' cleanup pass')
    parser.add_argument('--report', action='store_true', help='print cleanup counts to stderr')


def disabled_options(args):
    return {name for name, _ in PASSES if getattr(args, 'no_' + name)}


def report_text(report):
    return ('Cleanup: decoys removed={decoys_removed}, opaque predicates removed={opaque_predicates_removed}, '
            'flattened blocks removed={flattened_blocks_removed}, redundant gotos removed={fallthrough_gotos_removed}, '
            'dot fields={dot_fields}. Verification: not run; input is untrusted.').format(**report)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static, conservative cleanup of a partial Lua lift; never runs Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    add_options(parser)
    args = parser.parse_args(argv)
    try:
        if args.output.suffix.lower() != '.lua' or args.input.resolve() == args.output.resolve():
            raise Unsupported('input and .lua output must be different')
        if args.input.stat().st_size > MAX_OUTPUT: raise Unsupported('input size limit')
        with _cli_budget():
            output, report = cleanup(args.input.read_text(encoding='utf8'), disabled_options(args))
            with args.output.open('x', encoding='utf8', newline='\n') as f:
                f.write(output)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Cleanup failed: {exc}\n')
    if args.report:
        import sys
        print(report_text(report), file=sys.stderr)


if __name__ == '__main__':
    main()
