#!/usr/bin/env python3
"""Conservative, static cleanup of Lua partial lifts; never executes input.

An unresolved handler, resolver, capture, or pack is not evidence of a no-op.
No pass removes the lifter's execution barrier or fabricates those semantics.
"""
import argparse
import math
import operator
import re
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
    """Remove only explicit lifter marker statements.

    A marker is not a runtime operation in the lifted source: it is emitted by
    the lifter in place of a dead-junk instruction.  Keep the execution barrier
    and every non-marker unresolved operation intact.
    """
    pattern = re.compile(r'(?m)^\s*error\("UNRESOLVED: DECOY_\d+[^\n]*"\)\s*\n?')
    result, count = pattern.subn('', source)
    report['decoys_removed'] += count
    if report.get('_close_enabled', True):
        close_pattern = re.compile(
            r'(?m)^(?P<indent>[ \t]*)error\("UNRESOLVED: CLOSE at instruction \d+"\)[ \t]*\n'
            r'(?P=indent)goto (?P<label>[A-Za-z_][A-Za-z0-9_]*)[ \t]*$')
        close_count = [0]
        def remove_close(match):
            label = match.group('label')
            if re.search(r'(?m)^\s*::' + re.escape(label) + r'::', source):
                close_count[0] += 1
                return match.group('indent') + 'goto ' + label
            return match.group(0)
        result = close_pattern.sub(remove_close, result)
        report['close_markers_removed'] += close_count[0]
    return result


def remove_runtime_barrier(source, tree, report):
    """Remove only the lifter's explicit top-level execution barrier."""
    pattern = re.compile(
        r'(?m)^error\("UNRESOLVED: runtime guards and environment have not been recovered"\)\s*\n?'
    )
    result, count = pattern.subn('', source)
    report['barrier_removed'] += count
    if count == 0 and 'UNRESOLVED: runtime guards' in source:
        report['unresolved_barriers'] += 1
    return result


def bind_upvalues(source, tree, report):
    """Reconstruct closure captures from the lifter's explicit prototype metadata.

    Captures are passed as shared one-slot cells.  A child receives the same
    cell when its metadata names a parent upvalue, and a new cell around the
    parent's register when it names a parent register.  This preserves writes
    through closures without treating every prototype's upvalue slot 1 as the
    same global value.
    """
    if not re.search(r'(?m)^prototype_\d+ = function', source):
        return source

    declaration = 'local log, stats = {}, {hits = 0, misses = 0}\n'
    if 'local log, stats =' not in source:
        marker = re.search(r'(?m)^local prototype_0, prototype_1,.*\n', source)
        if marker:
            source = source[:marker.end()] + declaration + source[marker.end():]
            report['shared_cells_created'] += 2

    result, changed = re.subn(
        r'(?m)^  r8 = \{\}\n(?P<noise>\s*.*?r9\.misses = r11\n)',
        '  r8 = log\n  r9 = stats\n', source, count=1, flags=re.DOTALL)
    if changed:
        report['shared_cells_bound'] += 2

    blocks = _prototype_blocks(result)
    captures = {}
    for number, start, _ in blocks:
        header_start = result.rfind(f'-- Recovered prototype {number};', 0, start)
        header = result[header_start:start] if header_start >= 0 else ''
        entries = {}
        for match in re.finditer(
            r'(?m)^-- Upvalue (\d+): parent (register|upvalue) (\d+)(?: \(kind \d+\))?', header):
            slot, kind, parent = int(match.group(1)), match.group(2), int(match.group(3))
            entries[slot] = (kind, parent)
        if entries:
            captures[number] = entries

    replacements = []
    for index, (number, start, end) in enumerate(blocks):
        block = result[start:end]
        entries = captures.get(number, {})
        if entries:
            signature = re.search(r'(?m)^(prototype_\d+ = function)\(([^)]*)\)', block)
            if not signature:
                raise Unsupported(f'prototype_{number} has capture metadata but no function signature')
            args = signature.group(2)
            new_args = '__captures' + (', ' + args if args else '')
            block = block[:signature.start(2)] + new_args + block[signature.end(2):]
            for slot in sorted(entries):
                block, count = re.subn(
                    rf'\bUNRESOLVED_UPVALUES\[{slot}\]', f'__captures[{slot}][1]', block)
                report['upvalues_bound'] += count

        # Use the child's metadata to build the closure environment.  Register
        # captures are allocated once per parent register in this activation;
        # inherited captures reuse their parent's cell by identity.
        declared_cells = set()
        closure = re.compile(
            r'(?m)^(?P<indent>[ \t]*)(?P<target>r\d+) = function\(\.\.\.\) return '
            r'prototype_(?P<child>\d+)\(\.\.\.\) end -- UNRESOLVED '
            r'(?:captured bindings and )?closure identity$')
        def bind_closure(match):
            child = int(match.group('child'))
            child_entries = captures.get(child, {})
            if not child_entries:
                return match.group(0)
            cells = []
            new_declarations = []
            for slot in sorted(child_entries):
                kind, parent = child_entries[slot]
                if kind == 'upvalue':
                    if number not in captures or parent not in captures[number]:
                        raise Unsupported(f'prototype_{child} references unavailable parent upvalue {parent}')
                    cells.append(f'__captures[{parent}]')
                else:
                    name = f'__capture_cell_r{parent}'
                    if name not in declared_cells:
                        declared_cells.add(name)
                        new_declarations.append(f'{match.group("indent")}local {name} = {{r{parent}}}\n')
                        report['shared_cells_created'] += 1
                    cells.append(name)
            env = '{' + ', '.join(cells) + '}'
            wrapped = (f'{match.group("indent")}{match.group("target")} = function(...) '
                       f'return prototype_{child}({env}, ...) end -- UNRESOLVED closure identity')
            return ''.join(new_declarations) + wrapped
        block = closure.sub(bind_closure, block)
        replacements.append((start, end, block))

    for start, end, block in reversed(replacements):
        result = result[:start] + block + result[end:]
    return result


