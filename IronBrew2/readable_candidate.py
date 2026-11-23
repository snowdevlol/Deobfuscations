# SPDX-License-Identifier: AGPL-3.0-only
"""Conservative AST-only presentation of an already accepted source candidate.

This is not a Lua optimizer for arbitrary source. It accepts only the output of
source_candidate.recover and preserves the VM's environment and unpack calls.
"""
from __future__ import annotations

from collections import Counter
import dataclasses

from image import A, InvalidImage, parse_source
from luastdeob.printer import Printer
from source_candidate import MAX_OUTPUT, lua_string, _match

MAX_INLINE_ARITY = 16
MAX_INLINE_LOOKAHEAD = 64
MAX_INLINE_ATTEMPTS = 1000


class SafePrinter(Printer):
    def expr(self, expr, limit=0):
        if isinstance(expr, A.String):
            return lua_string(expr.value)
        if isinstance(expr, A.Number) and expr.raw:
            return expr.raw
        return super().expr(expr, limit)


def is_register(name):
    return (len(name) > 1 and name[0] == 'r' and name[1:].isascii()
            and name[1:].isdigit() and str(int(name[1:])) == name[1:]
            and int(name[1:]) <= 255)


def straight_line_flow(tree, regs):
    """Conservative per-block def/use links; control-flow boundaries kill facts.

    Offsets are lexical statement indices in a block, not execution time or
    whole-function liveness. Only links with a local reaching definition inside
    that segment are reported. No optimization depends on this analysis.
    """
    info = {r: {'linked_reads': 0, 'unresolved_reads': 0, 'definitions': 0,
                'longest_statement_span': 0} for r in regs}

    def names(nodes):
        return [n.name for value in nodes for n in A.walk(value)
                if isinstance(n, A.Name) and n.name in regs]

    for block in (n for n in A.walk(tree) if isinstance(n, A.Block)):
        definitions = {}
        for offset, stmt in enumerate(block.stmts):
            if isinstance(stmt, A.Assign):
                reads = names(stmt.values + [t for t in stmt.targets if not isinstance(t, A.Name)])
                writes = [t.name for t in stmt.targets if isinstance(t, A.Name) and t.name in regs]
            elif isinstance(stmt, A.LocalAssign):
                reads, writes = names(stmt.values), [n for n in stmt.names if n in regs and stmt.values]
            elif isinstance(stmt, (A.CallStat, A.Return)):
                reads, writes = names([stmt]), []
            else:
                definitions.clear()
                continue
            for reg in reads:
                if reg in definitions:
                    info[reg]['linked_reads'] += 1
                    span = offset - definitions[reg]
                    info[reg]['longest_statement_span'] = max(info[reg]['longest_statement_span'], span)
                else:
                    info[reg]['unresolved_reads'] += 1
            for reg in writes:
                info[reg]['definitions'] += 1
                definitions[reg] = offset
            # Calls can invoke arbitrary code; avoid assumptions beyond them.
            if isinstance(stmt, (A.CallStat, A.Return)) or any(isinstance(n, (A.Call, A.MethodCall)) for n in A.walk(stmt)):
                definitions.clear()
    return info


def inspect_registers(tree):
    """Lexical uses/writes, not CFG liveness or inferred original names."""
    declarations = [s for s in tree.stmts if isinstance(s, A.LocalAssign)
                    and s.names and all(is_register(n) for n in s.names) and not s.values]
    if len(declarations) > 1:
        raise InvalidImage('ambiguous generated register declaration')
    regs = set(declarations[0].names if declarations else [])
    occurrences = Counter(n.name for n in A.walk(tree) if isinstance(n, A.Name) and n.name in regs)
    writes = Counter()
    loop_writes = Counter()
    for node in A.walk(tree):
        if isinstance(node, A.Assign):
            for target in node.targets:
                if isinstance(target, A.Name) and target.name in regs:
                    writes[target.name] += 1
                    if len(node.targets) == len(node.values) == 1 and isinstance(node.values[0], A.Name) and node.values[0].name == '_index':
                        loop_writes[target.name] += 1
    flow = straight_line_flow(tree, regs)
    result = []
    for reg in sorted(regs, key=lambda x: int(x[1:])):
        loop_role = writes[reg] > 0 and writes[reg] == loop_writes[reg]
        result.append({'register': reg, 'name': ('ib_loop_index_' if loop_role else 'ib_slot_') + reg[1:],
                       'role': 'numeric-loop-visible-index' if loop_role else 'vm-register-slot',
                       'lexical_reads': occurrences[reg] - writes[reg], 'lexical_writes': writes[reg],
                       'lifetime': 'not-inferred-across-control-flow',
                       'straight_line_flow': flow[reg]})
    return result


