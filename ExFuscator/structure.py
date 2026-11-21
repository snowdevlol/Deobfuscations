#!/usr/bin/env python3
"""Experimental source-structure passes for a separate Lua reading aid.

This is not original source or verified equivalent; never execute unknown input
or output. The existing partial-lift and bot output are not modified.
"""
import argparse
from collections import Counter
from pathlib import Path
import re
import sys

from luaparser import astnodes as N
from cleanup import MAX_OUTPUT, _apply, _checked_parse, _walk_current_function, cleanup, validate_partial_lift
from exfuscator import Unsupported, _cli_budget, _range, _walk

HEADER = ('-- READING AID ONLY; EQUIVALENCE NOT PROVEN.\n'
          '-- Not original source; guards, captures and effects can be unresolved.\n'
          '-- No execution barrier: do not execute unknown input or output.\n')
LIFTER_HEADER = ('-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n'
                 '-- EXF LIFTER REVISION: ')


def _prototype_functions(tree):
    for statement in tree.body.body:
        if (type(statement) is N.Assign and len(statement.targets) == 1
                and len(statement.values) == 1 and isinstance(statement.targets[0], N.Name)
                and re.fullmatch(r'prototype_\d+', statement.targets[0].id)
                and isinstance(statement.values[0], N.AnonymousFunction)):
            yield statement.targets[0].id, statement.values[0]


def fold(source, tree):
    """Fold a single-use local field read into the immediately following multiply.

    Only a local register used once, in the left operand of a numeric-literal
    multiply assigned to a local, is handled. Closures, comments between the
    statements and uncertain bindings prevent the rewrite. This does not model
    debug hooks/local introspection or establish equivalence to the input VM.
    """
    edits = []
    folded = 0
    skipped = 0
    skipped_details = []
    for _, function in _prototype_functions(tree):
        nodes = list(_walk(function))
        names = Counter(node.id for node in nodes if isinstance(node, N.Name))
        nested = any(node is not function and isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction))
                     for node in nodes)
        declarations = Counter()
        positions = {}
        for position, stmt in enumerate(function.body.body):
            if isinstance(stmt, N.LocalAssign):
                for target in stmt.targets:
                    if isinstance(target, N.Name):
                        declarations[target.id] += 1
                        positions[target.id] = position
        params = {arg.id for arg in function.args if isinstance(arg, N.Name)}
        body = function.body.body
        for index, first in enumerate(body[:-1]):
            if (type(first) is not N.Assign or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name)
                    or not re.fullmatch(r'r\d+', first.targets[0].id)
                    or not isinstance(first.values[0], N.Index)
                    or first.values[0].notation != N.IndexNotation.DOT
                    or not isinstance(first.values[0].value, N.Name)
                    or not isinstance(first.values[0].idx, N.Name)):
                continue
            temp = first.targets[0].id
            base = first.values[0].value.id
            second = body[index + 1]
            value = second.values[0] if type(second) is N.Assign and len(second.values) == 1 else None
            if (not isinstance(value, N.MultOp) or not isinstance(value.left, N.Name)
                    or value.left.id != temp or not isinstance(value.right, N.Number)):
                continue
            first_range = _range(first, source)
            value_range = _range(first.values[0], source)
            second_range = _range(second, source)
            use_range = _range(value.left, source)
            valid_dest = (len(second.targets) == 1 and isinstance(second.targets[0], N.Name)
                          and declarations[second.targets[0].id] == 1
                          and positions[second.targets[0].id] < index)
            valid_base = (base in params or (declarations[base] == 1 and positions[base] < index))
            if (nested or names[temp] != 3 or declarations[temp] != 1 or positions[temp] >= index
                    or not valid_base or not valid_dest or not all((first_range, value_range, second_range, use_range))
                    or not re.fullmatch(r'\s*', source[first_range[1]:second_range[0]])
                    or source[use_range[0]:use_range[1]] != temp):
                skipped += 1
                reason = []
                if nested: reason.append('nested closure')
                if names[temp] != 3: reason.append('temporary not single-use')
                if declarations[temp] != 1 or positions.get(temp, index) >= index: reason.append('temporary binding')
                if not valid_base: reason.append('base binding')
                if not valid_dest: reason.append('destination binding')
                if not all((first_range, value_range, second_range, use_range)): reason.append('token range')
                if first_range and second_range and not re.fullmatch(r'\s*', source[first_range[1]:second_range[0]]):
                    reason.append('intervening text')
                if use_range and source[use_range[0]:use_range[1]] != temp: reason.append('ambiguous use')
                line = source.count('\n', 0, first_range[0]) + 1 if first_range else None
                skipped_details.append({'line': line, 'reason': ', '.join(reason) or 'proof prerequisite'})
                continue
            edits.append((first_range[0], first_range[1], ''))
            edits.append((use_range[0], use_range[1], source[value_range[0]:value_range[1]]))
            folded += 1
    return _apply(source, edits), {'folded': folded, 'fold_skipped': skipped, 'fold_skipped_details': skipped_details}