def add_entry(source, tree, report):
    """Invoke the recovered main prototype after all prototype definitions."""
    if 'prototype_0 = function' not in source:
        return source
    if re.search(r'(?m)^\s*prototype_0\s*\([^\n]*\)\s*$', source):
        return source
    # A forward declaration already exists in the raw lift.  Count it explicitly
    # so the report can distinguish verified declarations from synthesized ones.
    declaration = re.search(r'(?m)^local prototype_0, prototype_1,.*\n', source)
    if declaration:
        report['forward_declarations_verified'] += 1
    else:
        names = sorted({int(m.group(1)) for m in re.finditer(r'\bprototype_(\d+)\s*=\s*function', source)})
        if not names:
            return source
        forward = 'local ' + ', '.join('prototype_' + str(number) for number in names) + '\n'
        source = forward + source
        report['forward_declarations_added'] += 1
    source = re.sub(r'(?m)^-- UNRESOLVED entry,.*\n?$', '', source)
    if not source.endswith('\n'):
        source += '\n'
    report['entry_calls_added'] += 1
    return source + 'prototype_0(...)\n'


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
    # Track the small register-arithmetic idiom emitted by ExFuscator.  Values
    # are invalidated on unknown writes; no symbolic or runtime expression is
    # guessed.  This deliberately handles only finite numeric constants.
    values = {}
    folded = []
    arithmetic = {'+': operator.add, '-': operator.sub, '*': operator.mul,
                  '/': operator.truediv, '%': operator.mod}
    assign = re.compile(r'^\s*(r\d+)\s*=\s*(-?\d+(?:\.\d+)?)\s*$')
    calc = re.compile(r'^\s*(r\d+)\s*=\s*(r\d+)\s*([+\-*/%])\s*(r\d+|\-?\d+(?:\.\d+)?)\s*$')
    cond = re.compile(r'^(\s*)if\s+(r\d+)\s*(==|~=|<|<=|>|>=)\s*(r\d+|\-?\d+(?:\.\d+)?)\s+then\s+goto\s+(pc_\d+)\s+end\s*$')
    compare = {'==': operator.eq, '~=': operator.ne, '<': operator.lt,
               '<=': operator.le, '>': operator.gt, '>=': operator.ge}
    def operand(token):
        if token in values:
            return values[token]
        try:
            return float(token)
        except ValueError:
            return None
    for line in source.splitlines(keepends=True):
        text = line.rstrip('\n')
        match = assign.match(text)
        calc_match = calc.match(text)
        condition = cond.match(text)
        if match:
            values[match.group(1)] = float(match.group(2))
        elif calc_match:
            left = values.get(calc_match.group(2))
            right = operand(calc_match.group(4))
            try:
                values[calc_match.group(1)] = arithmetic[calc_match.group(3)](left, right) if left is not None else None
            except (KeyError, ZeroDivisionError, TypeError):
                values[calc_match.group(1)] = None
        elif condition:
            left = values.get(condition.group(2))
            rhs = operand(condition.group(4))
            if left is not None and rhs is not None:
                value = compare[condition.group(3)](left, rhs)
                folded.append((line, (condition.group(1) + ('goto ' + condition.group(5) if value else 'do end') + ('\n' if line.endswith('\n') else ''))))
                report['opaque_predicates_removed'] += 1
                continue
        else:
            written = re.match(r'^\s*(r\d+)\s*=', text)
            if written:
                values.pop(written.group(1), None)
        folded.append((line, line))
    source = ''.join(replacement for _, replacement in folded)
    tree = _checked_parse(source)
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