def _simple_literal_assignment(stmt):
    return (isinstance(stmt, A.Assign) and len(stmt.targets) == len(stmt.values) == 1
            and isinstance(stmt.targets[0], A.Name) and is_register(stmt.targets[0].name)
            and isinstance(stmt.values[0], (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String)))


def eliminate_adjacent_overwrites(tree):
    """Remove only a pure literal write immediately overwritten by a literal write.

    We never cross a statement, branch, loop or call, and only touch generated
    register locals. No expression, library operation or possible metamethod is
    eliminated. Observability of debugger/local allocation is out of scope as
    with the rest of source recovery.
    """
    removed = 0
    for block in (node for node in A.walk(tree) if isinstance(node, A.Block)):
        output = []
        for stmt in block.stmts:
            if (output and _simple_literal_assignment(output[-1]) and _simple_literal_assignment(stmt)
                    and output[-1].targets[0].name == stmt.targets[0].name):
                output.pop()
                removed += 1
            output.append(stmt)
        block.stmts = output
    return removed


def _overwritten_before_read(stmts, reg):
    """Require an unconditional straight-line overwrite, not merely block exit."""
    for stmt in stmts:
        if isinstance(stmt, (A.If, A.While, A.Repeat, A.NumericFor, A.GenericFor, A.Do, A.Break, A.Return)):
            return False
        if (isinstance(stmt, A.Assign) and len(stmt.targets) == 1
                and isinstance(stmt.targets[0], A.Name) and stmt.targets[0].name == reg):
            return not any(isinstance(n, A.Name) and n.name == reg for n in A.walk(stmt.values))
        if any(isinstance(n, A.Name) and n.name == reg for n in A.walk(stmt)):
            return False
    return False


def inline_global_call_setups(tree, regs):
    """Inline an exact, adjacent VM call setup without removing lookup or unpack.

    The only moved effectful operation is the same environment lookup, moved
    across pure local/literal assignments; Lua evaluates the callable before
    its arguments. All removed register definitions must be overwritten before
    another read, or be dead at top-level function exit. We never assume an
    environment value, unpack implementation, or function behavior.
    """
    converted = 0
    attempts = 0
    blocks = [node for node in A.walk(tree) if isinstance(node, A.Block)]
    for block in blocks:
        i = 0
        while i < len(block.stmts):
            stmt = block.stmts[i]
            if not isinstance(stmt, A.CallStat) or not isinstance(stmt.call, A.Call):
                i += 1; continue
            attempts += 1
            if attempts > MAX_INLINE_ATTEMPTS:
                return converted
            call = stmt.call
            if not isinstance(call.func, A.Name) or call.func.name not in regs or len(call.args) != 1:
                i += 1; continue
            unpack = call.args[0]
            if (not isinstance(unpack, A.Call) or not isinstance(unpack.func, A.Name)
                    or unpack.func.name != '_unpack' or len(unpack.args) != 3
                    or not isinstance(unpack.args[0], A.Table)
                    or not isinstance(unpack.args[1], A.Number) or unpack.args[1].value != 1
                    or not isinstance(unpack.args[2], A.Number)):
                i += 1; continue
            table = unpack.args[0]
            args = table.array_items
            if (table.hash_items or unpack.args[2].value != len(args) or not args or len(args) > MAX_INLINE_ARITY
                    or not all(isinstance(arg, A.Name) and arg.name in regs for arg in args)
                    or i < len(args) + 1):
                i += 1; continue
            targets = [call.func.name] + [arg.name for arg in args]
            if len(set(targets)) != len(targets):
                i += 1; continue
            setup = block.stmts[i-len(targets):i]
            if not all(isinstance(s, A.Assign) and len(s.targets) == len(s.values) == 1
                       and isinstance(s.targets[0], A.Name) and s.targets[0].name == name
                       for s, name in zip(setup, targets)):
                i += 1; continue
            lookup = setup[0].values[0]
            if not (isinstance(lookup, A.Index) and isinstance(lookup.obj, A.Name) and lookup.obj.name == '_env'
                    and isinstance(lookup.key, A.String)):
                i += 1; continue
            vals = [s.values[0] for s in setup[1:]]
            pure = (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String)
            if not all(isinstance(v, pure) or (isinstance(v, A.Name) and v.name in regs and v.name not in targets)
                       for v in vals):
                i += 1; continue
            remaining = len(block.stmts) - i - 1
            suffix = block.stmts[i+1:i+1+MAX_INLINE_LOOKAHEAD]
            # A truncated suffix cannot establish that a top-level local is dead.
            dead = (_dead_until_overwritten if block is tree and remaining <= MAX_INLINE_LOOKAHEAD
                    else _overwritten_before_read)
            if not all(dead(suffix, reg) for reg in targets):
                i += 1; continue
            call.func = lookup
            table.array_items = vals
            del block.stmts[i-len(targets):i]
            i -= len(targets)
            converted += 1
            i += 1
    return converted


