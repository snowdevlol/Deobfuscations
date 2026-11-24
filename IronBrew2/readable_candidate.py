# SPDX-License-Identifier: AGPL-3.0-only
"""Conservative AST-only presentation of an already accepted source candidate.

This is not a Lua optimizer for arbitrary source. It accepts only the output of
source_candidate.recover and preserves the VM's environment and unpack calls.
"""
from __future__ import annotations

from collections import Counter
import copy
import dataclasses
import math

from image import A, InvalidImage, parse_source
from luastdeob.printer import Printer
from luastdeob.lexer import KEYWORDS
from source_candidate import MAX_OUTPUT, lua_string, _match
from register_flow import analyze as analyze_liveness
from candidate_validation import validate_source_structure
from source_cleaner import inline_literal_environment, remove_trailing_empty_return, clean_assuming_standard_runtime

MAX_INLINE_ARITY = 16
MAX_INLINE_ATTEMPTS = 1000
MAX_INLINE_FLOW_REFRESHES = 128
MAX_PROVEN_WRAPPERS = 32
MAX_LOOP_CANDIDATES = 512
MAX_LOOP_REWRITES = 128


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


def _simple_literal_assignment(stmt, regs):
    return (isinstance(stmt, A.Assign) and len(stmt.targets) == len(stmt.values) == 1
            and isinstance(stmt.targets[0], A.Name) and stmt.targets[0].name in regs
            and isinstance(stmt.values[0], (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String)))


def eliminate_adjacent_overwrites(tree, regs):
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
            if (output and _simple_literal_assignment(output[-1], regs) and _simple_literal_assignment(stmt, regs)
                    and output[-1].targets[0].name == stmt.targets[0].name):
                output.pop()
                removed += 1
            output.append(stmt)
        block.stmts = output
    return removed


def eliminate_dead_literal_assignments(tree, regs):
    """Remove dead register writes only when their entire RHS is a literal."""
    flow = analyze_liveness(tree, regs, include_statements=True)
    if flow['status'] != 'conservative-structured-may-liveness':
        return 0
    removed = 0
    for block in (node for node in A.walk(tree) if isinstance(node, A.Block)):
        keep = []
        for stmt in block.stmts:
            live = flow['_live_after'].get(id(stmt))
            if (_simple_literal_assignment(stmt, regs) and live is not None
                    and stmt.targets[0].name not in live):
                removed += 1
            else:
                keep.append(stmt)
        block.stmts = keep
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


def inline_global_call_setups(tree, regs, iterator_names=()):
    """Inline an exact, adjacent VM call setup without removing lookup or unpack.

    The only moved effectful operation is the same environment lookup, moved
    across pure local/literal assignments; Lua evaluates the callable before
    its arguments. Each removed register must be absent from the conservative
    structured live-after set, including loop backedges and breaks. We never
    assume an environment value, unpack implementation, or function behavior.
    """
    converted = 0
    attempts = 0
    flow = analyze_liveness(tree, regs, include_statements=True)
    if flow['status'] != 'conservative-structured-may-liveness':
        return 0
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
            if not all(isinstance(v, pure) or (isinstance(v, A.Name) and v.name in (regs | set(iterator_names)) and v.name not in targets)
                       for v in vals):
                i += 1; continue
            live_after = flow['_live_after'].get(id(stmt))
            if live_after is None or not set(targets).isdisjoint(live_after):
                i += 1; continue
            call.func = lookup
            table.array_items = vals
            del block.stmts[i-len(targets):i]
            i -= len(targets)
            converted += 1
            i += 1
            if converted >= MAX_INLINE_FLOW_REFRESHES:
                return converted
            # Recompute after every rewrite so no later decision relies on a
            # stale use/def graph, including loop backedges.
            flow = analyze_liveness(tree, regs, include_statements=True)
            if flow['status'] != 'conservative-structured-may-liveness':
                return converted
    return converted