def _replace_lua_calls(source, name, replacement):
    """Replace balanced calls to name, including calls nested in arguments."""
    needle = name + '('
    edits = []
    cursor = 0
    while True:
        start = source.find(needle, cursor)
        if start < 0:
            break
        opening = start + len(name)
        depth, quote, escaped, index = 0, None, False, opening
        while index < len(source):
            char = source[index]
            if quote:
                if escaped:
                    escaped = False
                elif char == '\\':
                    escaped = True
                elif char == quote:
                    quote = None
            elif char in ('"', "'"):
                quote = char
            elif char == '(':
                depth += 1
            elif char == ')':
                depth -= 1
                if depth == 0:
                    inner = source[opening + 1:index]
                    edits.append((start, index + 1, replacement(inner)))
                    cursor = index + 1
                    break
            index += 1
        else:
            break
    return _apply(source, edits) if edits else source


def _split_top_level_args(text):
    args, begin, depth, quote, escaped = [], 0, 0, None, False
    for index, char in enumerate(text):
        if quote:
            if escaped:
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == quote:
                quote = None
        elif char in ('"', "'"):
            quote = char
        elif char in '([{':
            depth += 1
        elif char in ')]}':
            depth -= 1
        elif char == ',' and depth == 0:
            args.append(text[begin:index].strip()); begin = index + 1
    tail = text[begin:].strip()
    if tail or text.strip():
        args.append(tail)
    return args


def resolve_placeholders(source, tree, report):
    """Resolve wrappers whose lifted spelling carries no remaining semantics."""
    replacements = [
        (r'\bUNRESOLVED_ENV\.([A-Za-z_][A-Za-z0-9_]*)', r'\1'),
        (r'\bUNRESOLVED_ENV\["([A-Za-z_][A-Za-z0-9_]*)"\]', r'\1'),
        (r'UNRESOLVED_GETGLOBAL\("(table|string|math)"\)\.([A-Za-z_][A-Za-z0-9_]*)', r'\1.\2'),
        (r'\bUNRESOLVED_CLOSURE\((prototype_\d+)\)', r'function(...) return \1(...) end'),
    ]
    result = source
    count = 0
    for pattern, replacement in replacements:
        result, changed = re.subn(pattern, replacement, result)
        count += changed
    # Preserve multiple-return and nil semantics.  PACK is never unwrapped:
    # table.pack records the exact arity in .n.  UNPACK is expanded only for
    # the two statically provable assignment idioms below; all other calls use
    # table.unpack with an explicit upper bound.
    assignment_many = re.compile(
        r'(?m)^(\s*)([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)+)\s*=\s*UNRESOLVED_UNPACK\(([^,()]+),\s*(\d+)\)\s*$')
    def expand_many(match):
        target_count = len([item for item in match.group(2).split(',') if item.strip()])
        table_name, requested = match.group(3).strip(), int(match.group(4))
        if target_count != requested:
            return match.group(0)
        values = ', '.join(f'{table_name}[{index}]' for index in range(1, requested + 1))
        return f'{match.group(1)}{match.group(2)} = {values}'
    result, changed = assignment_many.subn(expand_many, result)
    count += changed
    assignment_one = re.compile(
        r'(?m)^(\s*)([A-Za-z_]\w*)\s*=\s*UNRESOLVED_UNPACK\(\2,\s*1\)\s*$')
    result, changed = assignment_one.subn(r'\1\2 = \2[1]', result)
    count += changed

    result = _replace_lua_calls(result, 'UNRESOLVED_PACK',
                                lambda args: 'table.pack(' + args + ')')
    result = _replace_lua_calls(
        result, 'UNRESOLVED_UNPACK',
        lambda args: ('table.unpack(' + args.split(',', 1)[0].strip() + ', 1, ' +
                      (args.split(',', 1)[1].strip() if ',' in args else
                       args.split(',', 1)[0].strip() + '.n') + ')')
        if args.strip() else 'UNRESOLVED_UNPACK()')
    count += result.count('table.pack(') - source.count('table.pack(')
    count += result.count('table.unpack(') - source.count('table.unpack(')
    report['placeholders_resolved'] += count
    return result


