#!/usr/bin/env python3
"""Static cleanup of Lua partial lifts; never executes input.

Some transforms use pattern-specific assumptions and can remove unresolved
markers or the execution barrier. Their output is not verified equivalent.
"""
import argparse
from collections import Counter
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

    This assumes marker names denote removable junk; it does not prove the
    corresponding VM handler has no side effects. Keep the execution barrier
    and every non-marker unresolved operation intact.
    """
    pattern = re.compile(r'(?m)^[ \t]*error\("UNRESOLVED: DECOY_\d+[^\r\n]*"\)[ \t]*(?:\r?\n|$)')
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

    # A closure without the lifter's annotated, bindable spelling must not
    # acquire an implicit captures argument that its call site cannot supply.
    unbound = {int(match.group(1)) for match in re.finditer(
        r'\bUNRESOLVED_CLOSURE\(prototype_(\d+)\)', result)}
    for number in unbound:
        captures.pop(number, None)
    replacements = []
    for index, (number, start, end) in enumerate(blocks):
        block = result[start:end]
        entries = {} if number in unbound else captures.get(number, {})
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
    # Respect existing top-level forward declarations, including a single
    # prototype. Inserting a second local would shadow the original binding.
    defined = {int(m.group(1)) for m in re.finditer(r'\bprototype_(\d+)\s*=\s*function', source)}
    declared = set()
    for statement in tree.body.body:
        if (isinstance(statement, N.Assign) and not isinstance(statement, N.LocalAssign) and any(
                isinstance(target, N.Name) and re.fullmatch(r'prototype_\d+', target.id)
                for target in statement.targets)):
            break
        if isinstance(statement, N.LocalAssign):
            declared.update(int(target.id[10:]) for target in statement.targets
                            if isinstance(target, N.Name) and re.fullmatch(r'prototype_\d+', target.id))
    if defined and defined <= declared:
        report['forward_declarations_verified'] += 1
    elif declared:
        # Partial declarations would be shadowed by a synthesized declaration.
        report['entry_blocked'] += 1
        return source
    else:
        names = sorted(defined)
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
        (r'UNRESOLVED_GETGLOBAL\("(table|string|math)"\)\["([A-Za-z_][A-Za-z0-9_]*)"\]', r'\1.\2'),
        # Only the lifter's annotated closure shape is eligible for binding.
        (r'\bUNRESOLVED_CLOSURE\((prototype_\d+)\)(?= -- UNRESOLVED captured bindings and closure identity)', r'function(...) return \1(...) end'),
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
    pack_binding = 'local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil'
    if result.count('UNRESOLVED_PACK') == 1 and pack_binding in result:
        result = result.replace(pack_binding,
                                'local UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil', 1)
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


def reconstruct_branches(source, tree, report):
    """Structure single-entry diamonds without deleting either arm's effects.

    Only straight-line assignment/call arms without declarations, labels or
    jumps are accepted. Goto counts are conservatively global across the file;
    an ambiguous label or any other entry into the true arm blocks the rewrite.
    This transforms the lifted Lua, not a proof of original VM reachability.
    """
    nodes = list(_walk(tree))
    gotos = {}
    for node in nodes:
        if isinstance(node, N.Goto):
            name = node.label.id
            gotos[name] = gotos.get(name, 0) + 1
    edits = []
    for block in nodes:
        if not isinstance(block, N.Block): continue
        body = block.body
        positions = {}
        for i, node in enumerate(body):
            if isinstance(node, N.Label):
                positions.setdefault(node.id.id, []).append(i)
        budget = 4 * len(body)
        consumed_until = -1
        for i, node in enumerate(body):
            if i <= consumed_until or not isinstance(node, N.If) or node.orelse is not None: continue
            if len(node.body.body) != 1 or not isinstance(node.body.body[0], N.Goto): continue
            target = node.body.body[0].label.id
            if not re.fullmatch(r'pc_\d+', target) or gotos.get(target) != 1: continue
            indexes = positions.get(target, ())
            if len(indexes) != 1: continue
            j = indexes[0]
            if j <= i + 2: continue
            skip = body[j - 1]
            if not isinstance(skip, N.Goto): continue
            join = skip.label.id
            join_indexes = positions.get(join, ())
            if not re.fullmatch(r'pc_\d+', join) or len(join_indexes) != 1: continue
            k = join_indexes[0]
            if k <= j + 1 or k - i > budget: continue
            budget -= k - i
            allowed = (N.Assign, N.Call, N.Invoke)
            if any(type(stmt) not in allowed for stmt in body[i + 1:j - 1] + body[j + 1:k]): continue
            branch_range, condition_range = _range(node, source), _range(node.test, source)
            true_label, join_label = _range(body[j], source), _range(body[k], source)
            skip_range = _range(skip, source)
            if not all((branch_range, condition_range, true_label, join_label, skip_range)): continue
            start, end = branch_range[0], join_label[0]
            if '--' in source[start:end]: continue
            if not (start <= condition_range[0] < condition_range[1] <= branch_range[1]
                    <= skip_range[0] < skip_range[1] <= true_label[0] < true_label[1] <= end):
                continue
            false_arm = source[branch_range[1]:skip_range[0]].strip()
            true_arm = source[true_label[1]:end].strip()
            condition = source[condition_range[0]:condition_range[1]]
            replacement = f'if {condition} then\n{true_arm}\nelse\n{false_arm}\nend\n'
            edits.append((start, end, replacement))
            consumed_until = k - 1
    report['structured_branches_rebuilt'] += len(edits)
    return _apply(source, edits)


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


def unflatten_state_dispatchers(source, tree, report):
    """Recover guarded state dispatchers when every transition is provable.

    The recognizer is prototype-agnostic: it finds a shared register copied to
    a temporary and compared against large integer states, follows the
    not-equal guard chain, and inlines each state action until it returns to the
    dispatcher or returns from the function. Ambiguous or partial graphs are
    left unchanged.
    """
    prototype_edits = []
    for _, start, end in _prototype_blocks(source):
        block = source[start:end]
        lines = block.splitlines(keepends=True)
        label_positions = []
        for index, line in enumerate(lines):
            match = re.match(r'^[ \t]*::([A-Za-z_][A-Za-z0-9_]*)::[ \t]*(?:\n)?$', line)
            if match:
                label_positions.append((match.group(1), index))
        if len(label_positions) < 3:
            continue
        labels = [item[0] for item in label_positions]
        nodes = {}
        label_index = {}
        for position, (label, line_index) in enumerate(label_positions):
            stop = label_positions[position + 1][1] if position + 1 < len(label_positions) else len(lines)
            nodes[label] = lines[line_index + 1:stop]
            label_index[label] = position

        def significant(body):
            return [(i, line.strip()) for i, line in enumerate(body)
                    if line.strip() and not line.lstrip().startswith('--')]

        guards = {}
        states = set()
        for label, body in nodes.items():
            items = significant(body)
            for item_index, (line_index, text) in enumerate(items):
                test = re.fullmatch(
                    r'if\s+(r\d+)\s*~=\s*(\d+)\s+then\s+goto\s+([A-Za-z_]\w*)\s+end', text)
                if not test or int(test.group(2)) < 100_000 or item_index == 0:
                    continue
                previous = items[item_index - 1][1]
                copied = re.fullmatch(r'(r\d+)\s*=\s*(r\d+)', previous)
                if not copied or copied.group(1) != test.group(1):
                    continue
                if item_index + 1 >= len(items):
                    continue
                equal = re.fullmatch(r'goto\s+([A-Za-z_]\w*)', items[item_index + 1][1])
                if not equal:
                    continue
                state_register = copied.group(2)
                guards[label] = (state_register, int(test.group(2)), test.group(3), equal.group(1))
                states.add(state_register)
                break
        if len(guards) < 2 or len(states) != 1:
            continue
        state_register = next(iter(states))
        if len({item[1] for item in guards.values()}) != len(guards):
            continue

        # A dispatcher entry is a shared target of state transitions and then
        # transfers into the first compare. Require a unique such convergence.
        incoming = {}
        for label, body in nodes.items():
            if label in guards:
                continue
            targets = {m.group(1) for line in body
                       if (m := re.fullmatch(r'\s*goto\s+([A-Za-z_]\w*)\s*\n?', line))}
            for target in targets:
                incoming[target] = incoming.get(target, 0) + 1
        entries = []
        for target, count in incoming.items():
            if count < 2 or target not in nodes:
                continue
            body_targets = {m.group(1) for line in nodes[target]
                            if (m := re.fullmatch(r'\s*goto\s+([A-Za-z_]\w*)\s*\n?', line))}
            if body_targets & set(guards):
                entries.append(target)
        if len(entries) != 1:
            continue
        entry = entries[0]
        entry_targets = {m.group(1) for line in nodes[entry]
                         if (m := re.fullmatch(r'\s*goto\s+([A-Za-z_]\w*)\s*\n?', line))}
        first_guards = entry_targets & set(guards)
        if len(first_guards) != 1:
            continue
        chain, cursor = [], next(iter(first_guards))
        while cursor in guards and cursor not in chain:
            chain.append(cursor)
            cursor = guards[cursor][2]
        if set(chain) != set(guards):
            continue
        default_target = cursor
        cases = {}
        ambiguous = False
        for label in chain:
            state, value, _, equal_target = guards[label]
            if state != state_register or value in cases:
                ambiguous = True
                break
            cases[value] = equal_target
        if ambiguous:
            continue

        machine_nodes = {entry, *chain}

        def emit_action(label, depth=1, path=()):
            if label == entry:
                return '', {entry}, True
            if label in path or label in chain or label not in nodes:
                return '', set(), False
            used = {label}
            output = []
            body = nodes[label]
            items = significant(body)
            if not items:
                position = label_index[label]
                next_label = labels[position + 1] if position + 1 < len(labels) else None
                if next_label is None:
                    return '', used, False
                rest, added, ok = emit_action(next_label, depth, path + (label,))
                return rest, used | added, ok

            indent = '    ' * depth
            index = 0
            while index < len(items):
                line_index, text = items[index]
                jump = re.fullmatch(r'goto\s+([A-Za-z_]\w*)', text)
                if jump:
                    target = jump.group(1)
                    if target == entry:
                        return ''.join(output), used | {entry}, True
                    rest, added, ok = emit_action(target, depth, path + (label,))
                    return ''.join(output) + rest, used | added, ok

                conditional = re.fullmatch(
                    r'if\s+(.+?)\s+then\s+goto\s+([A-Za-z_]\w*)\s+end', text)
                if conditional:
                    true_target = conditional.group(2)
                    next_item = items[index + 1][1] if index + 1 < len(items) else None
                    false_target = None
                    if next_item:
                        false_jump = re.fullmatch(r'goto\s+([A-Za-z_]\w*)', next_item)
                        if false_jump:
                            false_target = false_jump.group(1)
                            index += 1
                    if false_target is None:
                        if index + 1 < len(items):
                            return '', used, False
                        position = label_index[label]
                        if position + 1 >= len(labels):
                            return '', used, False
                        false_target = labels[position + 1]
                    yes, yes_nodes, yes_ok = emit_action(true_target, depth + 1, path + (label,))
                    no, no_nodes, no_ok = emit_action(false_target, depth + 1, path + (label,))
                    if not yes_ok or not no_ok:
                        return '', used | yes_nodes | no_nodes, False
                    output.extend((indent + 'if ' + conditional.group(1) + ' then\n', yes,
                                   indent + 'else\n', no, indent + 'end\n'))
                    used |= yes_nodes | no_nodes
                    return ''.join(output), used, True

                if re.search(r'\breturn\b', text):
                    output.append(indent + text + '\n')
                    return ''.join(output), used, True
                output.append(indent + text + '\n')
                index += 1

            position = label_index[label]
            if position + 1 >= len(labels):
                return '', used, False
            rest, added, ok = emit_action(labels[position + 1], depth, path + (label,))
            return ''.join(output) + rest, used | added, ok

        emitted = {}
        valid = True
        for value, target in sorted(cases.items()):
            text, used, ok = emit_action(target)
            emitted[value] = text
            machine_nodes |= used
            valid &= ok
        default_text, default_nodes, default_ok = emit_action(default_target)
        machine_nodes |= default_nodes
        valid &= default_ok
        if not valid:
            continue

        # Empty relay blocks that do nothing but return to the dispatcher are
        # part of the same machine; they can be removed once external entries
        # have been ruled out below.
        changed = True
        while changed:
            changed = False
            for label, body in nodes.items():
                if label in machine_nodes:
                    continue
                items = significant(body)
                if len(items) != 1:
                    continue
                relay = re.fullmatch(r'goto\s+([A-Za-z_]\w*)', items[0][1])
                if relay and relay.group(1) in machine_nodes:
                    machine_nodes.add(label)
                    changed = True

        known_state_values = set(cases)
        for position, label in enumerate(labels[1:], 1):
            if label in machine_nodes:
                continue
            body = nodes[label]
            items = significant(body)
            if not items or not re.fullmatch(r'goto\s+' + re.escape(entry), items[-1][1]):
                continue
            writes_state = False
            for item_index in range(1, len(items)):
                target = re.fullmatch(r'goto\s+' + re.escape(entry), items[item_index][1])
                assignment = re.fullmatch(r'(' + re.escape(state_register) + r')\s*=\s*(r\d+)', items[item_index - 1][1])
                if not target or not assignment:
                    continue
                temp = assignment.group(2)
                writes_state = any(
                    (match := re.fullmatch(re.escape(temp) + r'\s*=\s*(\d+)', line))[1]
                    and int(match[1]) in known_state_values
                    for _, line in items[:item_index - 1]
                    if re.fullmatch(re.escape(temp) + r'\s*=\s*(\d+)', line)
                )
                if writes_state:
                    break
            if not writes_state:
                continue
            incoming_sources = [other for other, other_body in nodes.items() if other != label and
                                any(re.search(r'\bgoto\s+' + re.escape(label) + r'\b', line)
                                    for line in other_body)]
            previous_body = nodes[labels[position - 1]]
            previous_items = significant(previous_body)
            previous_ends = bool(previous_items and
                                 (re.fullmatch(r'goto\s+[A-Za-z_]\w*', previous_items[-1][1]) or
                                  re.search(r'\breturn\b', previous_items[-1][1])))
            if not incoming_sources and previous_ends:
                machine_nodes.add(label)

        # The first label is the function entry. It must initialize the state
        # and then jump directly to the shared dispatcher entry.
        first_label = labels[0]
        first_body = nodes[first_label]
        entry_jumps = [i for i, line in enumerate(first_body)
                       if re.fullmatch(r'\s*goto\s+' + re.escape(entry) + r'\s*\n?', line)]
        if len(entry_jumps) != 1:
            continue

        clauses = []
        for index, (value, text) in enumerate(sorted(emitted.items())):
            keyword = 'if' if index == 0 else 'elseif'
            clauses.append(f'    {keyword} {state_register} == {value} then\n{text}')
        clauses.append('    else\n' + default_text + '    end\n')
        loop = 'while true do\n' + ''.join(clauses) + 'end\n'

        # Refuse to delete a dispatcher/action label if an unrelated block
        # still targets it. This makes the rewrite proof local and auditable.
        for label, body in nodes.items():
            if label == first_label or label in machine_nodes:
                continue
            if any(re.search(r'\bgoto\s+' + re.escape(target) + r'\b', line)
                   for line in body for target in machine_nodes):
                valid = False
                break
        if not valid:
            continue
        if labels[-1] in machine_nodes:
            continue

        rebuilt = list(lines)
        # Replace the initial jump with the structured dispatcher.
        first_line = label_positions[0][1]
        for jump_index in entry_jumps:
            source_line = first_line + 1 + jump_index
            rebuilt[source_line] = loop
        # Remove all recovered state-machine blocks except the initial setup.
        for label, line_index in reversed(label_positions):
            if label == first_label or label not in machine_nodes:
                continue
            position = label_index[label]
            stop = label_positions[position + 1][1] if position + 1 < len(label_positions) else len(lines)
            del rebuilt[line_index:stop]
        rewritten = ''.join(rebuilt)
        if rewritten != block:
            prototype_edits.append((start, end, rewritten))

    for start, end, replacement in reversed(prototype_edits):
        source = source[:start] + replacement + source[end:]
    report['state_machines_unflattened'] += len(prototype_edits)
    return source


def rebuild_loops(source, tree, report):
    """Rebuild iterator loops only when their loop body and jump edges are closed."""
    numeric = re.compile(
        r'(?m)^\s*(r\d+)\s*=\s*\1\s*\+\s*1;\s*if\s+\1\s*<=\s*(r\d+)\s+then\s+(r\d+)\s*=\s*\1;\s*goto\s+(pc_\d+)\s+end$'
    )
    generic = re.compile(
        r'(?m)^\s*(r\d+),\s*(r\d+)\s*=\s*(r\d+)\((r\d+),\s*(r\d+)\);\s*if\s+\1\s*~=\s*nil\s+then\s+\5\s*=\s*\1\s+else\s+goto\s+(pc_\d+)\s+end$'
    )
    report['numeric_loop_headers'] += len(numeric.findall(source))
    report['generic_loop_headers'] += len(generic.findall(source))

    iterator_header = re.compile(
        r'^(?P<indent>[ \t]*)(?P<results>r\d+(?:\s*,\s*r\d+)*)\s*=\s*'
        r'(?P<iterator>r\d+)\((?P<state>r\d+)\s*,\s*(?P<control>r\d+)\);\s*'
        r'if\s+(?P<test>r\d+)\s*~=\s*nil\s+then\s+(?P<update>r\d+)\s*=\s*'
        r'(?P<set>r\d+)\s+else\s+goto\s+(?P<exit>pc_\d+)\s+end[ \t]*$')
    prototype_edits = []
    rebuilt_count = 0
    for _, start, end in _prototype_blocks(source):
        block = source[start:end]
        lines = block.splitlines(keepends=True)
        labels = []
        for line_index, line in enumerate(lines):
            match = re.match(r'^[ \t]*::(pc_\d+)::[ \t]*(?:\n)?$', line)
            if match:
                labels.append((match.group(1), line_index))
        if len(labels) < 3:
            continue
        label_names = [item[0] for item in labels]
        label_pos = {label: pos for pos, label in enumerate(label_names)}
        nodes = {}
        for pos, (label, line_index) in enumerate(labels):
            stop = labels[pos + 1][1] if pos + 1 < len(labels) else len(lines)
            nodes[label] = lines[line_index + 1:stop]

        candidate_found = False
        for pos, (header, header_line) in enumerate(labels):
            header_stop = labels[pos + 1][1] if pos + 1 < len(labels) else len(lines)
            body_lines = nodes[header]
            effective = [i for i, line in enumerate(body_lines)
                        if line.strip() and not line.lstrip().startswith('--')]
            if len(effective) != 1:
                continue
            statement_index = effective[0]
            parsed = iterator_header.fullmatch(body_lines[statement_index].rstrip('\n'))
            if not parsed:
                continue
            outputs = [name.strip() for name in parsed.group('results').split(',')]
            if (outputs[0] != parsed.group('test') or
                    parsed.group('update') != parsed.group('control') or
                    parsed.group('set') != parsed.group('test')):
                continue
            exit_label = parsed.group('exit')
            if exit_label not in label_pos or label_pos[exit_label] <= pos + 1:
                continue
            body_labels = set(label_names[pos + 1:label_pos[exit_label]])
            if not body_labels:
                continue
            body_text_lines = []
            for body_label in label_names[pos + 1:label_pos[exit_label]]:
                body_text_lines.extend([f':::{body_label}::\n'] + nodes[body_label])
            body_text = ''.join(body_text_lines)
            backedges = re.findall(r'\bgoto\s+' + re.escape(header) + r'\b', body_text)
            if not backedges or re.search(r'(?m)^\s*(?:for|while|repeat)\b', body_text):
                continue
            allowed_targets = body_labels | {header}
            invalid_edge = False
            for target in re.findall(r'\bgoto\s+(pc_\d+)\b', body_text):
                if target not in allowed_targets:
                    invalid_edge = True
                    break
            if invalid_edge:
                continue

            # Non-loop blocks may not jump into the loop. Isolated one-goto
            # dead relays are removable only when their preceding block exits.
            relays = set()
            changed = True
            while changed:
                changed = False
                for relay, relay_body in nodes.items():
                    if relay in body_labels or relay == header or relay == exit_label or relay in relays:
                        continue
                    relay_items = [line.strip() for line in relay_body
                                   if line.strip() and not line.lstrip().startswith('--')]
                    if len(relay_items) != 1:
                        continue
                    jump = re.fullmatch(r'goto\s+(pc_\d+)', relay_items[0])
                    if not jump or jump.group(1) not in body_labels | relays:
                        continue
                    incoming = [other for other, other_body in nodes.items() if other != relay and
                                any(re.search(r'\bgoto\s+' + re.escape(relay) + r'\b', line)
                                    for line in other_body)]
                    prev_pos = label_pos[relay] - 1
                    prev_items = ([line.strip() for line in nodes[label_names[prev_pos]]
                                   if line.strip() and not line.lstrip().startswith('--')]
                                  if prev_pos >= 0 else [])
                    previous_exits = bool(prev_items and
                                          (re.fullmatch(r'goto\s+pc_\d+', prev_items[-1]) or
                                           re.search(r'\breturn\b', prev_items[-1])))
                    if not incoming and previous_exits:
                        relays.add(relay)
                        changed = True
            outside_incoming = False
            for other, other_body in nodes.items():
                if other in body_labels or other == header or other in relays:
                    continue
                if any(re.search(r'\bgoto\s+' + re.escape(target) + r'\b', line)
                       for line in other_body for target in body_labels):
                    outside_incoming = True
                    break
            if outside_incoming:
                continue
            outside_header = any(
                other not in body_labels and other != header and
                any(re.search(r'\bgoto\s+' + re.escape(header) + r'\b', line)
                    for line in other_body)
                for other, other_body in nodes.items())
            if outside_header:
                continue
            if any(re.search(r'\bgoto\s+' + re.escape(exit_label) + r'\b', line)
                   for body_label in body_labels for line in nodes[body_label]):
                continue

            exit_line = labels[label_pos[exit_label]][1]
            start_offset = sum(map(len, lines[:header_line]))
            end_offset = sum(map(len, lines[:exit_line]))
            body_offset = sum(map(len, lines[:labels[pos + 1][1]]))
            loop_body = block[body_offset:end_offset]
            loop_body = re.sub(r'\bgoto\s+' + re.escape(header) + r'\b', 'break', loop_body)

            suffix = block[end_offset:]
            observed_after = any(re.search(r'\b' + re.escape(name) + r'\b', suffix)
                                 for name in outputs + [parsed.group('control')])
            if observed_after:
                continue
            loop_vars = ', '.join(outputs)
            loop_exprs = ', '.join((parsed.group('iterator'), parsed.group('state'),
                                    parsed.group('control')))
            indent = parsed.group('indent')
            replacement = (f'{indent}for {loop_vars} in {loop_exprs} do\n'
                           f'{indent}  repeat\n{loop_body}'
                           f'{indent}  until true\n{indent}end\n')
            edits = [(start_offset, end_offset, replacement)]
            for relay in relays:
                relay_pos = label_pos[relay]
                relay_start_line = labels[relay_pos][1]
                relay_end_line = (labels[relay_pos + 1][1]
                                  if relay_pos + 1 < len(labels) else len(lines))
                relay_start = sum(map(len, lines[:relay_start_line]))
                relay_end = sum(map(len, lines[:relay_end_line]))
                edits.append((relay_start, relay_end, ''))
            try:
                rewritten = _apply(block, edits)
            except Unsupported:
                continue
            if rewritten != block:
                prototype_edits.append((start, end, rewritten))
                rebuilt_count += 1
                candidate_found = True
                break
        if candidate_found:
            continue

    for start, end, replacement in reversed(prototype_edits):
        source = source[:start] + replacement + source[end:]
    report['generic_loops_rebuilt'] += rebuilt_count
    return source


def rebuild_numeric_loops(source, tree, report):
    """Rewrite only a completely closed, contiguous numeric-loop region."""
    setup_re = re.compile(r'^\s*(?P<counter>r\d+)\s*=\s*(?P<start>[^;\n]+);?\s*$')
    decrement_re = re.compile(
        r'^\s*(?P<counter>r\d+)\s*=\s*(?P=counter)\s*-\s*1;\s*goto\s+(?P<label>pc_\d+)\s*$')
    label_re = re.compile(r'^\s*::(?P<label>pc_\d+)::\s*$')
    step_re = re.compile(
        r'^\s*(?P<counter>r\d+)\s*=\s*(?P=counter)\s*\+\s*1;\s*'
        r'if\s+(?P=counter)\s*<=\s*(?P<limit>r\d+)\s+then\s+'
        r'(?P<value>r\d+)\s*=\s*(?P=counter);\s*goto\s+(?P<body>pc_\d+)\s+end\s*$')
    candidates, blockers, edits = [], [], []

    def significant_index(lines, index):
        while index < len(lines) and (not lines[index].strip() or
                                      lines[index].lstrip().startswith('--')):
            index += 1
        return index

    for _, start, end in _prototype_blocks(source):
        block = source[start:end]
        lines = block.splitlines(keepends=True)
        labels = {m.group('label'): i for i, line in enumerate(lines)
                  if (m := label_re.fullmatch(line.rstrip('\n')))}
        for decrement_index, decrement_line in enumerate(lines):
            decrement = decrement_re.fullmatch(decrement_line.rstrip('\n'))
            if not decrement:
                continue
            setup_index = decrement_index - 1
            setup = None
            while setup_index >= 0:
                text = lines[setup_index].strip()
                if not text or lines[setup_index].lstrip().startswith('--'):
                    setup_index -= 1
                    continue
                if label_re.fullmatch(lines[setup_index].rstrip('\n')) or re.search(
                        r'\b(?:goto|return|for|while|repeat)\b', text):
                    break
                match = setup_re.fullmatch(lines[setup_index].rstrip('\n'))
                if (match and match.group('counter') == decrement.group('counter') and
                        not re.search(r'\b' + re.escape(decrement.group('counter')) + r'\b',
                                      match.group('start'))):
                    setup = match
                    break
                if re.search(r'\b' + re.escape(decrement.group('counter')) + r'\b', text):
                    break
                setup_index -= 1
            label = decrement.group('label')
            step_index = significant_index(lines, labels.get(label, len(lines)) + 1)
            step = (step_re.fullmatch(lines[step_index].rstrip('\n'))
                    if step_index < len(lines) else None)
            if not step or step.group('counter') != decrement.group('counter'):
                continue
            candidate = (decrement.group(0).strip(), step.group(0).strip())
            candidates.append(candidate)
            reason = None
            if not setup or setup.group('counter') != decrement.group('counter'):
                reason = 'missing direct start assignment before decrement'
            body_label = step.group('body')
            body_label_index = labels.get(body_label)
            if reason is None and (body_label_index is None or
                                   body_label_index != significant_index(lines, step_index + 1)):
                reason = 'body not contiguous after the step'
            if reason is None:
                backedge = None
                for i in range(body_label_index + 1, len(lines)):
                    if label_re.fullmatch(lines[i].rstrip('\n')):
                        reason = 'body contains an internal label (split CFG)'
                        break
                    if re.fullmatch(r'\s*goto\s+' + re.escape(label) + r'\s*', lines[i].rstrip('\n')):
                        backedge = i
                        break
                    if re.search(r'\bgoto\s+pc_\d+\b', lines[i]):
                        reason = 'body has a goto leaving the proven region'
                        break
                if reason is None and backedge is None:
                    reason = 'body has no unique backedge'
            if reason is None:
                body = ''.join(lines[body_label_index + 1:backedge])
                counter, limit, value = (decrement.group('counter'),
                                         step.group('limit'), step.group('value'))
                if not body.strip():
                    reason = 'body is empty'
                elif re.search(r'\b(?:' + re.escape(counter) + '|' + re.escape(limit) + r')\s*=', body):
                    reason = 'counter or limit register is reassigned in body'
                elif len(re.findall(r'\bgoto\s+' + re.escape(body_label) + r'\b', block)) != 1:
                    reason = 'body has an additional incoming edge'
                else:
                    suffix_lines = lines[backedge + 1:]
                    suffix = ''.join(suffix_lines)
                    first_access = None
                    path_ambiguous = False
                    for suffix_line in suffix_lines:
                        code = suffix_line.split('--', 1)[0].strip()
                        if not code:
                            continue
                        if re.search(r'\b(?:goto|return|for|while|repeat)\b|::', code):
                            path_ambiguous = True
                        if re.search(r'\b' + re.escape(value) + r'\b', code):
                            first_access = code
                            break
                    if first_access:
                        write = re.fullmatch(r'\b' + re.escape(value) + r'\b\s*=\s*(.+)', first_access)
                        if (not write or re.search(r'\b' + re.escape(value) + r'\b', write.group(1)) or
                                path_ambiguous):
                            reason = 'loop variable is read after the loop'
                    if reason is None and re.search(r'\b(?:' + re.escape(counter) + '|' + re.escape(limit) + r')\s*=', suffix):
                        reason = 'counter or limit register is reassigned after loop'
                    if reason is None:
                        indent = re.match(r'^[ \t]*', lines[setup_index]).group(0)
                        replacement = (f'{indent}for {value} = {setup.group("start")}, {limit} do\n'
                                       f'{body}{indent}end\n')
                        edit_start = sum(map(len, lines[:setup_index]))
                        edit_end = sum(map(len, lines[:backedge + 1]))
                        edits.append((start + edit_start, start + edit_end, replacement))
                        report['numeric_loops_rebuilt'] += 1
            if reason is not None:
                blockers.append((candidate, reason))

    report['numeric_loop_candidates'] += len(candidates)
    report['numeric_loop_blockers'].extend(candidate for candidate, _ in blockers)
    report['numeric_loop_blocker_reasons'].extend(reason for _, reason in blockers)
    return _apply(source, edits) if edits else source


def remove_linear_gotos(source, tree, report):
    """Drop only a standalone goto whose target label is the next statement."""
    pattern = re.compile(
        r'(?m)^(?P<indent>[ \t]*)goto (?P<label>pc_\d+)[ \t]*\n'
        r'(?P<blanks>(?:[ \t]*\n)*)[ \t]*::(?P=label)::[ \t]*\n')
    edits = []
    for match in pattern.finditer(source):
        label = match.group('label')
        refs = re.findall(r'\bgoto\s+' + re.escape(label) + r'\b', source)
        if len(refs) == 1:
            edits.append((match.start(), match.end(), ''))
        else:
            goto_end = source.find('\n', match.start()) + 1
            edits.append((match.start(), goto_end, ''))
    report['linear_gotos_removed'] += len(edits)
    if edits:
        try:
            return _apply(source, edits)
        except Unsupported:
            report['linear_gotos_removed'] -= len(edits)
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
        # A bracketed field can delimit the next Lua token without whitespace,
        # for example `q["assert"]=q["assert"]end`. Dot syntax would merge the
        # field with that token (`q.assertend`) and change the token stream.
        if b + 1 < len(source) and (source[b + 1].isalnum() or source[b + 1] == '_'):
            continue
        edits.append((a - 1, b + 1, '.' + name))
    report['dot_fields'] += len(edits)
    return _apply(source, edits)


_DEAD_REG = re.compile(r'\br\d+\b')
_DEAD_ASSIGN = re.compile(r'^(?P<indent>[ \t]*)(?P<target>r\d+) = (?P<expr>[^\n]*?)[ \t]*;?[ \t]*$')
_PROTO_START = re.compile(r'^prototype_\d+ = function\b')


def _pure_expression(expr):
    """True for literals, registers and operators only: no calls, fields, tables or functions."""
    if ' -- ' in expr:
        left = expr.rsplit(' -- ', 1)[0]
        if left.count('"') % 2 == 0 and left.count("'") % 2 == 0:
            expr = left
        else:
            return False
    bare = re.sub(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'', '""', expr)
    if '--' in bare or '[' in bare or '{' in bare or ':' in bare or ';' in bare or ',' in bare:
        return False
    if not re.fullmatch(r'[\sA-Za-z0-9_+\-*/%^<>=~#().""]*', bare):
        return False
    if re.search(r'[A-Za-z_0-9"]\s*\(', bare) or re.search(r'[A-Za-z_]\s*\.\s*[A-Za-z_]', bare):
        return False
    return not re.search(r'\b(?:function|and|or|not)\b.*\bfunction\b|\bfunction\b', bare)


def _dead_chunk(lines, report):
    info = {}
    for i, line in enumerate(lines):
        if line.lstrip().startswith(('local ', '--')):
            continue
        match = _DEAD_ASSIGN.match(line)
        if match and _pure_expression(match.group('expr')):
            info[i] = (match.group('target'), set(_DEAD_REG.findall(match.group('expr'))))
    live, changed = set(), True
    declaration = re.compile(r'^\s*local\s+r\d+(?:\s*,\s*r\d+)*\s*$')
    for i, line in enumerate(lines):
        # Only a bare `local r1, r2` declaration is not a read; every other
        # `local x = {r8}` style line reads its registers.
        if i in info or declaration.match(line) or line.lstrip().startswith('--'):
            continue
        live.update(_DEAD_REG.findall(line))
    while changed:
        changed = False
        for target, used in info.values():
            if target in live and not used <= live:
                live |= used
                changed = True
    removed = {i for i, (target, _) in info.items() if target not in live}
    report['dead_stores_removed'] += len(removed)
    lines = [line for i, line in enumerate(lines) if i not in removed]
    # Unreferenced labels, empty `do end`, and a `do return end` that directly
    # follows an unconditional goto/return with no label between them.
    text = '\n'.join(lines)
    gotos = set(re.findall(r'\bgoto\s+([A-Za-z_][A-Za-z_0-9]*)', text))
    out, previous = [], ''
    for line in lines:
        stripped = line.strip()
        label = re.fullmatch(r'::([A-Za-z_][A-Za-z_0-9]*)::', stripped)
        if label and label.group(1) not in gotos:
            report['dead_labels_removed'] += 1
            continue
        if stripped == 'do end':
            report['dead_labels_removed'] += 1
            continue
        if stripped == 'do return end' and re.fullmatch(r'goto [A-Za-z_][A-Za-z_0-9]*|do return end|return\b.*', previous):
            report['unreachable_statements_removed'] += 1
            continue
        if stripped:
            previous = stripped
        out.append(line)
    return out


_FOLD_COND = re.compile(r'^(?P<indent>[ \t]*)if (?P<cond>[^\n]+?) then goto (?P<label>[A-Za-z_][A-Za-z0-9_]*) end[ \t]*$')
_FOLD_ASSIGN = re.compile(r'^[ \t]*(?P<target>r\d+) = (?P<expr>[^\n;]+?)[ \t]*;?[ \t]*$')
_FOLD_ATOM = r'(?:r\d+|-?\d+(?:\.\d+)?|true|false)'
_FOLD_BIN = re.compile(r'^(?P<a>' + _FOLD_ATOM + r') (?P<op>\+|-|\*|/|%|<=|>=|<|>|==|~=) (?P<b>' + _FOLD_ATOM + r')$')


def _fold_atom(text, env):
    if text in ('true', 'false'):
        return text == 'true'
    if re.fullmatch(r'r\d+', text):
        return env.get(text, _FOLD_UNKNOWN)
    return float(text) if '.' in text else int(text)


_FOLD_UNKNOWN = object()


def _fold_value(expr, env):
    expr = expr.strip()
    unary = re.fullmatch(r'-(r\d+)', expr)
    if unary:
        value = env.get(unary.group(1), _FOLD_UNKNOWN)
        return -value if isinstance(value, (int, float)) and not isinstance(value, bool) else _FOLD_UNKNOWN
    match = _FOLD_BIN.match(expr)
    if not match:
        return _fold_atom(expr, env) if re.fullmatch(_FOLD_ATOM, expr) else _FOLD_UNKNOWN
    a, b = _fold_atom(match.group('a'), env), _fold_atom(match.group('b'), env)
    op = match.group('op')
    numeric = all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (a, b))
    if op in ('==', '~='):
        if _FOLD_UNKNOWN in (a, b) or isinstance(a, bool) != isinstance(b, bool): return _FOLD_UNKNOWN
        return (a == b) if op == '==' else (a != b)
    if not numeric:
        return _FOLD_UNKNOWN
    try:
        return {'+': operator.add, '-': operator.sub, '*': operator.mul,
                '/': operator.truediv, '%': operator.mod, '<': operator.lt,
                '<=': operator.le, '>': operator.gt, '>=': operator.ge}[op](a, b)
    except ZeroDivisionError:
        return _FOLD_UNKNOWN


def _fold_condition(cond, env):
    negate = cond.startswith('not ')
    inner = cond[4:] if negate else cond
    value = _fold_value(inner, env)
    if value is _FOLD_UNKNOWN or (negate and not isinstance(value, bool) and not re.fullmatch(r'r\d+', inner)):
        return _FOLD_UNKNOWN
    if isinstance(value, (int, float)) and not isinstance(value, bool) and not re.search(r'[<>=~]', inner):
        value = True  # a number is truthy in Lua
    if not isinstance(value, bool):
        return _FOLD_UNKNOWN
    return (not value) if negate else value


def _fold_chunk(lines, report):
    """Fold register conditions whose value is known inside one straight-line region."""
    referenced = set(re.findall(r'\bgoto\s+([A-Za-z_][A-Za-z_0-9]*)', '\n'.join(lines)))
    env, out = {}, []
    for line in lines:
        stripped = line.strip()
        label = re.fullmatch(r'::([A-Za-z_][A-Za-z_0-9]*)::', stripped)
        if label:
            if label.group(1) in referenced:
                env = {}
            out.append(line); continue
        cond = _FOLD_COND.match(line)
        if cond:
            value = _fold_condition(cond.group('cond'), env)
            if value is True:
                out.append(cond.group('indent') + 'goto ' + cond.group('label'))
                report['opaque_conditions_folded'] += 1; continue
            if value is False:
                report['opaque_conditions_folded'] += 1; continue
            out.append(line); continue
        assign = _FOLD_ASSIGN.match(line)
        if assign and _pure_expression(assign.group('expr')):
            value = _fold_value(assign.group('expr'), env)
            if value is _FOLD_UNKNOWN: env.pop(assign.group('target'), None)
            else: env[assign.group('target')] = value
        else:
            for reg in re.findall(r'\br\d+\b', line):
                env.pop(reg, None)
        out.append(line)
    return out


_SIMPLE_JUNK = re.compile(r'^(?:r\d+ = [^\n]*|do return end|goto [A-Za-z_][A-Za-z_0-9]*)$')


def _drop_unreachable(lines, report):
    """After an unconditional goto/return with no label between, drop simple junk statements."""
    out, dead = [], False
    for line in lines:
        stripped = line.strip()
        if dead:
            if _SIMPLE_JUNK.match(stripped) and 'function' not in stripped:
                report['unreachable_statements_removed'] += 1; continue
            dead = False
        out.append(line)
        if re.fullmatch(r'goto [A-Za-z_][A-Za-z_0-9]*|do return end', stripped):
            dead = True
    return out


def _drop_fallthrough_goto(lines, report):
    out, i = [], 0
    while i < len(lines):
        match = re.fullmatch(r'goto ([A-Za-z_][A-Za-z_0-9]*)', lines[i].strip())
        if match:
            k = i + 1
            while k < len(lines) and not lines[k].strip(): k += 1
            if k < len(lines) and lines[k].strip() == '::' + match.group(1) + '::':
                report['linear_gotos_removed'] += 1; i += 1; continue
        out.append(lines[i]); i += 1
    return out


def fold_block_constants(source, tree, report):
    """Fold exact integer conditions in a bounded, closed register-only CFG.

    Unknown instructions, calls, captures, table/field access, nested blocks,
    and unsupported syntax reject the entire prototype. The analysis joins
    constants at control-flow merges, so one path alone cannot justify a fold.
    """
    lines = source.splitlines(keepends=True)
    output = list(lines)
    integer = r'(?:r\d+|-?\d+)'
    expression = re.compile(r'^' + integer + r'(?:\s*(?:\+|-|\*|/|%)\s*' + integer + r')?$')
    compare = re.compile(r'^(' + integer + r')\s*(==|~=|<=|>=|<|>)\s*(' + integer + r')$')
    assignment = re.compile(r'^\s*(r\d+)\s*=\s*(.*?)\s*$')
    label_re = re.compile(r'^::([A-Za-z_][A-Za-z0-9_]*)::$')
    goto_re = re.compile(r'^goto ([A-Za-z_][A-Za-z0-9_]*)$')
    branch_re = re.compile(r'^if (.*?) then goto ([A-Za-z_][A-Za-z0-9_]*) end$')
    prototypes = [i for i, line in enumerate(lines) if _PROTO_START.match(line)]
    for group, start in enumerate(prototypes):
        boundary = prototypes[group + 1] if group + 1 < len(prototypes) else len(lines)
        ends = [i for i in range(start + 1, boundary) if lines[i].strip() == 'end' and not lines[i][:1].isspace()]
        if len(ends) != 1:
            continue
        end = ends[0]
        body = lines[start + 1:end]
        if len(body) > 1024:
            continue
        commands, labels = [], {}
        valid, started = True, False
        declared, referenced = set(), set()
        for idx, line in enumerate(body):
            text = line.strip()
            if not text or text.startswith('--'):
                commands.append(('next', None)); continue
            local = re.fullmatch(r'local (r\d+(?:\s*,\s*r\d+)*)', text)
            if local:
                names = set(_DEAD_REG.findall(local.group(1)))
                if started or names & declared: valid = False; break
                declared.update(names)
                commands.append(('next', None)); continue
            started = True
            referenced.update(_DEAD_REG.findall(text))
            match = label_re.fullmatch(text)
            if match:
                if match.group(1) in labels: valid = False; break
                labels[match.group(1)] = idx
                commands.append(('next', None)); continue
            match = goto_re.fullmatch(text)
            if match:
                commands.append(('goto', match.group(1))); continue
            match = branch_re.fullmatch(text)
            if match and compare.fullmatch(match.group(1)):
                commands.append(('branch', (match.group(1), match.group(2)))); continue
            match = assignment.fullmatch(text)
            if match and expression.fullmatch(match.group(2)):
                commands.append(('assign', (match.group(1), match.group(2)))); continue
            if re.fullmatch(r'do return(?: r\d+)? end|return(?: r\d+)?', text):
                commands.append(('return', None)); continue
            valid = False; break
        if not valid or not referenced <= declared or any((kind == 'goto' and arg not in labels) or
                            (kind == 'branch' and arg[1] not in labels) for kind, arg in commands):
            continue
        if not commands:
            continue
        states, pending = {0: {}}, [0]
        steps = 0
        def join(old, new):
            return {key: value for key, value in old.items() if key in new and type(value) is type(new[key]) and value == new[key]}
        def safe_atom(text, env):
            if text.startswith('r'):
                return env.get(text, _FOLD_UNKNOWN)
            if len(text.lstrip('-')) > 16:
                return _FOLD_UNKNOWN
            value = int(text)
            return value if abs(value) <= 2**53 else _FOLD_UNKNOWN
        def exact_value(expr, env):
            match = re.fullmatch(r'(' + integer + r')\s*([+*/%\-])\s*(' + integer + r')', expr)
            if match:
                a, op, b = safe_atom(match.group(1), env), match.group(2), safe_atom(match.group(3), env)
                if type(a) is not int or type(b) is not int or (op in ('/', '%') and b == 0): return _FOLD_UNKNOWN
                if op == '/' and a % b: return _FOLD_UNKNOWN
                value = {'+': lambda: a+b, '-': lambda: a-b, '*': lambda: a*b,
                         '/': lambda: a//b, '%': lambda: a%b}[op]()
            else:
                value = safe_atom(expr, env)
            return value if type(value) is int and abs(value) <= 2**53 else _FOLD_UNKNOWN
        def exact_condition(expr, env):
            match = compare.fullmatch(expr)
            if not match:
                return _FOLD_UNKNOWN
            a, b = safe_atom(match.group(1), env), safe_atom(match.group(3), env)
            if any(type(value) is not int or abs(value) > 2**53 for value in (a, b)):
                return _FOLD_UNKNOWN
            return {'==': operator.eq, '~=': operator.ne, '<': operator.lt,
                    '<=': operator.le, '>': operator.gt, '>=': operator.ge}[match.group(2)](a, b)
        while pending:
            steps += 1
            if steps > 10000:
                valid = False; break
            idx = pending.pop()
            env = dict(states[idx])
            kind, arg = commands[idx]
            successors = []
            if kind == 'assign':
                target, value = arg
                result = exact_value(value, env)
                if result is _FOLD_UNKNOWN: env.pop(target, None)
                else: env[target] = result
            if kind == 'goto': successors = [labels[arg]]
            elif kind == 'branch':
                value = exact_condition(arg[0], env)
                if value is not False: successors.append(labels[arg[1]])
                if value is not True and idx + 1 < len(commands): successors.append(idx + 1)
            elif kind != 'return' and idx + 1 < len(commands): successors = [idx + 1]
            for dest in successors:
                updated = env if dest not in states else join(states[dest], env)
                if dest not in states or updated != states[dest]:
                    states[dest] = dict(updated)
                    pending.append(dest)
        if not valid:
            continue
        for idx, (kind, arg) in enumerate(commands):
            if kind != 'branch' or idx not in states:
                continue
            value = exact_condition(arg[0], states[idx])
            if value is not True and value is not False:
                continue
            line = body[idx]
            indent = line[:len(line) - len(line.lstrip())]
            newline = '\n' if line.endswith('\n') else ''
            output[start + 1 + idx] = indent + ('goto ' + arg[1] if value else '') + newline
            report['block_conditions_folded'] += 1
    return ''.join(output)


def remove_dead_code(source, tree, report):
    """Per-prototype dead-code sweep: fold register conditions known inside a
    straight-line region, drop unreachable junk after an unconditional jump,
    drop dead register stores, unreferenced labels and fallthrough gotos.

    A register store is dropped only when its right side has no calls, fields
    or tables and the register is never read except to feed other dead stores.
    Liveness is flow-insensitive per prototype, and constants are tracked only
    between referenced labels, so no write observable by another statement is
    removed and no loop back-edge is folded.
    """
    lines, out, i = source.split('\n'), [], 0
    while i < len(lines):
        if not _PROTO_START.match(lines[i]):
            out.append(lines[i]); i += 1; continue
        # A prototype ends at its LAST column-0 `end` before the next prototype;
        # an earlier column-0 `end` can belong to a nested block.
        nxt = i + 1
        while nxt < len(lines) and not _PROTO_START.match(lines[nxt]):
            nxt += 1
        j = nxt - 1
        while j > i and lines[j].rstrip() != 'end':
            j -= 1
        if j <= i:
            out.extend(lines[i:nxt]); i = nxt; continue
        out.append(lines[i])
        body = lines[i + 1:j]
        for _ in range(8):
            before = body
            body = _fold_chunk(body, report)
            body = _drop_unreachable(body, report)
            body = _drop_fallthrough_goto(body, report)
            body = _dead_chunk(body, report)
            if body == before: break
        out.extend(('  ' + l if not l[0].isspace() else l) for l in body if l.strip())
        out.append(lines[j])
        i = j + 1
    return '\n'.join(out)


def _walk_current_function(root):
    """Walk a statement without following any nested function body."""
    stack = [root]
    while stack:
        node = stack.pop()
        if isinstance(node, N.Node):
            if isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction)):
                continue
            yield node
            stack.extend(value for key, value in vars(node).items()
                         if not key.startswith('_') and key != 'comments')
        elif isinstance(node, (tuple, list)):
            stack.extend(node)


def _format_liveness(function):
    """Over-approximate top-level Lua goto flow; refuse ambiguous shapes."""
    body = function.body.body
    if len(body) > 4000:
        return None
    labels = {}
    for i, statement in enumerate(body):
        nodes = list(_walk_current_function(statement))
        if any(isinstance(node, (N.While, N.Repeat, N.Fornum, N.Forin, N.Break)) for node in nodes):
            return None
        nested_labels = [node for node in nodes if isinstance(node, N.Label)]
        if nested_labels and (len(nested_labels) != 1 or nested_labels[0] is not statement):
            return None
        if isinstance(statement, N.Label):
            if statement.id.id in labels:
                return None
            labels[statement.id.id] = i
    successors, reads, writes = [], [], []
    for i, statement in enumerate(body):
        nodes = list(_walk_current_function(statement))
        targets = [node.label.id for node in nodes if isinstance(node, N.Goto)]
        if any(target not in labels for target in targets):
            return None
        following = set(labels[target] for target in targets)
        if not isinstance(statement, (N.Goto, N.Return)) and i + 1 < len(body):
            following.add(i + 1)
        successors.append(following)
        if (type(statement) is N.Assign and len(statement.targets) == 1
                and len(statement.values) == 1 and isinstance(statement.targets[0], N.Name)):
            writes.append({statement.targets[0].id})
            reads.append({node.id for node in _walk_current_function(statement.values[0])
                          if isinstance(node, N.Name)})
        else:
            writes.append(set())
            reads.append({node.id for node in nodes if isinstance(node, N.Name)})
    captured = set()
    for node in _walk(function):
        if node is not function and isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction)):
            captured.update(child.id for child in _walk(node) if isinstance(child, N.Name))
    return successors, reads, writes, captured


def _format_dead_after(name, index, cfg, budget):
    """All paths after a call must overwrite a local before reading it."""
    if cfg is None or name in cfg[3]:
        return False
    successors, reads, writes, _ = cfg
    pending, seen = list(successors[index]), set()
    while pending:
        budget[0] -= 1
        if budget[0] < 0:
            return False
        i = pending.pop()
        if i in seen: continue
        seen.add(i)
        if name in reads[i]: return False
        if name not in writes[i]: pending.extend(successors[i])
    return True


def rename_and_format(source, tree, report):
    """Inline literal calls when temporary local writes are provably dead.

    Candidates are adjacent statements; global lookup and literal evaluation
    keep their order relative to the call. Reused registers require a bounded,
    conservative goto-flow check and must not be captured. Comments are kept.
    This does not establish equivalence to the original VM or debug hooks.
    """
    edits = []
    calls_inlined = 0
    literals = (N.String, N.Number, N.TrueExpr, N.FalseExpr, N.Nil)
    for prototype in tree.body.body:
        if (not isinstance(prototype, N.Assign) or len(prototype.targets) != 1
                or len(prototype.values) != 1 or not isinstance(prototype.targets[0], N.Name)
                or not re.fullmatch(r'prototype_\d+', prototype.targets[0].id)
                or not isinstance(prototype.values[0], N.AnonymousFunction)):
            continue
        function = prototype.values[0]
        names = Counter(n.id for n in _walk(function) if isinstance(n, N.Name))
        body = function.body.body
        cfg = _format_liveness(function)
        budget = [200000]
        declarations = Counter(target.id for node in body if isinstance(node, N.LocalAssign)
                               and not node.values for target in node.targets
                               if isinstance(target, N.Name) and re.fullmatch(r'r\d+', target.id))
        declaration_positions = {target.id: index for index, node in enumerate(body)
                                 if isinstance(node, N.LocalAssign) and not node.values
                                 for target in node.targets if isinstance(target, N.Name)}
        for index, node in enumerate(body):
            if (type(node) is not N.Assign or len(node.targets) != 1 or len(node.values) != 1
                    or not isinstance(node.targets[0], N.Name) or not isinstance(node.values[0], N.Name)):
                continue
            temporary, callee = node.targets[0].id, node.values[0].id
            if (not re.fullmatch(r'r\d+', temporary) or temporary == callee
                    or declarations[temporary] != 1 or declaration_positions[temporary] >= index):
                continue
            assignments, arguments, used = [], [], {temporary}
            cursor = index + 1
            while cursor < len(body) and len(assignments) < 8:
                candidate = body[cursor]
                if (type(candidate) is not N.Assign or len(candidate.targets) != 1
                        or len(candidate.values) != 1 or not isinstance(candidate.targets[0], N.Name)
                        or not isinstance(candidate.values[0], literals)):
                    break
                name = candidate.targets[0].id
                if (not re.fullmatch(r'r\d+', name) or name in used or name == callee
                        or declarations[name] != 1 or declaration_positions[name] >= index):
                    break
                pos = _range(candidate.values[0], source)
                if pos is None: break
                used.add(name)
                assignments.append((name, candidate))
                arguments.append(source[pos[0]:pos[1]])
                cursor += 1
            if cursor >= len(body): continue
            call = body[cursor]
            if (not isinstance(call, N.Call) or not isinstance(call.func, N.Name)
                    or call.func.id != temporary or len(call.args) != len(assignments)
                    or any(not isinstance(arg, N.Name) or arg.id != name
                           for arg, (name, _) in zip(call.args, assignments))):
                continue
            if any(names[name] != 3 and not _format_dead_after(name, cursor, cfg, budget)
                   for name in sorted(used)):
                continue
            sequence = [node] + [assignment for _, assignment in assignments]
            ranges = [_range(part, source) for part in sequence]
            call_range = _range(call, source)
            if not all(ranges) or call_range is None: continue
            # luaparser's Call range starts at its opening parenthesis rather
            # than at the callee. Verify the exact preceding register spelling.
            callee_start = call_range[0] - len(temporary)
            if callee_start < 0 or source[callee_start:call_range[0]] != temporary: continue
            gaps = [source[a[1]:b[0]] for a, b in zip(ranges, ranges[1:])]
            gaps.append(source[ranges[-1][1]:callee_start])
            if any(not re.fullmatch(r'(?:[ \t\r\n]|--[^\r\n]*(?:\r?\n|$))*', gap) for gap in gaps):
                continue
            call_text = source[call_range[0]:call_range[1]]
            if not call_text.startswith('(') or '--' in call_text: continue
            edits.extend((start, end, '') for start, end in ranges)
            edits.append((callee_start, call_range[1], callee + '(' + ', '.join(arguments) + ')'))
            calls_inlined += 1
    report['calls_inlined'] += calls_inlined
    report['format_changes'] += calls_inlined
    return _apply(source, edits)


PASSES = (('decoy', strip_lifter_noise), ('opaque', remove_opaque_predicates),
          ('resolve', resolve_placeholders), ('branches', reconstruct_branches), ('unflatten', unflatten_control_flow),
          ('states', unflatten_state_dispatchers),
          ('upvalues', bind_upvalues), ('loops', rebuild_loops),
          ('numeric-loops', rebuild_numeric_loops),
          ('linear', remove_linear_gotos), ('block-constants', fold_block_constants), ('deadcode', remove_dead_code),
          ('barrier', remove_runtime_barrier), ('expressions', clean_expressions),
          ('format', rename_and_format), ('entry', add_entry))

# Explicit opt-in quarantine; candidates retained as a reference.
QUARANTINE_CANDIDATES = frozenset({'decoy', 'resolve', 'states', 'upvalues', 'loops',
                                   'numeric-loops', 'linear', 'deadcode', 'barrier', 'entry'})
QUARANTINED = frozenset()
PASS_NAMES = frozenset(name for name, _ in PASSES)
QUARANTINE_NAMES = PASS_NAMES | {'close'}


def _checked_parse(source):
    try:
        return _parse(source)
    except (TimeoutError, MemoryError, RecursionError):
        raise
    except Exception as exc:
        raise Unsupported('invalid Lua syntax in cleanup') from exc


def validate_control_flow(tree, target='lua52'):
    """Conservatively validate lexical labels, jumps and loop breaks, without execution.

    Labels are visible only within their block and descendants in the same
    function. A jump must not enter the scope of a local. Lua's special rule
    for a label at a block's end is deliberately not used, so a few legal
    jumps may be rejected rather than misclassified. This checks syntax and
    lexical legality, not whether decoded VM edges or runtime effects are true.
    """
    if target not in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
        raise ValueError('unknown compatibility target')
    modern_ops = (N.BAndOp, N.BOrOp, N.BXorOp, N.BShiftLOp, N.BShiftROp, N.UBNotOp, N.FloorDivOp)
    nodes = list(_walk(tree))
    if target in ('lua51', 'lua52', 'luau') and any(isinstance(n, modern_ops) for n in nodes):
        raise Unsupported(f'{target}: operator outside supported compatibility subset')
    if target in ('lua51', 'lua52'):
        unsupported_escapes = 'xzu' if target == 'lua51' else 'u'
        for node in nodes:
            if isinstance(node, N.String) and node.delimiter in (N.StringDelimiter.SINGLE_QUOTE, N.StringDelimiter.DOUBLE_QUOTE):
                if any(match.group(1) in unsupported_escapes for match in re.finditer(r'\\(.)', node.raw, re.DOTALL)):
                    raise Unsupported(f'{target}: string escape outside supported compatibility subset')
    functions = (N.Function, N.LocalFunction, N.AnonymousFunction, N.Method)
    varargs = [True]  # Lua/Luau top-level chunks are variadic.
    jumps = []
    next_binding = [0]

    def binding():
        next_binding[0] += 1
        return next_binding[0]

    def visit(value, scope, active, loops):
        if isinstance(value, (list, tuple)):
            for item in value:
                visit(item, scope, active, loops)
        elif isinstance(value, functions):
            # Function labels and loop contexts are never shared with parents.
            varargs.append(any(isinstance(arg, N.Varargs) for arg in value.args))
            try:
                block(value.body, None, frozenset(), 0)
            finally:
                varargs.pop()
        elif isinstance(value, N.Dots):
            if not varargs[-1]:
                raise Unsupported('vararg used outside variadic function')
        elif isinstance(value, N.Block):
            block(value, scope, active, loops)
        elif isinstance(value, N.Node):
            for key, child in vars(value).items():
                if not key.startswith('_') and key != 'comments':
                    visit(child, scope, active, loops)

    def block(node, parent, inherited, loops):
        scope = {'parent': parent, 'labels': {}}
        active = set(inherited)
        for stmt in node.body:
            current = frozenset(active)
            if isinstance(stmt, N.Label):
                if target in ('lua51', 'luau'):
                    raise Unsupported(f'{target}: goto and labels are not supported')
                name = stmt.id.id
                ancestor = scope
                while ancestor is not None:
                    if name in ancestor['labels']:
                        raise Unsupported(f'duplicate visible label: {name}')
                    ancestor = ancestor['parent']
                scope['labels'][name] = current
            elif isinstance(stmt, N.Goto):
                if target in ('lua51', 'luau'):
                    raise Unsupported(f'{target}: goto and labels are not supported')
                jumps.append((stmt.label.id, scope, current))
            elif isinstance(stmt, N.Break):
                if not loops:
                    raise Unsupported('break outside loop')
            elif isinstance(stmt, N.LocalAssign):
                visit(stmt.values, scope, current, loops)
                active.update(binding() for _ in stmt.targets)
            elif isinstance(stmt, N.LocalFunction):
                visit(stmt, scope, current, loops)
                active.add(binding())
            elif isinstance(stmt, (N.While, N.Repeat)):
                visit(stmt.test, scope, current, loops)
                block(stmt.body, scope, current, loops + 1)
            elif isinstance(stmt, (N.Fornum, N.Forin)):
                for key, child in vars(stmt).items():
                    if not key.startswith('_') and key not in ('comments', 'body', 'target', 'targets'):
                        visit(child, scope, current, loops)
                targets = [stmt.target] if isinstance(stmt, N.Fornum) else stmt.targets
                loop_active = set(current)
                loop_active.update(binding() for _ in targets)
                block(stmt.body, scope, frozenset(loop_active), loops + 1)
            else:
                visit(stmt, scope, current, loops)

    block(tree.body, None, frozenset(), 0)
    for name, scope, active in jumps:
        while scope is not None and name not in scope['labels']:
            scope = scope['parent']
        if scope is None:
            raise Unsupported(f'no visible label for goto: {name}')
        if not scope['labels'][name].issubset(active):
            raise Unsupported(f'goto enters local scope: {name}')


def cleanup(source, disabled=(), quarantine=None):
    if not isinstance(source, str) or '\0' in source or len(source.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('invalid or oversized partial lift')
    quarantine = frozenset(quarantine or QUARANTINED) | getattr(disabled, 'quarantine', frozenset())
    disabled = frozenset(disabled)
    if disabled - (PASS_NAMES | {'close'}):
        raise ValueError('unknown cleanup pass')
    if quarantine - QUARANTINE_NAMES:
        raise ValueError('unknown quarantined cleanup pass')
    report = dict(decoys_removed=0, opaque_predicates_removed=0,
                  flattened_blocks_removed=0, fallthrough_gotos_removed=0, dot_fields=0,
                  upvalues_bound=0, numeric_loop_headers=0, generic_loop_headers=0,
                  numeric_loops_rebuilt=0, generic_loops_rebuilt=0,
                      numeric_loop_candidates=0, numeric_loop_blockers=[],
                      numeric_loop_blocker_reasons=[],
                  linear_gotos_removed=0,
                  registers_renamed=0, locals_added=0, calls_inlined=0,
                  comments_removed=0, format_changes=0,
                  barrier_removed=0, cfg_blocks=0, cfg_blocks_rewritten=0,
                  dispatcher_components=0, state_machines_unflattened=0,
                  unresolved_barriers=0,
                  entry_calls_added=0, entry_blocked=0, forward_declarations_verified=0,
                  forward_declarations_added=0, shared_cells_created=0,
                  shared_cells_bound=0, close_markers_removed=0,
                  dead_stores_removed=0, dead_labels_removed=0,
                  unreachable_statements_removed=0, opaque_conditions_folded=0, block_conditions_folded=0)
    report['placeholders_resolved'] = 0
    report['_close_enabled'] = 'close' not in disabled and 'close' not in quarantine
    report['structured_branches_rebuilt'] = 0
    report['quarantined_passes'] = sorted(quarantine)
    report['pass_readability'] = []
    tree = _checked_parse(source)
    validate_control_flow(tree, 'lua54')
    for name, transform in PASSES:
        if name in disabled or name in quarantine: continue
        before_metrics = readability_metrics(source)
        result = transform(source, tree, report)
        if result != source:
            if len(result.encode('utf8')) > MAX_OUTPUT: raise Unsupported('output size limit')
            tree = _checked_parse(result)
            source = result
        report['pass_readability'].append({
            'pass': name,
            'before': before_metrics,
            'after': readability_metrics(source),
        })
    if 'UNRESOLVED: runtime guards' in source:
        report['unresolved_barriers'] += 1
    report.pop('_close_enabled', None)
    validate_control_flow(tree, 'lua54')
    return source, report


def _line_count(source):
    return len(source.splitlines())


def readability_metrics(source):
    return {
        'lines': _line_count(source),
        'gotos': len(re.findall(r'\bgoto\s+[A-Za-z_][A-Za-z_0-9]*', source)),
        'labels': len(re.findall(r'::[A-Za-z_][A-Za-z_0-9]*::', source)),
        'register_identifiers': len(re.findall(r'\br\d+\b', source)),
        'table_pack_unpack': len(re.findall(r'\btable\.(?:pack|unpack)\b', source)),
    }


def _quarantine_names(value):
    names = value.split(',')
    valid = {name for name, _ in PASSES}
    if not all(name in valid for name in names):
        raise argparse.ArgumentTypeError('quarantine must be a comma-separated list of cleanup pass names')
    return frozenset(names)


class _DisabledOptions(set):
    """Carry CLI quarantine through callers that already pass disabled_options."""
    def __init__(self, values, quarantine):
        super().__init__(values)
        self.quarantine = quarantine


def add_options(parser):
    for name, _ in PASSES:
        parser.add_argument('--no-' + name, action='store_true', help='disable ' + name + ' cleanup pass')
    parser.add_argument('--no-close', action='store_true', help='preserve verified CLOSE marker statements')
    parser.add_argument('--quarantine', type=parse_quarantine_option, default=QUARANTINED,
                        metavar='NAME,...', help='skip named cleanup passes (comma-separated)')
    parser.add_argument('--report', action='store_true', help='print cleanup counts to stderr')


def parse_quarantine_option(value):
    if not value:
        return frozenset()
    names = value.split(',')
    if any(not name or name.strip() != name for name in names):
        raise argparse.ArgumentTypeError('quarantine names must be non-empty and have no surrounding spaces')
    if len(set(names)) != len(names):
        raise argparse.ArgumentTypeError('duplicate quarantine pass name')
    unknown = set(names) - QUARANTINE_NAMES
    if unknown:
        raise argparse.ArgumentTypeError('quarantine must be known pass names; unknown quarantine pass: ' + ', '.join(sorted(unknown)))
    return frozenset(names)


def disabled_options(args):
    disabled = {name for name, _ in PASSES if getattr(args, 'no_' + name.replace('-', '_'))}
    if args.no_close:
        disabled.add('close')
    return _DisabledOptions(disabled, args.quarantine)


def report_text(report):
    summary = ('Cleanup: decoys removed={decoys_removed}, opaque predicates removed={opaque_predicates_removed}, '
            'flattened blocks removed={flattened_blocks_removed}, structured branches={structured_branches_rebuilt}, '
            'redundant gotos removed={fallthrough_gotos_removed}, '
            'dot fields={dot_fields}, placeholders resolved={placeholders_resolved}, '
            'upvalues bound={upvalues_bound}, numeric loop headers={numeric_loop_headers}, '
            'generic loop headers={generic_loop_headers}, numeric loops rebuilt={numeric_loops_rebuilt}, '
            'generic loops rebuilt={generic_loops_rebuilt}, barrier removed={barrier_removed}, '
            'numeric loop candidates={numeric_loop_candidates}, '
            'linear gotos removed={linear_gotos_removed}, '
            'registers renamed={registers_renamed}, locals added={locals_added}, calls inlined={calls_inlined}, '
            'comments removed={comments_removed}, format changes={format_changes}, '
            'CFG blocks={cfg_blocks}, CFG blocks rewritten={cfg_blocks_rewritten}, '
            'dispatcher components={dispatcher_components}, state machines unflattened={state_machines_unflattened}, '
            'unresolved barriers={unresolved_barriers}. '
            'Entry calls added={entry_calls_added}, entry blocked={entry_blocked}, forward declarations verified={forward_declarations_verified}, '
            'forward declarations added={forward_declarations_added}, shared cells created={shared_cells_created}, '
            'shared cells bound={shared_cells_bound}, CLOSE markers removed={close_markers_removed}, '
            'dead stores removed={dead_stores_removed}, dead labels removed={dead_labels_removed}, '
            'unreachable statements removed={unreachable_statements_removed}, '
            'opaque conditions folded={opaque_conditions_folded}, block conditions folded={block_conditions_folded}. '
            'Verification: not run; input is untrusted.').format(**report)
    metric_lines = [f"Readability ({item['pass']}): before={item['before']} after={item['after']}"
                    for item in report.get('pass_readability', [])]
    if report.get('quarantined_passes'):
        metric_lines.append('Quarantined (not run): ' + ', '.join(report['quarantined_passes']))
    for index, (setup, step) in enumerate(report.get('numeric_loop_blockers', [])):
        reasons = report.get('numeric_loop_blocker_reasons', [])
        reason = reasons[index] if index < len(reasons) else 'proof prerequisite failed'
        metric_lines.append(f"Numeric loop not rebuilt ({reason}): {setup} ... {step}")
    return summary + '\n' + '\n'.join(metric_lines)


PROTOTYPE_DECLARATION = re.compile(r'(?m)^prototype_[0-9]+\s*=')


def validate_partial_lift(source):
    """Require a top-level prototype_N function definition, not a VM wrapper.

    The cheap textual gate runs first: a VM wrapper has no ``prototype_N =``
    statement at the start of a line, so it is rejected before the ANTLR lexer
    and parser are started at all. Only a text that could pass is parsed, and
    the parse result remains authoritative. This gate can only turn a doomed
    parse into an early rejection; it never accepts text the parse rejects.
    """
    if not isinstance(source, str) or not PROTOTYPE_DECLARATION.search(source):
        raise Unsupported('unsupported format: expected a prototype_N function definition')
    try:
        tree = _checked_parse(source)
    except Unsupported as exc:
        raise Unsupported('unsupported format: expected a Lua partial lift') from exc
    for node in tree.body.body:
        if isinstance(node, N.Assign):
            for target, value in zip(node.targets, node.values):
                if (isinstance(target, N.Name) and re.fullmatch(r'prototype_\d+', target.id)
                        and isinstance(value, N.AnonymousFunction)):
                    return
    raise Unsupported('unsupported format: expected a prototype_N function definition')


def conditional_safety_quarantine(source, requested=()):
    """Only force the barrier; preserve uncertainty when unresolved code exists.

    The old transformations are assumptions, not proofs. If any unresolved
    placeholder is used, or a lifter error marker exists, retain all of the
    potentially destructive passes. This syntactic gate is conservative but is
    not a proof that marker-free input has the original VM's semantics.
    """
    tree = _checked_parse(source)
    nodes = list(_walk(tree))
    declaration_targets = {id(target) for node in nodes if isinstance(node, N.LocalAssign)
                           for target in node.targets if isinstance(target, N.Name)}
    uses_placeholder = any(isinstance(node, N.Name) and node.id.startswith('UNRESOLVED_')
                           and id(node) not in declaration_targets for node in nodes)
    markers = any(isinstance(node, N.Call) and isinstance(node.func, N.Name) and node.func.id == 'error'
                  and len(node.args) == 1 and isinstance(node.args[0], N.String)
                  and node.args[0].s.startswith(b'UNRESOLVED:')
                  and node.args[0].s != b'UNRESOLVED: runtime guards and environment have not been recovered'
                  for node in nodes)
    def trivial_body(body):
        for stmt in body.body:
            if isinstance(stmt, N.SemiColon):
                continue
            if (isinstance(stmt, N.LocalAssign) and not stmt.values
                    and all(isinstance(target, N.Name) for target in stmt.targets)):
                continue
            if isinstance(stmt, N.Return) and not stmt.values:
                continue
            if isinstance(stmt, N.Do) and trivial_body(stmt.body):
                continue
            return False
        return True

    # The existing aggressive passes are not generally proven. Their opt-in
    # default is currently allowed only on an intentionally tiny shape. Any
    # unfamiliar top-level effect or nontrivial prototype uses the old safe
    # quarantine rather than treating absence of a marker as proof.
    trivial = True
    for stmt in tree.body.body:
        if isinstance(stmt, N.SemiColon):
            continue
        if (isinstance(stmt, N.LocalAssign) and not stmt.values
                and all(isinstance(t, N.Name) for t in stmt.targets)):
            continue
        if (type(stmt) is N.Assign and len(stmt.targets) == len(stmt.values) == 1
                and isinstance(stmt.targets[0], N.Name)
                and re.fullmatch(r'prototype_\d+', stmt.targets[0].id)
                and isinstance(stmt.values[0], N.AnonymousFunction)
                and trivial_body(stmt.values[0].body)):
            continue
        if (isinstance(stmt, N.Call) and isinstance(stmt.func, N.Name) and stmt.func.id == 'error'
                and len(stmt.args) == 1 and isinstance(stmt.args[0], N.String)
                and stmt.args[0].s == b'UNRESOLVED: runtime guards and environment have not been recovered'):
            continue
        trivial = False
        break
    protected = set(requested) | {'barrier'}
    if uses_placeholder or markers or not trivial:
        protected.update(('decoy', 'resolve', 'upvalues', 'entry', 'deadcode'))
    elif re.search(r'(?m)^-- UNRESOLVED entry\b', source):
        protected.add('entry')
    return protected


def _ensure_safety_barrier(source):
    """Add a top-level stop if the exact lifter stop is not already first."""
    tree = _checked_parse(source)
    first = tree.body.body[0] if tree.body.body else None
    if (isinstance(first, N.Call) and isinstance(first.func, N.Name) and first.func.id == 'error'
            and len(first.args) == 1 and isinstance(first.args[0], N.String)
            and first.args[0].s == b'UNRESOLVED: runtime guards and environment have not been recovered'):
        return source
    return ('-- READING CANDIDATE ONLY; NOT VERIFIED EQUIVALENT.\n'
            'error("UNRESOLVED: runtime guards and environment have not been recovered")\n' + source)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static cleanup of a partial Lua lift; never runs Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    add_options(parser)
    args = parser.parse_args(argv)
    try:
        if args.output.suffix.lower() != '.lua' or args.input.resolve() == args.output.resolve():
            raise Unsupported('input and .lua output must be different')
        if args.input.stat().st_size > MAX_OUTPUT: raise Unsupported('input size limit')
        with _cli_budget():
            source = args.input.read_text(encoding='utf8')
            validate_partial_lift(source)
            protected = conditional_safety_quarantine(source, args.quarantine)
            output, report = cleanup(source, disabled=disabled_options(args), quarantine=protected)
            output = _ensure_safety_barrier(output)
            report['unresolved_barriers'] = max(1, report['unresolved_barriers'])
            validate_control_flow(_checked_parse(output), 'lua52')
            with args.output.open('x', encoding='utf8', newline='\n') as f:
                f.write(output)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Cleanup failed: {exc}\n')
    if args.report:
        import sys
        print(report_text(report), file=sys.stderr)


if __name__ == '__main__':
    main()