def inline_proven_unpack_wrappers(tree):
    """Inline literal-table calls to a locally proven, fixed-index extractor.

    No assumptions are made about the built-in unpack, table.unpack, globals,
    custom functions, table metatables or multiple returns. Only a local
    function whose *entire* body is a return of constant numeric indexes of
    its first parameter is eligible. Table fields and range arguments must be
    plain literals. This restricted proof preserves result count and nils.
    """
    candidates = {}
    for stmt in tree.stmts:
        if (not isinstance(stmt, A.LocalAssign) or len(stmt.names) != 1
                or len(stmt.values) != 1 or not isinstance(stmt.values[0], A.Function)):
            continue
        name, fn = stmt.names[0], stmt.values[0]
        if (not fn.params or len(set(fn.params)) != len(fn.params) or fn.is_vararg
                or len(fn.body.stmts) != 1 or not isinstance(fn.body.stmts[0], A.Return)):
            continue
        indices = []
        for value in fn.body.stmts[0].values:
            if not (isinstance(value, A.Index) and isinstance(value.obj, A.Name)
                    and value.obj.name == fn.params[0] and isinstance(value.key, A.Number)
                    and type(value.key.value) in (int, float) and math.isfinite(value.key.value)
                    and value.key.value == int(value.key.value)
                    and 1 <= value.key.value <= MAX_INLINE_ARITY):
                break
            indices.append(int(value.key.value))
        else:
            if len(indices) <= MAX_INLINE_ARITY:
                candidates[name] = (stmt, indices)
                if len(candidates) >= MAX_PROVEN_WRAPPERS:
                    break
    converted = 0
    for name, (declaration, indices) in candidates.items():
        # Reject all lexical shadowing and mutation, including nested closures.
        unsafe = any((isinstance(n, A.Assign) and any(isinstance(t, A.Name) and t.name == name for t in n.targets))
                     or (isinstance(n, A.LocalAssign) and n is not declaration and name in n.names)
                     or (isinstance(n, A.Function) and name in n.params)
                     or (isinstance(n, A.FunctionStat) and isinstance(n.target, A.Name) and n.target.name == name)
                     or (isinstance(n, A.NumericFor) and n.var == name)
                     or (isinstance(n, A.GenericFor) and name in n.names)
                     for n in A.walk(tree))
        if unsafe:
            continue
        position = tree.stmts.index(declaration)
        before = converted
        for node in A.walk(tree.stmts[position+1:]):
            if not isinstance(node, (A.Call, A.MethodCall)) or not node.args:
                continue
            call = node.args[-1]
            if not (isinstance(call, A.Call) and isinstance(call.func, A.Name) and call.func.name == name
                    and len(call.args) == 3 and isinstance(call.args[0], A.Table)):
                continue
            table = call.args[0]
            literal = (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String)
            if (table.hash_items or not all(isinstance(v, literal) for v in table.array_items)
                    or not all(isinstance(v, A.Number) for v in call.args[1:])):
                continue
            node.args[-1:] = [copy.deepcopy(table.array_items[i-1]) if i <= len(table.array_items)
                              else A.Nil() for i in indices]
            converted += 1
            if converted >= MAX_INLINE_FLOW_REFRESHES:
                return converted
        # The proven local function has no initialization side effects. Remove
        # its declaration only if every lexical use after it disappeared.
        if converted > before and not any(isinstance(n, A.Name) and n.name == name
                                           for n in A.walk(tree.stmts[position+1:])):
            del tree.stmts[position]
    return converted


def inline_environment_tests(tree, regs):
    """Inline a single environment lookup feeding an immediate if condition.

    Do not move a lookup across another statement; reject when the temporary
    is referenced inside either branch or is live after the conditional.
    """
    converted = 0
    flow = analyze_liveness(tree, regs, include_statements=True)
    if flow['status'] != 'conservative-structured-may-liveness':
        return 0
    for block in [node for node in A.walk(tree) if isinstance(node, A.Block)]:
        i = 0
        while i + 1 < len(block.stmts):
            assign, stmt = block.stmts[i:i+2]
            if (not isinstance(assign, A.Assign) or len(assign.targets) != 1 or len(assign.values) != 1
                    or not isinstance(assign.targets[0], A.Name) or assign.targets[0].name not in regs
                    or not isinstance(stmt, A.If) or len(stmt.branches) != 1):
                i += 1; continue
            reg = assign.targets[0].name
            value = assign.values[0]
            cond, body = stmt.branches[0]
            name = cond.operand if isinstance(cond, A.UnOp) and cond.op == 'not' else cond
            if not (isinstance(value, A.Index) and isinstance(value.obj, A.Name) and value.obj.name == '_env'
                    and isinstance(value.key, A.String) and isinstance(name, A.Name) and name.name == reg):
                i += 1; continue
            live = flow['_live_after'].get(id(stmt))
            if (live is None or reg in live or any(isinstance(n, A.Name) and n.name == reg
                    for n in A.walk([body, stmt.orelse]))):
                i += 1; continue
            stmt.branches[0] = (A.UnOp('not', value) if isinstance(cond, A.UnOp) else value, body)
            del block.stmts[i]
            converted += 1
            if converted >= MAX_INLINE_FLOW_REFRESHES:
                return converted
            flow = analyze_liveness(tree, regs, include_statements=True)
            if flow['status'] != 'conservative-structured-may-liveness':
                return converted
            i += 1
    return converted


def flatten_terminal_else(tree):
    """Move call-only else blocks after a single conditional break/return."""
    changed = 0
    for block in [node for node in A.walk(tree) if isinstance(node, A.Block)]:
        i = 0
        while i < len(block.stmts):
            stmt = block.stmts[i]
            if (isinstance(stmt, A.If) and len(stmt.branches) == 1 and stmt.orelse
                    and len(stmt.branches[0][1].stmts) == 1
                    and isinstance(stmt.branches[0][1].stmts[0], (A.Break, A.Return))
                    and stmt.orelse.stmts and all(isinstance(s, A.CallStat) for s in stmt.orelse.stmts)):
                following = stmt.orelse.stmts
                stmt.orelse = None
                block.stmts[i+1:i+1] = following
                changed += 1
                i += len(following)
            i += 1
    return changed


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