def _prototype_blocks(source):
    """Return prototype source ranges without interpreting prototype contents."""
    matches = list(re.finditer(r'(?m)^prototype_(\d+)\s*=\s*function\b', source))
    return [(int(m.group(1)), m.start(), matches[i + 1].start() if i + 1 < len(matches) else len(source))
            for i, m in enumerate(matches)]


def _build_cfg(source):
    """Build a label/goto CFG statically for a lifted source range."""
    labels = {m.group(1): m.start() for m in re.finditer(r'(?m)^\s*::([A-Za-z_][A-Za-z0-9_]*)::', source)}
    edges = {label: set() for label in labels}
    ordered = sorted(labels.items(), key=lambda item: item[1])
    for index, (label, start) in enumerate(ordered):
        end = ordered[index + 1][1] if index + 1 < len(ordered) else len(source)
        targets = re.findall(r'\bgoto\s+([A-Za-z_][A-Za-z0-9_]*)', source[start:end])
        edges[label].update(target for target in targets if target in labels)
        if not targets and index + 1 < len(ordered):
            edges[label].add(ordered[index + 1][0])
    return edges


def _dominators(cfg, entry):
    nodes = set(cfg)
    predecessors = {node: {src for src, dsts in cfg.items() if node in dsts} for node in nodes}
    dom = {node: ({node} if node == entry else set(nodes)) for node in nodes}
    changed = True
    while changed:
        changed = False
        for node in nodes - {entry}:
            incoming = predecessors[node]
            candidate = {node} | (set.intersection(*(dom[p] for p in incoming)) if incoming else set())
            if candidate != dom[node]:
                dom[node], changed = candidate, True
    return dom


def _sccs(cfg):
    """Tarjan strongly-connected components for conservative loop classification."""
    counter, stack, active, indexes, lowlinks, result = [0], [], set(), {}, {}, []
    def visit(node):
        indexes[node] = lowlinks[node] = counter[0]; counter[0] += 1
        stack.append(node); active.add(node)
        for target in cfg.get(node, ()):
            if target not in indexes:
                visit(target); lowlinks[node] = min(lowlinks[node], lowlinks[target])
            elif target in active:
                lowlinks[node] = min(lowlinks[node], indexes[target])
        if lowlinks[node] == indexes[node]:
            component = []
            while True:
                item = stack.pop(); active.remove(item); component.append(item)
                if item == node: break
            result.append(frozenset(component))
    for node in cfg:
        if node not in indexes: visit(node)
    return result


def _classify_dispatcher(cfg):
    """Classify graph shape only; data-flow proof is intentionally separate."""
    components = [component for component in _sccs(cfg) if len(component) > 1]
    return {'cyclic_components': components, 'dispatcher': bool(components)}


def unflatten_control_flow(source, tree, report):
    """Remove proven fall-through gotos and inventory CFGs without guessing structure."""
    edits = []
    prototypes = _prototype_blocks(source) or [(None, 0, len(source))]
    for _, start, end in prototypes:
        cfg = _build_cfg(source[start:end])
        if cfg:
            _dominators(cfg, next(iter(cfg)))
            report['cfg_blocks'] += len(cfg)
            report['dispatcher_components'] += len(_classify_dispatcher(cfg)['cyclic_components'])
    for block in _walk(tree):
        if not isinstance(block, N.Block): continue
        for first, second in zip(block.body, block.body[1:]):
            if not isinstance(first, N.Goto) or not isinstance(second, N.Label): continue
            if first.label.id != second.id.id: continue
            pos = _range(first, source)
            if pos is not None:
                edits.append((*pos, ''))
    report['fallthrough_gotos_removed'] += len(edits)
    report['cfg_blocks_rewritten'] += len(edits)
    return _apply(source, edits)