def funcs(source, tree):
    """Name an entry prototype only when its local binding cannot escape.

    A single top-level forward declaration, definition and final direct entry
    call must be its only textual occurrences; this deliberately refuses other
    prototypes, escaped function values, captures and uncertain dependencies.
    Child functions and capture cells are never moved or approximated here.
    """
    statements = tree.body.body
    candidates = list(_prototype_functions(tree))
    stats = {'functions_named': 0, 'functions_skipped': 0, 'functions_skipped_details': []}
    edits = []

    def skip(name, function, reason):
        stats['functions_skipped'] += 1
        location = _range(function, source)
        line = source.count('\n', 0, location[0]) + 1 if location else None
        stats['functions_skipped_details'].append({'prototype': name, 'line': line, 'reason': reason})

    for name, function in candidates:
        # Only the entry is converted for now; no prototype references may be
        # silently re-bound and no other top-level gotos may cross its scope.
        if name != 'prototype_0':
            skip(name, function, 'child ordering, identity and captures not proven')
            continue
        occurrences = list(re.finditer(r'\b' + re.escape(name) + r'\b', source))
        if len(occurrences) != 3 or re.search(r'\bf1\b', source):
            skip(name, function, 'entry may escape or f1 may collide')
            continue
        declarations = [(i, stmt) for i, stmt in enumerate(statements)
                        if isinstance(stmt, N.LocalAssign) and not stmt.values
                        and any(isinstance(target, N.Name) and target.id == name for target in stmt.targets)]
        definitions = [(i, stmt) for i, stmt in enumerate(statements)
                       if type(stmt) is N.Assign and len(stmt.targets) == 1 and len(stmt.values) == 1
                       and isinstance(stmt.targets[0], N.Name) and stmt.targets[0].id == name
                       and stmt.values[0] is function]
        calls = [(i, stmt) for i, stmt in enumerate(statements)
                 if isinstance(stmt, N.Call) and isinstance(stmt.func, N.Name) and stmt.func.id == name]
        top_jumps = any(isinstance(node, (N.Goto, N.Label)) for stmt in statements
                        for node in _walk_current_function(stmt))
        if len(declarations) != 1 or len(definitions) != 1 or len(calls) != 1 or top_jumps:
            skip(name, function, 'entry declaration, call or control flow not proven')
            continue
        decl_i, declaration = declarations[0]
        def_i, definition = definitions[0]
        call_i, call = calls[0]
        decl_range, def_range, call_range = _range(declaration, source), _range(definition, source), _range(call, source)
        if not (decl_i < def_i < call_i == len(statements) - 1 and decl_range and def_range and call_range):
            skip(name, function, 'entry ordering or source ranges not proven')
            continue
        declaration_text = source[decl_range[0]:decl_range[1]]
        if not re.fullmatch(r'local\s+prototype_\d+(?:\s*,\s*prototype_\d+)*', declaration_text):
            skip(name, function, 'forward declaration layout not proven')
            continue
        declared = [target.id for target in declaration.targets if isinstance(target, N.Name)]
        remaining = [target for target in declared if target != name]
        prefix = re.match(r'prototype_0\s*=\s*function\b', source[def_range[0]:def_range[1]])
        call_start = call_range[0] - len(name)
        if (declared.count(name) != 1 or not prefix or call_start < 0
                or source[call_start:call_range[0]] != name
                or source[call_range[0]:call_range[1]] != '(...)'):
            skip(name, function, 'entry source layout not proven')
            continue
        edits.extend([
            (decl_range[0], decl_range[1], 'local ' + ', '.join(remaining) if remaining else ''),
            (def_range[0], def_range[0] + prefix.end(), 'local function f1'),
            (call_start, call_start + len(name), 'f1'),
        ])
        stats['functions_named'] += 1
    return _apply(source, edits), stats