def _numeric_integer_literal(node):
    sign = 1
    if isinstance(node, A.UnOp) and node.op == '-':
        sign, node = -1, node.operand
    if not isinstance(node, A.Number) or type(node.value) not in (int, float):
        return None
    val = sign * node.value
    if not math.isfinite(val) or not -10000 <= val <= 10000 or int(val) != val:
        return None
    return int(val)


def _max_loop_nesting(value, depth=0):
    if isinstance(value, A.Function):
        return depth  # the accepted candidate has no reconstructed child functions
    if isinstance(value, (A.While, A.Repeat, A.NumericFor, A.GenericFor)):
        depth += 1
    if isinstance(value, A.Node):
        return max([depth] + [_max_loop_nesting(getattr(value, f.name), depth)
                              for f in dataclasses.fields(value) if f.name != 'line'])
    if isinstance(value, (list, tuple)):
        return max([depth] + [_max_loop_nesting(v, depth) for v in value])
    return depth


def _direct_child_blocks(value):
    """Yield immediate nested blocks; never follow a nested function scope."""
    stack = list(value.stmts)
    while stack:
        item = stack.pop()
        if isinstance(item, A.Function):
            continue
        if isinstance(item, A.Block):
            yield item
        elif isinstance(item, A.Node):
            stack.extend(getattr(item, f.name) for f in dataclasses.fields(item) if f.name != 'line')
        elif isinstance(item, (tuple, list)):
            stack.extend(item)


def rewrite_fixed_numeric_loops(tree, regs, optimize=False):
    """Rebuild bounded integer numeric loops only after matching the VM header.

    Nested loops additionally require an unconditional overwrite of their
    hidden VM counter in the same block after exit. The conservative local
    budget assumes four Lua locals for *every* enclosing loop.
    """
    if len(regs) + 4 * _max_loop_nesting(tree) + 4 > 200:
        return []
    all_names = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
    all_names.update(n for node in A.walk(tree) if isinstance(node, A.LocalAssign) for n in node.names)
    all_names.update(node.var for node in A.walk(tree) if isinstance(node, A.NumericFor))
    all_names.update(n for node in A.walk(tree) if isinstance(node, A.GenericFor) for n in node.names)
    all_names.update(n for node in A.walk(tree) if isinstance(node, A.Function) for n in node.params)
    recovered = []
    attempted = 0
    queue = [(tree, 0)]
    cursor = 0
    while cursor < len(queue):
        block, depth = queue[cursor]
        cursor += 1
        remove = set()
        for i, loop in enumerate(block.stmts):
            if not isinstance(loop, A.While) or not isinstance(loop.cond, A.TrueLit) or i < 4:
                continue
            attempted += 1
            if attempted > MAX_LOOP_CANDIDATES or len(recovered) >= MAX_LOOP_REWRITES:
                break
            init = block.stmts[i-4:i-1]
            if not all(isinstance(s, A.Assign) and len(s.targets) == len(s.values) == 1
                       and isinstance(s.targets[0], A.Name) and is_register(s.targets[0].name)
                       for s in init):
                continue
            values = [_numeric_integer_literal(s.values[0]) for s in init]
            if any(v is None for v in values) or values[2] == 0:
                continue
            a, limit, step = [s.targets[0].name for s in init]
            if not (is_register(a) and limit == 'r' + str(int(a[1:]) + 1) and step == 'r' + str(int(a[1:]) + 2)):
                continue
            index = 'r' + str(int(a[1:]) + 3)
            dead = _dead_until_overwritten if block is tree else _overwritten_before_read
            if index not in regs or not dead(block.stmts[i+1:], a):
                continue
            prep = parse_source(f'{a} = {a} - {step}'.encode()).stmts[0]
            bindings = {n: n for n in (a, limit, step, index)}
            if not _match(prep, block.stmts[i-1], bindings, set()):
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
            if optimize:
                # These are inferred loop roles, not recovered source names. A
                # name absent from the whole AST cannot capture existing uses.
                candidates = ('i', 'j', 'k', 'n', 'index')
                iterator = next((name for name in candidates if name not in all_names), None)
                if iterator is None:
                    iterator = 'ib_for_' + str(len(recovered))
            else:
                iterator = 'ib_for_' + str(len(recovered))
            if iterator in all_names:
                continue
            all_names.add(iterator)
            suffix = block.stmts[i+1:]
            collapse_control = optimize and all(dead(suffix, reg) for reg in (a, limit, step))
            # Remove the visible index register only when it has no uses outside
            # this loop anywhere in the candidate and the body never writes it.
            eliminate_index = False
            if optimize:
                loop_nodes = {id(n) for n in A.walk(loop)}
                index_outside = any(isinstance(n, A.Name) and n.name == index and id(n) not in loop_nodes
                                    for n in A.walk(tree))
                index_written = any((isinstance(n, A.Assign) and any(isinstance(t, A.Name) and t.name == index for t in n.targets))
                                    or (isinstance(n, A.LocalAssign) and index in n.names)
                                    for n in A.walk(body))
                eliminate_index = not index_outside and not index_written
            if eliminate_index:
                for n in A.walk(body):
                    if isinstance(n, A.Name) and n.name == index:
                        n.name = iterator
            assignment = [] if eliminate_index else [A.Assign([A.Name(index)], [A.Name(iterator)])]
            if collapse_control:
                start, stop, stride = [copy.deepcopy(s.values[0]) for s in init]
                if values[2] == 1:
                    stride = None  # Lua 5.1 numeric for has the same default step.
                remove.update(id(s) for s in init)
                remove.add(id(block.stmts[i-1]))
            else:
                start, stop, stride = init[0].values[0], A.Name(limit), A.Name(step)
            block.stmts[i] = A.NumericFor(iterator, start, stop, stride, A.Block(assignment + body))
            recovered.append({'counter_register': a, 'visible_index_register': index,
                              'start': values[0], 'limit': values[1], 'step': values[2],
                              'block_depth': depth, 'iterator': iterator,
                              'control_setup_eliminated': collapse_control,
                              'index_alias_eliminated': eliminate_index,
                              'exit_liveness': 'dead-after-loop' if block is tree else 'overwritten-before-read'})
        if remove:
            block.stmts = [stmt for stmt in block.stmts if id(stmt) not in remove]
        queue.extend((child, depth + 1) for child in _direct_child_blocks(block))
    return recovered