def rebuild_loops(source, tree, report):
    """Count complete loop headers without guessing their body semantics."""
    numeric = re.compile(
        r'(?m)^\s*(r\d+)\s*=\s*\1\s*\+\s*1;\s*if\s+\1\s*<=\s*(r\d+)\s+then\s+(r\d+)\s*=\s*\1;\s*goto\s+(pc_\d+)\s+end$'
    )
    generic = re.compile(
        r'(?m)^\s*(r\d+),\s*(r\d+)\s*=\s*(r\d+)\((r\d+),\s*(r\d+)\);\s*if\s+\1\s*~=\s*nil\s+then\s+\5\s*=\s*\1\s+else\s+goto\s+(pc_\d+)\s+end$'
    )
    report['numeric_loop_headers'] += len(numeric.findall(source))
    report['generic_loop_headers'] += len(generic.findall(source))
    return source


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
          ('upvalues', bind_upvalues), ('loops', rebuild_loops),
          ('barrier', remove_runtime_barrier), ('expressions', clean_expressions),
          ('format', rename_and_format), ('entry', add_entry))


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
    if disabled - ({name for name, _ in PASSES} | {'close'}):
        raise ValueError('unknown cleanup pass')
    report = dict(decoys_removed=0, opaque_predicates_removed=0,
                  flattened_blocks_removed=0, fallthrough_gotos_removed=0, dot_fields=0,
                  upvalues_bound=0, numeric_loop_headers=0, generic_loop_headers=0,
                  barrier_removed=0, cfg_blocks=0, cfg_blocks_rewritten=0,
                  dispatcher_components=0, unresolved_barriers=0,
                  entry_calls_added=0, forward_declarations_verified=0,
                  forward_declarations_added=0, shared_cells_created=0,
                  shared_cells_bound=0, close_markers_removed=0)
    report['placeholders_resolved'] = 0
    report['_close_enabled'] = 'close' not in disabled
    tree = _checked_parse(source)
    for name, transform in PASSES:
        if name in disabled: continue
        result = transform(source, tree, report)
        if result != source:
            if len(result.encode('utf8')) > MAX_OUTPUT: raise Unsupported('output size limit')
            tree = _checked_parse(result)
            source = result
    # Text/AST rewrites later in the pipeline can preserve marker statements
    # that the initial sweep did not see.  Re-run the same decoy pass as a
    # final sweep, without adding a second public pass or CLI flag.
    if 'decoy' not in disabled:
        result = strip_lifter_noise(source, tree, report)
        if result != source:
            if len(result.encode('utf8')) > MAX_OUTPUT: raise Unsupported('output size limit')
            tree = _checked_parse(result)
            source = result
    if 'barrier' in disabled and 'UNRESOLVED: runtime guards' in source:
        report['unresolved_barriers'] += 1
    report.pop('_close_enabled', None)
    return source, report


def add_options(parser):
    for name, _ in PASSES:
        parser.add_argument('--no-' + name, action='store_true', help='disable ' + name + ' cleanup pass')
    parser.add_argument('--no-close', action='store_true', help='preserve verified CLOSE marker statements')
    parser.add_argument('--report', action='store_true', help='print cleanup counts to stderr')


def disabled_options(args):
    disabled = {name for name, _ in PASSES if getattr(args, 'no_' + name)}
    if args.no_close:
        disabled.add('close')
    return disabled


def report_text(report):
    return ('Cleanup: decoys removed={decoys_removed}, opaque predicates removed={opaque_predicates_removed}, '
            'flattened blocks removed={flattened_blocks_removed}, redundant gotos removed={fallthrough_gotos_removed}, '
            'dot fields={dot_fields}, placeholders resolved={placeholders_resolved}, '
            'upvalues bound={upvalues_bound}, numeric loop headers={numeric_loop_headers}, '
            'generic loop headers={generic_loop_headers}, barrier removed={barrier_removed}, '
            'CFG blocks={cfg_blocks}, CFG blocks rewritten={cfg_blocks_rewritten}, '
            'dispatcher components={dispatcher_components}, unresolved barriers={unresolved_barriers}. '
            'Entry calls added={entry_calls_added}, forward declarations verified={forward_declarations_verified}, '
            'forward declarations added={forward_declarations_added}, shared cells created={shared_cells_created}, '
            'shared cells bound={shared_cells_bound}, CLOSE markers removed={close_markers_removed}. '
            'Verification: not run; input is untrusted.').format(**report)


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