def _reading_header(source):
    if source.startswith(LIFTER_HEADER):
        lines = source.splitlines(keepends=True)
        if (len(lines) >= 4 and re.fullmatch(r'-- EXF LIFTER REVISION: \d+\r?\n', lines[1])
                and lines[2].startswith('-- UNRESOLVED: wrapper guards, environment,')
                and lines[3].startswith('-- This is a reading candidate only.')):
            source = ''.join(lines[4:])
    return HEADER + source


def structure(source, *, no_fold=False, no_funcs=False):
    """Run cleanup and conservative structure passes, without executing input."""
    validate_partial_lift(source)
    cleaned, cleanup_report = cleanup(source)
    tree = _checked_parse(cleaned)
    stats = {'folded': 0, 'fold_skipped': 0, 'fold_skipped_details': [],
             'functions_named': 0, 'functions_skipped': 0, 'functions_skipped_details': []}
    if not no_fold:
        cleaned, fold_stats = fold(cleaned, tree)
        stats.update(fold_stats)
        tree = _checked_parse(cleaned)
    if not no_funcs:
        cleaned, func_stats = funcs(cleaned, tree)
        stats.update(func_stats)
        _checked_parse(cleaned)
    result = _reading_header(cleaned)
    if len(result.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('output size limit')
    return result, stats, cleanup_report


def report_text(source, stats):
    """Report remaining syntax by exact output line, without copying source."""
    categories = {
        'register': (re.compile(r'\br\d+\b'), 'register naming is not implemented'),
        'goto': (re.compile(r'\bgoto\s+[A-Za-z_][A-Za-z_0-9]*'), 'control-flow proof is not implemented'),
        'label': (re.compile(r'::[A-Za-z_][A-Za-z_0-9]*::'), 'control-flow proof is not implemented'),
        'pc': (re.compile(r'\bpc_\d+\b'), 'control-flow proof is not implemented'),
        'pack': (re.compile(r'\btable\.(?:pack|unpack)\b'), 'call arity is not proven'),
        'captures': (re.compile(r'\b(?:__captures|__capture_cell_r\d+)\b'), 'capture identity and lifetime are not proven'),
        'prototype': (re.compile(r'\bprototype_\d+\b'), 'function identity, ordering or capture safety is not proven'),
    }
    lines = [f"Structure: folded={stats['folded']}; fold_skipped={stats['fold_skipped']}; "
             f"functions_named={stats['functions_named']}; functions_skipped={stats['functions_skipped']}; verification=not run"]
    lines.append('Remaining lines are conservative textual matches; comments and strings may be included.')
    for detail in stats['fold_skipped_details']:
        lines.append(f"Skipped fold: cleanup line={detail['line']}; reason={detail['reason']}")
    for detail in stats['functions_skipped_details']:
        lines.append(f"Skipped {detail['prototype']}: pass-input line={detail['line']}; reason={detail['reason']}")
    for name, (pattern, reason) in categories.items():
        found = [str(i) for i, line in enumerate(source.splitlines(), 1) if pattern.search(line)]
        lines.append(f"Remaining {name}: lines={','.join(found) if found else 'none'}; reason={reason}")
    return '\n'.join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Create a separate, unverified source-like reading aid; never runs Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, help='new .readable.lua output (default: input basename + .readable.lua)')
    parser.add_argument('--no-fold', action='store_true', help='disable conservative temporary folding')
    parser.add_argument('--no-funcs', action='store_true', help='disable conservative function naming')
    parser.add_argument('--report', action='store_true', help='report transformations and remaining structures')
    args = parser.parse_args(argv)
    output = args.output or args.input.with_suffix('.readable.lua')
    try:
        if not output.name.endswith('.readable.lua') or output.resolve() == args.input.resolve():
            raise Unsupported('output must be a different .readable.lua file')
        if args.input.stat().st_size > MAX_OUTPUT:
            raise Unsupported('input size limit')
        with _cli_budget():
            source = args.input.read_text(encoding='utf8')
            result, stats, _ = structure(source, no_fold=args.no_fold, no_funcs=args.no_funcs)
            with output.open('x', encoding='utf8', newline='\n') as stream:
                stream.write(result)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Structure failed: {exc}\n')
    if args.report:
        print(report_text(result, stats), file=sys.stderr)
    print(f'Reading aid written: {output.name}; equivalence not proven.')


if __name__ == '__main__':
    main()