ARITHMETIC_OPS = frozenset(('+', '-', '*', '/', '%', '^'))
MAX_ARITHMETIC_REWRITES = 512


def reconstruct_arithmetic(tree, regs):
    """Inline adjacent, scoped binary operand snapshots and chain their writes.

    The two initializer expressions must be lexical-local reads or literals,
    in operand order. The only remaining statement must assign their binary
    result to a generated register; there can be no other uses or effects in
    the removed scope. Adjacent writes to that same uncaptured register may
    then be chained when the second operand is a numeric literal. Parentheses
    explicitly retain the original operation tree, never algebraic reassociation.
    Captures/register shadowing must have been rejected by register_flow first.
    Debug hooks, OOM and local-variable inspection are outside this contract.
    """
    snapshots = chains = 0
    made = set()

    def atom(node, visible):
        return (isinstance(node, (A.Number, A.String, A.Nil, A.TrueLit, A.FalseLit))
                or isinstance(node, A.Name) and node.name in visible)

    def visit(block, outer):
        nonlocal snapshots, chains
        visible = set(outer)
        i = 0
        while i < len(block.stmts):
            stmt = block.stmts[i]
            if (snapshots < MAX_ARITHMETIC_REWRITES and isinstance(stmt, A.Do)
                    and len(stmt.body.stmts) == 2):
                declaration, assignment = stmt.body.stmts
                if (isinstance(declaration, A.LocalAssign) and len(declaration.names) == 2
                        and len(set(declaration.names)) == 2 and len(declaration.values) == 2
                        and all(atom(v, visible) for v in declaration.values)
                        and isinstance(assignment, A.Assign) and len(assignment.targets) == 1
                        and len(assignment.values) == 1 and isinstance(assignment.targets[0], A.Name)
                        and assignment.targets[0].name in regs and assignment.targets[0].name in visible
                        and assignment.targets[0].name not in declaration.names
                        and isinstance(assignment.values[0], A.BinOp)
                        and assignment.values[0].op in ARITHMETIC_OPS):
                    expr = assignment.values[0]
                    if (isinstance(expr.left, A.Name) and isinstance(expr.right, A.Name)
                            and [expr.left.name, expr.right.name] == declaration.names):
                        expr.left, expr.right = declaration.values
                        block.stmts[i] = assignment
                        stmt = assignment
                        made.add(id(stmt))
                        snapshots += 1
            # Only combine outputs produced by the checked transformation above.
            if i and id(stmt) in made and id(block.stmts[i-1]) in made and chains < MAX_ARITHMETIC_REWRITES:
                previous = block.stmts[i-1]
                target = stmt.targets[0].name
                expr = stmt.values[0]
                if (previous.targets[0].name == target and isinstance(expr, A.BinOp)
                        and isinstance(expr.left, A.Name) and expr.left.name == target
                        and isinstance(expr.right, A.Number)):
                    expr.left = A.Paren(previous.values[0])
                    del block.stmts[i-1]
                    i -= 1
                    chains += 1
            if isinstance(stmt, A.LocalAssign):
                visible.update(stmt.names)
            elif isinstance(stmt, A.FunctionStat) and stmt.is_local and isinstance(stmt.target, A.Name):
                visible.add(stmt.target.name)
            elif isinstance(stmt, (A.Do, A.While, A.Repeat)):
                visit(stmt.body, visible)
            elif isinstance(stmt, A.NumericFor):
                visit(stmt.body, visible | {stmt.var})
            elif isinstance(stmt, A.GenericFor):
                visit(stmt.body, visible | set(stmt.names))
            elif isinstance(stmt, A.If):
                for _, body in stmt.branches:
                    visit(body, visible)
                if stmt.orelse:
                    visit(stmt.orelse, visible)
            i += 1

    visit(tree, set())
    return snapshots, chains