def _mentions_temp_outside_nested_loops(value):
    """Nested reconstructed loops shadow both temporaries after their initializer."""
    if isinstance(value, A.Name):
        return value.name in ('_step', '_index')
    if isinstance(value, A.While):
        stmts = value.body.stmts
        if (len(stmts) < 2 or not isinstance(stmts[0], A.LocalAssign)
                or stmts[0].names != ['_step'] or not isinstance(stmts[1], A.LocalAssign)
                or stmts[1].names != ['_index']):
            return True
        # The first initializer runs before the nested _step binding exists.
        return (_mentions_temp_outside_nested_loops(value.cond)
                or _mentions_temp_outside_nested_loops(stmts[0].values)
                or any(isinstance(n, A.Name) and n.name == '_index' for n in A.walk(stmts[1].values)))
    if isinstance(value, A.Node):
        return any(_mentions_temp_outside_nested_loops(getattr(value, f.name)) for f in dataclasses.fields(value) if f.name != 'line')
    if isinstance(value, (list, tuple)):
        return any(_mentions_temp_outside_nested_loops(item) for item in value)
    return False


def _dead_until_overwritten(stmts, reg):
    for stmt in stmts:
        if (isinstance(stmt, A.Assign) and len(stmt.targets) == 1
                and isinstance(stmt.targets[0], A.Name) and stmt.targets[0].name == reg):
            return not any(isinstance(n, A.Name) and n.name == reg for n in A.walk(stmt.values))
        if any(isinstance(n, A.Name) and n.name == reg for n in A.walk(stmt)):
            return False
    return True