def infer_arithmetic_register_roles(tree, inferred, removed):
    """Give narrow, collision-free role names, not original variable names.

    This is based on all syntactic register writes after optimization. Reused
    slots with unknown or mixed writes retain their neutral VM slot names.
    """
    reserved = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
    reserved.update(name for n in A.walk(tree) if isinstance(n, A.LocalAssign) for name in n.names)
    reserved.update(n.var for n in A.walk(tree) if isinstance(n, A.NumericFor))
    reserved.update(name for n in A.walk(tree) if isinstance(n, A.GenericFor) for name in n.names)
    reserved.update(name for n in A.walk(tree) if isinstance(n, A.Function) for name in n.params)
    writes_by_register = {item['register']: [] for item in inferred}
    initializers = Counter()
    for stmt in A.walk(tree):
        if isinstance(stmt, A.Assign):
            for target in stmt.targets:
                if isinstance(target, A.Name) and target.name in writes_by_register:
                    value = stmt.values[0] if len(stmt.targets) == len(stmt.values) == 1 else None
                    writes_by_register[target.name].append(value)
        elif isinstance(stmt, A.CompoundAssign) and isinstance(stmt.target, A.Name) and stmt.target.name in writes_by_register:
            writes_by_register[stmt.target.name].append(None)
    for stmt in tree.stmts:
        if (isinstance(stmt, A.Assign) and len(stmt.targets) == len(stmt.values) == 1
                and isinstance(stmt.targets[0], A.Name) and isinstance(stmt.values[0], A.Number)
                and stmt.values[0].value == 0):
            initializers[stmt.targets[0].name] += 1
    for item in inferred:
        reg = item['register']
        if reg in removed or item['role'] != 'vm-register-slot':
            continue
        writes = writes_by_register[reg]
        arithmetic = lambda v: isinstance(v, A.BinOp) and v.op in ARITHMETIC_OPS
        # Accumulator: exactly one top-level zero initializer and all other
        # writes are `reg = reg + ...`; no claim about numerical value types.
        updates = [v for v in writes if arithmetic(v) and v.op == '+'
                   and isinstance(v.left, A.Name) and v.left.name == reg]
        if initializers[reg] == 1 and updates and len(writes) == len(updates) + 1:
            role, prefix = 'arithmetic-accumulator', 'ib_accumulator_'
        elif len(writes) == 1 and arithmetic(writes[0]):
            role, prefix = 'arithmetic-result', 'ib_value_'
        else:
            continue
        candidate = prefix + reg[1:]
        if candidate in reserved:
            continue
        reserved.add(candidate)
        item['name'] = candidate
        item['emitted_name'] = candidate
        item['role'] = role
        item['role_evidence'] = 'syntactic writes only; no original-name or lifetime claim'


def eliminate_unused_literal_locals(tree, regs):
    """Drop unreferenced single-local declarations with no observable RHS.

    A name mentioned anywhere in the AST is retained, deliberately conflating
    shadowed bindings and captures. Only zero or one literal initializer is
    admitted; calls, lookups, constructors and arithmetic are never discarded.
    Register declaration bookkeeping is handled by the existing separate pass.
    """
    used = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
    removed = 0
    for block in (node for node in A.walk(tree) if isinstance(node, A.Block)):
        keep = []
        for stmt in block.stmts:
            if (removed < MAX_ARITHMETIC_REWRITES and isinstance(stmt, A.LocalAssign)
                    and len(stmt.names) == 1 and stmt.names[0] not in used and stmt.names[0] not in regs
                    and (not stmt.values or (len(stmt.values) == 1
                        and isinstance(stmt.values[0], (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String))))):
                removed += 1
            else:
                keep.append(stmt)
        block.stmts = keep
    return removed


def remove_unreferenced_register_declarations(tree, regs):
    referenced = {n.name for n in A.walk(tree) if isinstance(n, A.Name)}
    removed = regs - referenced
    for stmt in list(tree.stmts):
        if isinstance(stmt, A.LocalAssign) and not stmt.values and stmt.names and all(n in regs for n in stmt.names):
            stmt.names = [n for n in stmt.names if n not in removed]
            if not stmt.names:
                tree.stmts.remove(stmt)
    return removed


def normalize_decimal_literals(tree):
    """Normalize exact nonzero integral decimal literals for Lua 5.1 only.

    Lua 5.1 represents both `1` and `1.0` as the same double. Zero is
    deliberately excluded to preserve negative-zero behavior, and large,
    inexact, fractional, hexadecimal and exponent forms are untouched.
    """
    count = 0
    for node in A.walk(tree):
        if not isinstance(node, A.Number) or type(node.value) not in (int, float):
            continue
        whole, dot, frac = node.raw.partition('.')
        if (dot != '.' or not whole or not whole.isascii() or not whole.isdigit()
                or not frac or not frac.isascii() or set(frac) != {'0'}):
            continue
        value = node.value
        if not 0 < value <= 2 ** 53 or int(value) != value or int(whole) != value:
            continue
        node.raw = str(int(value))
        count += 1
    return count


def simplify_environment_keys(tree):
    """Use dot syntax only for ASCII identifiers; retain the same table lookup."""
    count = 0
    for node in A.walk(tree):
        if (not isinstance(node, A.Index) or node.dot or not isinstance(node.obj, A.Name)
                or node.obj.name != '_env' or not isinstance(node.key, A.String)):
            continue
        try:
            key = node.key.value.decode('ascii')
        except UnicodeDecodeError:
            continue
        if not key or key in KEYWORDS or not (key[0].isalpha() or key[0] == '_'):
            continue
        if not all(c.isalnum() or c == '_' for c in key):
            continue
        node.dot = True
        count += 1
    return count


MAX_SCOPE_SCAN_NODES = 200_000
MAX_BOT_NAME_ATTEMPTS = 2048


def infer_bot_names_and_scopes(tree, inferred):
    """Rename generated bindings from their proven roles and narrow loop scope.

    The caller supplies register-flow metadata from the optimized pipeline.
    Only its unique top-level uninitialized bindings are eligible. Captures,
    shadowing, ambiguous writes and references outside the loop block prevent
    localization. No claim is made about original names or complete lifetimes.
    """
    roles = {item['emitted_name']: item['role'] for item in inferred
             if item.get('emitted_name') and not item.get('eliminated_as_unreferenced')}
    if not roles:
        return 0, 0
    nodes = list(A.walk(tree))
    top_decls = {name: stmt for stmt in tree.stmts if isinstance(stmt, A.LocalAssign) and not stmt.values
                 for name in stmt.names if name in roles}
    declarations = Counter(name for stmt in nodes if isinstance(stmt, A.LocalAssign) for name in stmt.names if name in roles)
    shadows = set()
    writes = {name: [] for name in roles}
    occurrences = {name: [] for name in roles}
    captured = set()
    loops = []
    reserved = set(KEYWORDS)
    for node in nodes:
        if isinstance(node, A.Name):
            reserved.add(node.name)
            if node.name in roles:
                occurrences[node.name].append(id(node))
        elif isinstance(node, A.LocalAssign):
            reserved.update(node.names)
        elif isinstance(node, A.Function):
            reserved.update(node.params)
            shadows.update(set(node.params) & roles.keys())
        elif isinstance(node, A.NumericFor):
            reserved.add(node.var)
            if node.var in roles:
                shadows.add(node.var)
        elif isinstance(node, A.GenericFor):
            reserved.update(node.names)
            shadows.update(set(node.names) & roles.keys())
        if isinstance(node, (A.While, A.Repeat, A.NumericFor, A.GenericFor)):
            loops.append(node)
        if isinstance(node, A.FunctionStat) and node.is_local and isinstance(node.target, A.Name):
            reserved.add(node.target.name)
            if node.target.name in roles:
                shadows.add(node.target.name)
        if isinstance(node, A.Assign):
            for target in node.targets:
                if isinstance(target, A.Name) and target.name in writes:
                    writes[target.name].append(node)
        elif isinstance(node, A.CompoundAssign) and isinstance(node.target, A.Name) and node.target.name in writes:
            writes[node.target.name].append(node)
        elif isinstance(node, A.FunctionStat) and isinstance(node.target, A.Name) and node.target.name in writes:
            writes[node.target.name].append(node)
    # Collect captures with a single bounded traversal, including nested functions.
    stack = [(tree, False)]
    while stack:
        value, in_function = stack.pop()
        if isinstance(value, A.Name) and in_function and value.name in roles:
            captured.add(value.name)
        elif isinstance(value, A.Node):
            nested = in_function or isinstance(value, A.Function)
            stack.extend((getattr(value, f.name), nested) for f in dataclasses.fields(value) if f.name != 'line')
        elif isinstance(value, (list, tuple)):
            stack.extend((item, in_function) for item in value)
    eligible = {name for name in roles if name in top_decls and declarations[name] == 1
                and name not in shadows and name not in captured}

    # A single direct definition in a loop body may be localized only if every
    # occurrence is in that body and no read occurs earlier, including in RHS.
    localized = set()
    scan_count = 0
    for loop in loops:
        candidates = []
        for i, stmt in enumerate(loop.body.stmts):
            if (isinstance(stmt, A.Assign) and len(stmt.targets) == len(stmt.values) == 1
                    and isinstance(stmt.targets[0], A.Name)):
                name = stmt.targets[0].name
                if name in eligible and name not in localized and writes[name] == [stmt]:
                    candidates.append((i, stmt, name))
        if not candidates:
            continue
        body_nodes = set()
        for node in A.walk(loop.body):
            scan_count += 1
            if scan_count > MAX_SCOPE_SCAN_NODES:
                break
            body_nodes.add(id(node))
        if scan_count > MAX_SCOPE_SCAN_NODES:
            break
        for index, stmt, name in candidates:
            if any(identity not in body_nodes for identity in occurrences[name]):
                continue
            earlier_read = False
            for node in A.walk(loop.body.stmts[:index] + stmt.values):
                scan_count += 1
                if scan_count > MAX_SCOPE_SCAN_NODES:
                    break
                if isinstance(node, A.Name) and node.name == name:
                    earlier_read = True
                    break
            if scan_count > MAX_SCOPE_SCAN_NODES:
                break
            if earlier_read:
                continue
            loop.body.stmts[index] = A.LocalAssign([name], stmt.values, line=stmt.line)
            localized.add(name)
        if scan_count > MAX_SCOPE_SCAN_NODES:
            break
    affected_decls = {id(top_decls[name]): top_decls[name] for name in localized}
    for original in affected_decls.values():
        original.names = [name for name in original.names if name not in localized]
        if not original.names:
            tree.stmts.remove(original)

    # Inferred role names are globally fresh to avoid rebinding any local or
    # global reference, including inside functions or loop headers.
    mapping = {}
    next_suffix = {}
    name_attempts = 0
    for item in inferred:
        name = item.get('emitted_name')
        if name not in eligible:
            continue
        role = roles[name]
        base = {'arithmetic-accumulator': 'total', 'arithmetic-result': 'value',
                'numeric-loop-visible-index': 'index'}.get(role, 'temp')
        suffix = next_suffix.get(base, 1)
        while name_attempts < MAX_BOT_NAME_ATTEMPTS:
            candidate = base if suffix == 1 else base + str(suffix)
            suffix += 1
            name_attempts += 1
            if candidate not in reserved:
                break
        else:
            break
        next_suffix[base] = suffix
        reserved.add(candidate)
        mapping[name] = candidate
    for node in A.walk(tree):
        if isinstance(node, A.Name) and node.name in mapping:
            node.name = mapping[node.name]
        elif isinstance(node, A.LocalAssign):
            node.names = [mapping.get(name, name) for name in node.names]

    # Join a single uninitialized top-level local with an adjacent literal
    # assignment; its initializer has no calls, lookup or self-reference.
    i = 0
    mapped_names = set(mapping.values())
    while i + 1 < len(tree.stmts):
        decl, assignment = tree.stmts[i:i+2]
        if (isinstance(decl, A.LocalAssign) and len(decl.names) == 1 and not decl.values
                and decl.names[0] in mapped_names and isinstance(assignment, A.Assign)
                and len(assignment.targets) == len(assignment.values) == 1
                and isinstance(assignment.targets[0], A.Name) and assignment.targets[0].name == decl.names[0]
                and isinstance(assignment.values[0], (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String))):
            decl.values = assignment.values
            del tree.stmts[i+1]
        i += 1
    return len(mapping), len(localized)