def rewrite_fixed_numeric_loops(tree, regs):
    """Rewrite only top-level, positive-step, small integer loop patterns.

    Matched VM setup must have three literal bounds, an exact generated loop
    header, no control-register access in the body, and an index register dead
    until overwritten after the loop. Dynamic bounds/steps, escaped control
    registers, ambiguous scopes, and other patterns remain unchanged.
    """
    if len(regs) > 100:  # reserve Lua 5.1 locals for hidden for-loop registers
        return 0
    all_names = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
    all_names.update(n for node in A.walk(tree) if isinstance(node, A.LocalAssign) for n in node.names)
    count = 0
    for i, loop in enumerate(tree.stmts):
        if not isinstance(loop, A.While) or not isinstance(loop.cond, A.TrueLit) or i < 4:
            continue
        init = tree.stmts[i-4:i-1]
        if not all(_simple_literal_assignment(s) and isinstance(s.values[0], A.Number) for s in init):
            continue
        values = [s.values[0].value for s in init]
        if any(not isinstance(v, (int, float)) or not -10000 <= v <= 10000 or int(v) != v for v in values) or values[2] <= 0:
            continue
        a, limit, step = [s.targets[0].name for s in init]
        if not (is_register(a) and limit == 'r' + str(int(a[1:]) + 1) and step == 'r' + str(int(a[1:]) + 2)):
            continue
        index = 'r' + str(int(a[1:]) + 3)
        if index not in regs or not _dead_until_overwritten(tree.stmts[i+1:], a):
            continue
        prep = parse_source(f'{a} = {a} - {step}'.encode()).stmts[0]
        bindings = {n: n for n in (a, limit, step, index)}
        if not _match(prep, tree.stmts[i-1], bindings, set()):
            continue
        header = parse_source((f'while true do local _step = {step}; local _index = {a} + _step; '
            f'{a} = _index; if _step > 0 then if not (_index <= {limit}) then break end '
            f'else if not (_index >= {limit}) then break end end; {index} = _index end').encode()).stmts[0]
        if len(loop.body.stmts) < 5 or not _match(A.Block(header.body.stmts), A.Block(loop.body.stmts[:5]), bindings, set()):
            continue
        body = loop.body.stmts[5:]
        if any(isinstance(n, A.Name) and n.name in (a, limit, step) for n in A.walk(body)):
            continue
        if _mentions_temp_outside_nested_loops(body):
            continue
        iterator = 'ib_for_' + str(count)
        if iterator in all_names:
            continue
        all_names.add(iterator)
        assignment = A.Assign([A.Name(index)], [A.Name(iterator)])
        tree.stmts[i] = A.NumericFor(iterator, init[0].values[0], A.Name(limit), A.Name(step), A.Block([assignment] + body))
        count += 1
    return count


def render(raw, level):
    if level not in ('raw', 'reconstructed', 'optimized'):
        raise InvalidImage('invalid source level')
    tree = parse_source(raw.encode('utf-8'))
    inferred = inspect_registers(tree)
    for item in inferred:
        item['emitted_name'] = item['register'] if level == 'raw' else item['name']
    loops = rewrite_fixed_numeric_loops(tree, {item['register'] for item in inferred}) if level != 'raw' else 0
    removed = eliminate_adjacent_overwrites(tree) if level == 'optimized' else 0
    inlined = inline_global_call_setups(tree, {item['register'] for item in inferred}) if level == 'optimized' else 0
    if level != 'raw':
        mapping = {item['register']: item['name'] for item in inferred}
        existing = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
        existing.update(name for node in A.walk(tree) if isinstance(node, A.LocalAssign) for name in node.names)
        if set(mapping.values()) & existing:
            raise InvalidImage('generated variable name collision')
        for node in A.walk(tree):
            if isinstance(node, A.Name) and node.name in mapping:
                node.name = mapping[node.name]
            elif isinstance(node, A.LocalAssign):
                node.names = [mapping.get(n, n) for n in node.names]
        result = '-- Unverified source candidate; inferred VM-slot names, not original names.\n' + SafePrinter().to_source(tree)
    else:
        result = raw
    if len(result.encode('utf-8')) > MAX_OUTPUT:
        raise InvalidImage('source candidate exceeds output limit')
    report = {
        'level': level,
        'feature_counts_scope': 'syntactic AST counts; includes generated runtime scaffolding',
        'successfully_recovered_features': {
            'conditionals': sum(isinstance(n, A.If) for n in A.walk(tree)),
            'while_loops': sum(isinstance(n, A.While) for n in A.walk(tree)),
            'numeric_for_loops': sum(isinstance(n, A.NumericFor) for n in A.walk(tree)),
            'breaks': sum(isinstance(n, A.Break) for n in A.walk(tree)),
            'returns': sum(isinstance(n, A.Return) for n in A.walk(tree)),
        },
        'inferred_variables': inferred,
        'register_analysis': 'conservative per-block def-use links; no CFG liveness or lifetime splitting',
        'control_flow_confidence': 'heuristic; bounded patterns only',
        'semantic_equivalence_status': 'not verified',
        'unresolved_instructions': 'none on accepted paths; unvisited words not classified',
        'optimizations': {'adjacent_overwritten_literal_writes_removed': removed,
                          'fixed_numeric_for_loops_reconstructed': loops,
                          'global_call_setups_inlined': inlined},
        'effectful_operations_preserved': ['environment lookups', 'unpack', 'calls', 'metamethod-capable operations'],
    }
    return result, report