def render_bot_clean(optimized, inferred=()):
    """Produce concise bot output; standard-runtime cleanup is assumption-based."""
    tree = parse_source(optimized.encode('utf-8'))
    counts = clean_assuming_standard_runtime(tree)
    renamed, localized = infer_bot_names_and_scopes(tree, inferred)
    if any(counts.values()) or renamed or localized:
        result = SafePrinter().to_source(tree)
    else:
        result = strip_bot_candidate_header(optimized)
    if len(result.encode('utf-8')) > MAX_OUTPUT:
        raise InvalidImage('source candidate exceeds output limit')
    validate_source_structure(result)
    return result


def strip_bot_candidate_header(source):
    for header in ('-- Unverified source candidate; synthetic register names.\n',
                   '-- Unverified source candidate; inferred VM-slot names, not original names.\n'):
        if source.startswith(header):
            return source[len(header):]
    return source


def render(raw, level):
    if level not in ('raw', 'reconstructed', 'optimized'):
        raise InvalidImage('invalid source level')
    tree = parse_source(raw.encode('utf-8'))
    inferred = inspect_registers(tree)
    for item in inferred:
        item['emitted_name'] = item['register'] if level == 'raw' else item['name']
    regs = {item['register'] for item in inferred}
    liveness = analyze_liveness(tree, regs)
    flow_complete = liveness['status'] == 'conservative-structured-may-liveness'
    loops = rewrite_fixed_numeric_loops(tree, regs, optimize=(level == 'optimized')) if level != 'raw' and flow_complete else []
    removed = eliminate_adjacent_overwrites(tree, regs) if level == 'optimized' and flow_complete else 0
    inlined = inline_global_call_setups(tree, regs, {item['iterator'] for item in loops}) if level == 'optimized' and flow_complete else 0
    env_tests = inline_environment_tests(tree, regs) if level == 'optimized' and flow_complete else 0
    proven_unpack = inline_proven_unpack_wrappers(tree) if level == 'optimized' and flow_complete else 0
    arithmetic_snapshots, arithmetic_chains = reconstruct_arithmetic(tree, regs) if level == 'optimized' and flow_complete else (0, 0)
    flat = flatten_terminal_else(tree) if level == 'optimized' and flow_complete else 0
    dead_literals = eliminate_dead_literal_assignments(tree, regs) if level == 'optimized' and flow_complete else 0
    cleaned_env = inline_literal_environment(tree) if level == 'optimized' and flow_complete else 0
    trailing_return = remove_trailing_empty_return(tree) if level == 'optimized' and flow_complete else 0
    dead_locals = eliminate_unused_literal_locals(tree, regs) if level == 'optimized' and flow_complete else 0
    removed_regs = remove_unreferenced_register_declarations(tree, regs) if level == 'optimized' and flow_complete else set()
    if level == 'optimized' and flow_complete:
        infer_arithmetic_register_roles(tree, inferred, removed_regs)
    for item in inferred:
        if item['register'] in removed_regs:
            item['emitted_name'] = None
            item['eliminated_as_unreferenced'] = True
    env_keys = simplify_environment_keys(tree) if level == 'optimized' and flow_complete else 0
    normalized = normalize_decimal_literals(tree) if level == 'optimized' and flow_complete else 0
    if level != 'raw' and flow_complete:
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
        if not flow_complete:
            for item in inferred:
                item['emitted_name'] = item['register']
    if len(result.encode('utf-8')) > MAX_OUTPUT:
        raise InvalidImage('source candidate exceeds output limit')
    validation = validate_source_structure(result)
    report = {
        'level': level,
        'structural_validation': validation,
        'feature_counts_scope': 'syntactic AST counts; includes generated runtime scaffolding',
        'successfully_recovered_features': {
            'conditionals': sum(isinstance(n, A.If) for n in A.walk(tree)),
            'while_loops': sum(isinstance(n, A.While) for n in A.walk(tree)),
            'numeric_for_loops': sum(isinstance(n, A.NumericFor) for n in A.walk(tree)),
            'breaks': sum(isinstance(n, A.Break) for n in A.walk(tree)),
            'returns': sum(isinstance(n, A.Return) for n in A.walk(tree)),
        },
        'inferred_variables': inferred,
        'register_analysis': 'conservative structured may-liveness and per-block def-use; no SSA or lifetime splitting',
        'structured_liveness': liveness,
        'control_flow_confidence': 'heuristic; bounded patterns only',
        'presentation_fallback': 'raw: incomplete register flow' if level != 'raw' and not flow_complete else None,
        'semantic_equivalence_status': 'not verified',
        'unresolved_instructions': 'none on accepted paths; unvisited words not classified',
        'optimizations': {'adjacent_overwritten_literal_writes_removed': removed,
                          'dead_literal_register_writes_removed': dead_literals,
                          'fixed_numeric_for_loops_reconstructed': len(loops),
                          'global_call_setups_inlined': inlined,
                          'environment_tests_inlined': env_tests,
                          'proven_unpack_wrappers_inlined': proven_unpack,
                          'arithmetic_operand_snapshots_inlined': arithmetic_snapshots,
                          'adjacent_arithmetic_writes_chained': arithmetic_chains,
                          'unused_literal_local_declarations_removed': dead_locals,
                          'proven_local_environment_reads_inlined': cleaned_env,
                          'trailing_empty_return_removed': trailing_return,
                          'terminal_else_blocks_flattened': flat,
                          'environment_keys_dot_syntax': env_keys,
                          'lua51_integral_decimals_normalized': normalized,
                          'unreferenced_register_locals_removed': len(removed_regs)},
        'pipeline': [
            {'stage': 'ast-construction', 'status': 'applied'},
            {'stage': 'register-and-data-flow', 'status': liveness['status']},
            {'stage': 'numeric-loop-reconstruction', 'status': 'applied' if level != 'raw' and flow_complete else 'skipped'},
            {'stage': 'temporary-elimination', 'status': 'applied' if level == 'optimized' and flow_complete else 'skipped'},
            {'stage': 'unpack-reconstruction', 'status': 'proven-local-wrappers-only' if level == 'optimized' and flow_complete else 'retained-runtime-binding'},
            {'stage': 'environment-syntax', 'status': 'applied' if level == 'optimized' and flow_complete else 'skipped'},
            {'stage': 'lua51-numeric-normalization', 'status': 'applied' if level == 'optimized' and flow_complete else 'skipped'},
            {'stage': 'expression-and-dead-code', 'status': 'bounded-arithmetic-and-local-patterns' if level == 'optimized' and flow_complete else 'skipped'},
            {'stage': 'safe-source-cleaner', 'status': 'applied' if level == 'optimized' and flow_complete else 'skipped'},
            {'stage': 'ast-validation', 'status': validation['status']},
            {'stage': 'lua-generation', 'status': 'applied' if level != 'raw' and flow_complete else 'raw-passthrough'},
        ],
        'loop_evidence': loops,
        'effectful_operations_preserved': ['environment lookups', 'unpack', 'calls', 'metamethod-capable operations'],
    }
    return result, report
