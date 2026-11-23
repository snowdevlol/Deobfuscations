"""Conservative source recovery from the Hercules VM CFG.

Registers are mutable locals and instructions are emitted in order. Optional
candidate readability uses bounded, conservative instruction-metadata passes.
Acyclic control flow is structured; cyclic candidates use an explicit PC
dispatcher and must-defined register data flow. Closures can be
connected using mutable capture cells, and selected adjacent open call/return
pairs preserve result counts. These are unverified, isolated candidates, not
whole-program output. Unsupported operands, ambiguous constants and malformed
records are reported rather than fabricated.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field, replace
from typing import List, Set
from collections import deque

from .deserializer import Chunk, Instruction
from .vm_analysis import ProtoAnalysis
from .readable_liveness import dead_after, possibly_open_captures, summarize_open_groups


class Unsupported(Exception):
    pass


KEYWORDS = set('and break do else elseif end false for function if in local nil not or repeat return then true until while goto continue'.split())
BINARY = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}
UNARY = {'UNM': '-', 'NOT': 'not ', 'LEN': '#'}
# Some wrappers omit these VM handlers entirely; opcode numbers alone do not
# establish native Lua behavior. Only explicit, externally verified profiles
# may request the native candidates; the normal pipeline does not infer one.
PROFILE_DEPENDENT = {'LEN', 'NOT', 'POW'}
SUPPORTED = {'MOVE', 'LOADK', 'LOADBOOL', 'LOADNIL', 'GETGLOBAL', 'SETGLOBAL',
             'GETTABLE', 'SETTABLE', 'NEWTABLE', 'SELF', 'CALL', 'RETURN',
             'JMP', 'EQ', 'LT', 'LE', 'TEST', 'TESTSET', 'SETLIST', 'GETUPVAL', 'SETUPVAL', 'TAILCALL', 'CONCAT',
             'FORPREP', 'FORLOOP', 'TFORLOOP', 'CLOSURE', 'CLOSE', 'VARARG'} | (set(BINARY) | set(UNARY)) - PROFILE_DEPENDENT


def literal(value) -> str:
    if value is None: return 'nil'
    if value is True: return 'true'
    if value is False: return 'false'
    if isinstance(value, (int, float)):
        if not math.isfinite(value): raise Unsupported('non-finite constant')
        # Preserve signed zero and floating-point exponent; do not fold.
        return repr(value)
    if isinstance(value, str):
        # Some Hercules readers return nil for zero-length wire strings. Keep
        # the original bytes in the decoder, but do not guess the VM value.
        if not value: raise Unsupported('empty string constant semantics are wrapper-dependent')
        if any(ord(c) > 255 for c in value): raise Unsupported('non-byte string constant')
        parts = []
        for c in value:
            n = ord(c)
            if c == '"': parts.append('\\"')
            elif c == '\\': parts.append('\\\\')
            elif 32 <= n <= 126: parts.append(c)
            else: parts.append('\\%03d' % n)
        return '"' + ''.join(parts) + '"'
    raise Unsupported('unknown constant type')


def identifier(value) -> bool:
    return (isinstance(value, str) and value.isascii() and value.isidentifier()
            and value not in KEYWORDS and not value.startswith('__herc_'))


@dataclass
class Statement:
    text: str
    # Internal lifting metadata; not parsed back from generated source.
    lift: tuple | None = None
    instruction_pc: int | None = None


@dataclass
class If:
    condition: str
    then_body: list
    else_body: list


@dataclass
class Forever:
    body: list


@dataclass
class Reconstruction:
    source: str = ''
    translated: Set[int] = field(default_factory=set)
    branches: int = 0
    loop_edges: int = 0
    reason: str = ''
    runtime_bindings: Set[str] = field(default_factory=set)
    cell_captures: bool = False


def render(nodes: list, depth: int = 1) -> List[str]:
    lines: List[str] = []
    for node in nodes:
        prefix = '    ' * depth
        if isinstance(node, Statement):
            # Nested closure source is already internally indented; apply the
            # enclosing block indentation to every line, not just the first.
            lines.extend(prefix + line for line in node.text.split('\n'))
        elif isinstance(node, Forever):
            lines.append(prefix + 'while true do')
            lines.extend(render(node.body, depth + 1))
            lines.append(prefix + 'end')
        else:
            lines.append(prefix + 'if ' + node.condition + ' then')
            lines.extend(render(node.then_body, depth + 1))
            lines.append(prefix + 'else')
            lines.extend(render(node.else_body, depth + 1))
            lines.append(prefix + 'end')
    return lines


def has_cfg_cycle(analysis: ProtoAnalysis) -> bool:
    """A backward-address jump is not necessarily a cycle; use Kahn's test."""
    incoming = {pc: 0 for pc in analysis.reachable}
    for pc in analysis.reachable:
        for target in analysis.edges[pc]:
            if target in incoming:
                incoming[target] += 1
    queue = deque(pc for pc, count in incoming.items() if count == 0)
    processed = 0
    while queue:
        pc = queue.popleft()
        processed += 1
        for target in analysis.edges[pc]:
            if target in incoming:
                incoming[target] -= 1
                if incoming[target] == 0:
                    queue.append(target)
    return processed != len(incoming)


def structure_single_cycle(analysis: ProtoAnalysis, blocks: list, max_nodes=2048, max_bytes=262144):
    """Structure a validated single-header cycle with terminal exits.

    The block graph is derived from decoded instruction edges and internal
    terminator metadata, never parsed generated text. Every possible path is
    explored: it must either return or revisit the same loop header. Nested or
    irreducible cycles, numeric/generic loop opcodes and excessive duplication
    fall back to the existing dispatcher without dropping any instructions.
    """
    if any(analysis.chunk.Instructions[pc].opname in ('FORPREP', 'FORLOOP', 'TFORLOOP')
           for pc in analysis.reachable):
        return None
    targets = {target for pc in analysis.reachable for target in analysis.edges[pc] if target <= pc}
    if len(targets) != 1:
        return None
    header = next(iter(targets))
    block_map = dict(blocks)
    if 0 not in block_map or header not in block_map:
        return None
    remaining = [max_nodes, max_bytes]

    class CannotStructure(Exception):
        pass

    def walk(pc, inside, active, entering=False, depth=0):
        if depth > 64:
            raise CannotStructure()
        if pc == header and not entering:
            if inside:
                return []
            return [Forever(walk(header, True, frozenset(), True, depth + 1))]
        if pc in active or pc not in block_map:
            raise CannotStructure()
        nodes = block_map[pc]
        if not nodes:
            raise CannotStructure()
        remaining[0] -= len(nodes)
        remaining[1] -= sum(len(n.text.encode('utf-8')) if isinstance(n, Statement) else 32 for n in nodes)
        if remaining[0] < 0 or remaining[1] < 0:
            raise CannotStructure()
        path = active | {pc}
        tail = nodes[-1]
        if isinstance(tail, Statement) and tail.lift == ('terminal',):
            return list(nodes)
        if isinstance(tail, Statement) and tail.lift and tail.lift[0] == 'dispatch':
            return list(nodes[:-1]) + walk(tail.lift[1], inside, path, depth=depth + 1)
        if isinstance(tail, If):
            arms = []
            for arm in (tail.then_body, tail.else_body):
                if (not arm or not isinstance(arm[-1], Statement) or not arm[-1].lift
                        or arm[-1].lift[0] != 'dispatch'):
                    raise CannotStructure()
                arms.append(list(arm[:-1]) + walk(arm[-1].lift[1], inside, path, depth=depth + 1))
            return list(nodes[:-1]) + [If(tail.condition, arms[0], arms[1])]
        raise CannotStructure()

    try:
        return walk(0, False, frozenset())
    except (CannotStructure, RecursionError):
        return None


def fold_lookup_chains(nodes: list, captured: set[int], register_name) -> list:
    """Fuse consecutive global/table reads only for uncaptured registers.

    Metadata comes from decoded instructions, not regex over Lua. Both global
    and table lookups remain in their original order and can still raise or
    invoke metamethods. Never move expressions across another statement or a
    branch, or hide an intermediate assignment visible to an upvalue cell.
    """
    output = []
    for node in nodes:
        if isinstance(node, If):
            output.append(If(node.condition, fold_lookup_chains(node.then_body, captured, register_name),
                             fold_lookup_chains(node.else_body, captured, register_name)))
            continue
        if (isinstance(node, Statement) and node.lift and node.lift[0] == 'index'
                and output and isinstance(output[-1], Statement) and output[-1].lift):
            kind, target, key = node.lift
            prev = output[-1]
            if (prev.lift[0] == 'lookup' and prev.lift[1] == target and target not in captured
                    and len(prev.lift[2]) + len(key) <= 4096):
                expr = prev.lift[2] + key
                output[-1] = Statement(f'{register_name(target)} = {expr}', ('lookup', target, expr))
                continue
        output.append(node)
    return output


def inline_literal_arguments(nodes: list, analysis: ProtoAnalysis, captured: set[int], budget: list, register_name, capture_facts=None, open_summaries=None) -> list:
    """Lift adjacent call targets, method names and dead literal arguments.

    Uses instruction metadata, never source-text matching. Open-result groups
    require both method temporaries to be dead after the final consumer;
    unknown effects or exhausted liveness budgets prevent the rewrite.
    """
    out = []
    for node in nodes:
        if isinstance(node, If):
            out.append(If(node.condition, inline_literal_arguments(node.then_body, analysis, captured, budget, register_name, capture_facts, open_summaries),
                          inline_literal_arguments(node.else_body, analysis, captured, budget, register_name, capture_facts, open_summaries)))
            continue
        if not (isinstance(node, Statement) and node.lift and node.lift[0] in ('call', 'open_call')):
            out.append(node)
            continue
        is_open = node.lift[0] == 'open_call'
        if is_open:
            _, pc, base, nargs, last_pc = node.lift
            nresults = 0
        else:
            _, pc, base, nargs, nresults = node.lift
            last_pc = pc
        active_captures = capture_facts.get(pc, captured) if is_open and capture_facts is not None else captured
        summaries = open_summaries if is_open else None
        start = len(out)
        while start and isinstance(out[start - 1], Statement) and out[start - 1].lift and out[start - 1].lift[0] == 'literal':
            start -= 1
        loads = out[start:]
        # Repeated assignments cannot all be substituted independently.
        counts = {}
        for item in loads:
            reg = item.lift[1]
            counts[reg] = counts.get(reg, 0) + 1
        replacements = {}
        for item in loads:
            _, reg, value = item.lift
            if (base < reg < base + nargs and counts[reg] == 1 and reg not in active_captures
                    and budget[0] > 0
                    and dead_after(analysis, last_pc, reg, budget=budget, open_summaries=summaries)):
                replacements[reg] = value
        # A global/field chain or SELF immediately followed only by literal
        # loads may be used as the call target.  Do not move a lookup across
        # captured writes (metamethods can observe them) or across writes to
        # its receiver.  Reused registers must be dead or overwritten by the
        # call, and captured cells must retain every intermediate assignment.
        callee = register_name(base)
        method_receiver = None
        lookup_index = start - 1
        if lookup_index >= 0 and isinstance(out[lookup_index], Statement):
            lookup = out[lookup_index].lift
            safe_loads = all(item.lift[1] not in active_captures for item in loads)
            # MOVE receiver to A+1 followed by GETTABLE is an alternative
            # encoding of SELF; require a literal identifier and the exact
            # same receiver in both instructions.
            move_index = lookup_index - 1
            move = out[move_index].lift if move_index >= 0 and isinstance(out[move_index], Statement) else None
            manual_method = None
            if lookup and move and move[0] == 'move' and move[1] == base + 1:
                if lookup[0] == 'index' and lookup[1] == base and move[2] == base and lookup[2].startswith('.'):
                    manual_method = (move[2], lookup[2][1:])
                elif lookup[0] == 'method_lookup' and lookup[1] == base and move[2] == lookup[2]:
                    manual_method = (move[2], lookup[3])
            base_dead = nresults > 1 or (budget[0] > 0 and dead_after(analysis, last_pc, base, budget=budget, open_summaries=summaries))
            if lookup and safe_loads and base not in active_captures and base_dead:
                if lookup[0] == 'lookup' and lookup[1] == base and all(item.lift[1] != base for item in loads):
                    callee = lookup[2]
                    del out[lookup_index]
                    start -= 1
                elif (manual_method and nargs >= 2 and base + 1 not in active_captures
                      and all(item.lift[1] not in (base, base + 1, manual_method[0]) for item in loads)
                      and (nresults > 2 or (budget[0] > 0 and dead_after(analysis, last_pc, base + 1, budget=budget, open_summaries=summaries)))):
                    method_receiver = manual_method[0]
                    receiver = register_name(method_receiver)
                    first = move_index
                    # When SELF's object is the call base, an immediately
                    # preceding decoded global/field lookup may also be
                    # folded, subject to the same capture and liveness proof.
                    previous = out[move_index - 1] if move_index > 0 else None
                    if (is_open and method_receiver == base and isinstance(previous, Statement)
                            and previous.lift and previous.lift[0] == 'lookup' and previous.lift[1] == base):
                        receiver = previous.lift[2]
                        first -= 1
                    callee = f'{receiver}:{manual_method[1]}'
                    del out[first:lookup_index + 1]
                    start -= lookup_index + 1 - first
        if not replacements and method_receiver is None and callee == register_name(base):
            out.append(node)
            continue
        out[start:] = [item for item in loads if item.lift[1] not in replacements]
        first_arg = 2 if method_receiver is not None else 1
        args = ', '.join(replacements.get(base + i, register_name(base + i)) for i in range(first_arg, nargs))
        call = f'{callee}({args})'
        if is_open:
            pack = '(function(...) return {n = __herc_vm_select("#", ...), ...} end)'
            out.append(Statement('do local __herc_values = ' + pack + '(' + call + ')'))
        elif nresults == 1:
            out.append(Statement(call))
        else:
            dests = ', '.join(register_name(base + i) for i in range(nresults - 1))
            out.append(Statement(f'{dests} = {call}'))
    return out


def inline_move_arguments(nodes: list, analysis: ProtoAnalysis, captured: set[int], budget: list, register_name) -> list:
    """Inline adjacent register copies into fixed calls when their values die.

    Call targets must remain local-register reads, and a source overwritten by
    a subsequent move cannot be substituted. Never erase a captured target.
    """
    out = []
    for node in nodes:
        if isinstance(node, If):
            out.append(If(node.condition, inline_move_arguments(node.then_body, analysis, captured, budget, register_name),
                          inline_move_arguments(node.else_body, analysis, captured, budget, register_name)))
            continue
        if not (isinstance(node, Statement) and node.lift and node.lift[0] == 'call'):
            out.append(node); continue
        _, pc, base, nargs, nresults = node.lift
        start = len(out)
        while start and isinstance(out[start - 1], Statement) and out[start - 1].lift and out[start - 1].lift[0] == 'move':
            start -= 1
        moves = out[start:]
        counts = {}
        for item in moves:
            target = item.lift[1]
            counts[target] = counts.get(target, 0) + 1
        replacements = {}
        later_writes = set()
        later_reads = set()
        for item in reversed(moves):
            _, target, source = item.lift
            if (base < target < base + nargs and target not in captured and counts[target] == 1
                    and source not in later_writes and target not in later_reads and budget[0] > 0
                    and dead_after(analysis, pc, target, budget=budget)):
                replacements[target] = source
            later_writes.add(target)
            later_reads.add(source)
        if not replacements:
            out.append(node); continue
        out[start:] = [item for item in moves if item.lift[1] not in replacements]
        args = ', '.join(register_name(replacements.get(base + i, base + i)) for i in range(1, nargs))
        call = f'{register_name(base)}({args})'
        if nresults == 1:
            out.append(Statement(call))
        else:
            dests = ', '.join(register_name(base + i) for i in range(nresults - 1))
            out.append(Statement(f'{dests} = {call}'))
    return out


def fold_literal_tables(nodes: list, analysis: ProtoAnalysis, captured: set[int], budget: list, register_name) -> list:
    """Fold a fresh, unobserved table filled solely by adjacent literals.

    Only contiguous SETLIST block one is handled. No lookup or callback can
    occur between creation and writes; each removed value register must be
    uncaptured and dead on every later path. Everything else is left intact.
    """
    out = []
    i = 0
    while i < len(nodes):
        node = nodes[i]
        if isinstance(node, If):
            out.append(If(node.condition, fold_literal_tables(node.then_body, analysis, captured, budget, register_name),
                          fold_literal_tables(node.else_body, analysis, captured, budget, register_name)))
            i += 1
            continue
        if not (isinstance(node, Statement) and node.lift and node.lift[0] == 'newtable'):
            out.append(node); i += 1; continue
        base = node.lift[1]
        j = i + 1
        while j < len(nodes) and isinstance(nodes[j], Statement) and nodes[j].lift and nodes[j].lift[0] == 'literal':
            j += 1
        count = j - i - 1
        loads = nodes[i + 1:j]
        items = nodes[j:j + count]
        if (not count or base in captured or len(items) != count
                or any(load.lift[1] != base + off or load.lift[1] in captured for off, load in enumerate(loads, 1))
                or any(not isinstance(item, Statement) or not item.lift or item.lift[0] != 'setlist_item'
                       or item.lift[2:] != (base, base + off, off, count) for off, item in enumerate(items, 1))
                or len({item.lift[1] for item in items}) != 1):
            out.append(node); i += 1; continue
        pc = items[0].lift[1]
        if not all(budget[0] > 0 and dead_after(analysis, pc, base + off, budget=budget)
                   for off in range(1, count + 1)):
            out.append(node); i += 1; continue
        out.append(Statement(f'{register_name(base)} = {{' + ', '.join(load.lift[2] for load in loads) + '}'))
        i = j + count
    return out


def remove_dead_literal_writes(nodes: list, analysis: ProtoAnalysis, captured: set[int], budget: list) -> list:
    """Drop pure literal writes only after a bounded whole-CFG liveness proof.

    Captured registers are always retained. No global reads, calls, table
    accesses, ambiguous constants, or arithmetic are classified as literals.
    """
    out = []
    for node in nodes:
        if isinstance(node, If):
            out.append(If(node.condition, remove_dead_literal_writes(node.then_body, analysis, captured, budget),
                          remove_dead_literal_writes(node.else_body, analysis, captured, budget)))
        elif (isinstance(node, Statement) and node.lift and node.lift[0] == 'literal'
              and node.instruction_pc is not None and node.lift[1] not in captured
              and budget[0] > 0 and dead_after(analysis, node.instruction_pc, node.lift[1], budget=budget)):
            continue
        else:
            out.append(node)
    return out


def open_result_groups(analysis: ProtoAnalysis) -> dict[int, tuple[int, ...]]:
    """Find single-entry adjacent open-result chains without guessing TOP.

    Each producer is a fixed-argument CALL or VARARG with open results, then
    zero or more open CALLs, terminated by a fixed-result CALL, TAILCALL or
    RETURN with open arguments. Branches into the chain reject the whole group.
    """
    predecessors = {pc: set() for pc in analysis.reachable}
    for pc in analysis.reachable:
        for target in analysis.edges[pc]:
            if target in predecessors:
                predecessors[target].add(pc)
    groups = {}
    consumed = set()
    instructions = analysis.chunk.Instructions
    for pc in sorted(analysis.reachable):
        if pc in consumed:
            continue
        op = instructions[pc]
        starts = (op.opname == 'CALL' and isinstance(op.B, int) and op.B >= 1 and op.C == 0
                  or op.opname == 'VARARG' and op.B == 0)
        if not starts or not isinstance(op.A, int):
            continue
        group, base, current = [pc], op.A, pc
        while len(group) < 64:
            nxt = current + 1
            if nxt not in analysis.reachable or analysis.edges[current] != (nxt,) or predecessors[nxt] != {current}:
                break
            consumer = instructions[nxt]
            if consumer.B != 0 or consumer.opname not in ('CALL', 'TAILCALL', 'RETURN') or not isinstance(consumer.A, int):
                break
            minimum = consumer.A if consumer.opname == 'RETURN' else consumer.A + 1
            if base < minimum:
                break
            group.append(nxt)
            if consumer.opname in ('TAILCALL', 'RETURN') or (consumer.opname == 'CALL' and isinstance(consumer.C, int) and consumer.C >= 1):
                groups[pc] = tuple(group)
                consumed.update(group[1:])
                break
            if consumer.opname != 'CALL' or consumer.C != 0:
                break
            current, base = nxt, consumer.A
    return groups


def paired_open_calls(analysis: ProtoAnalysis) -> dict[int, int]:
    """Compatibility view of the previously supported two-instruction pairs."""
    return {pc: group[1] for pc, group in open_result_groups(analysis).items() if len(group) == 2}


def definite_registers(analysis: ProtoAnalysis, groups: dict[int, tuple[int, ...]] | None = None) -> dict[int, set[int]]:
    """Must-defined registers at each reachable PC, intersecting all incoming edges.

    A loop backedge cannot define a value on its first iteration. Conditional
    writes are applied only to the corresponding successor edge. Reads are
    checked independently by code generation against these sets.
    """
    chunk = analysis.chunk
    groups = groups or {}
    universe = set(range(chunk.MaxStack))
    incoming = {pc: set(universe) for pc in analysis.reachable}
    incoming[0] = set(range(chunk.Parameters))
    queue = deque(sorted(analysis.reachable))
    in_queue = set(queue)
    def checked(start, end):
        if not isinstance(start, int) or not isinstance(end, int) or start < 0 or end >= chunk.MaxStack or end < start:
            raise Unsupported('invalid register write range')
        return set(range(start, end + 1))
    while queue:
        pc = queue.popleft(); in_queue.discard(pc)
        ins = chunk.Instructions[pc]
        op, A, B, C = ins.opname, ins.A, ins.B, ins.C
        defs = set(incoming[pc])
        if op in ('MOVE', 'LOADK', 'LOADBOOL', 'GETGLOBAL', 'GETUPVAL', 'GETTABLE', 'NEWTABLE', 'CONCAT', 'CLOSURE') or op in BINARY or op in UNARY:
            defs.update(checked(A, A))
        elif op == 'LOADNIL': defs.update(checked(A, B))
        elif op == 'SELF': defs.update(checked(A, A + 1))
        elif pc in groups:
            consumer = chunk.Instructions[groups[pc][-1]]
            if consumer.opname == 'CALL' and consumer.C > 1:
                defs.update(checked(consumer.A, consumer.A + consumer.C - 2))
        elif op == 'CALL':
            if not isinstance(C, int) or C == 0: raise Unsupported(f'pc {pc}: open call results')
            if C > 1: defs.update(checked(A, A + C - 2))
        elif op == 'VARARG':
            if not isinstance(B, int) or B < 1: raise Unsupported(f'pc {pc}: open vararg results')
            defs.update(checked(A, A + B - 1))
        elif op == 'FORPREP': defs.update(checked(A, A + 2))
        elif op == 'TFORLOOP':
            if not isinstance(C, int) or C < 1: raise Unsupported(f'pc {pc}: unsupported iterator result count')
            defs.update(checked(A + 3, A + 2 + C))
        for edge_index, target in enumerate(analysis.edges[pc]):
            if target not in incoming: continue
            out = set(defs)
            if op == 'TESTSET' and edge_index == 0: out.update(checked(A, A))
            if op == 'FORLOOP' and edge_index == 0:
                out.update(checked(A, A))
                out.update(checked(A + 3, A + 3))
            if op == 'TFORLOOP' and edge_index == 0: out.update(checked(A + 2, A + 2))
            merged = incoming[target] & out
            if merged != incoming[target]:
                incoming[target] = merged
                if target not in in_queue:
                    queue.append(target); in_queue.add(target)
    return incoming


def reconstruct(analysis: ProtoAnalysis, total_work: list | None = None, connect_closures: bool = False, nesting: int = 0, *, native_len_not_pow: bool = False, allow_ambiguous_empty: bool = False, compact_dispatch: bool = False, register_prefix: str | None = None, _force_dispatch: bool = False) -> Reconstruction:
    if register_prefix is not None and (not register_prefix.startswith('Arena') or
                                        any(c != '_' for c in register_prefix[5:]) or len(register_prefix) > 69):
        raise ValueError('invalid synthetic register prefix')
    def register_name(num):
        return f'{register_prefix}{num + 1}' if register_prefix else f'__herc_r{num}'

    original_analysis = analysis
    chunk = analysis.chunk
    result = Reconstruction(cell_captures=connect_closures)
    if nesting > 32:
        result.reason = 'candidate prototype nesting exceeds 32'
        return result
    if analysis.issues:
        result.reason = analysis.issues[0]
        return result
    if chunk.MaxStack > 180 or chunk.Parameters > chunk.MaxStack:
        result.reason = 'unsupported register count or parameter count'
        return result
    if not analysis.reachable:
        result.reason = 'empty control flow'
        return result
    # Every reachable opcode must be understood; do not silently ignore a
    # non-terminating or alternate path just because another path returned.
    for pc in sorted(analysis.reachable):
        op = chunk.Instructions[pc]
        if op.opname in PROFILE_DEPENDENT and not native_len_not_pow:
            result.reason = f'pc {pc}: {op.opname} requires a verified VM semantics profile'
            return result
        if (op.opname not in SUPPORTED and not (native_len_not_pow and op.opname in PROFILE_DEPENDENT)) or (op.opname in ('CLOSURE', 'CLOSE') and not connect_closures):
            result.reason = f'pc {pc}: unsupported {op.opname}'
            return result
        if op.unresolved:
            result.reason = f'pc {pc}: {op.unresolved[0]}'
            return result
    uses_varargs = any(chunk.Instructions[pc].opname == 'VARARG' for pc in analysis.reachable)
    # Zero-capture closures do not open a cell in this frame. Upvalues
    # forwarded from an enclosing frame already have their own shared cells.
    needs_capture_helpers = connect_closures and any(
        chunk.Instructions[pc].opname == 'CLOSE' or (
            chunk.Instructions[pc].opname == 'CLOSURE'
            and isinstance(chunk.Instructions[pc].F, int)
            and 0 <= chunk.Instructions[pc].F < len(chunk.Protos)
            and any(cap.opname == 'MOVE' for cap in chunk.Instructions[
                pc + 1:pc + 1 + chunk.Protos[chunk.Instructions[pc].F].Upvals]))
        for pc in analysis.reachable)
    groups = open_result_groups(analysis)
    if groups:
        edges = dict(analysis.edges)
        consumed = set()
        for producer, group in groups.items():
            edges[producer] = edges[group[-1]]
            for pc in group[1:]:
                del edges[pc]
                consumed.add(pc)
        analysis = replace(analysis, edges=edges, reachable=analysis.reachable - consumed)
    if compact_dispatch:
        # A single backward JMP can still form an acyclic graph. Loop opcodes
        # retain the dispatcher because their lowering requires it.
        cyclic = has_cfg_cycle(analysis) or any(
            chunk.Instructions[pc].opname in ('FORPREP', 'FORLOOP', 'TFORLOOP')
            for pc in analysis.reachable)
    else:
        cyclic = any(target <= pc for pc in analysis.reachable for target in analysis.edges[pc])
    size_budget = [0]
    liveness_budget = [200000]
    # Captured registers can be read or changed by a closure during a lookup.
    # Reject folding for them anywhere in this prototype, including backedges.
    captured_registers = set()
    for pc, inst in enumerate(chunk.Instructions):
        if inst.opname == 'CLOSURE' and inst.F is not None and 0 <= inst.F < len(chunk.Protos):
            for cap in chunk.Instructions[pc + 1:pc + 1 + chunk.Protos[inst.F].Upvals]:
                if cap.opname == 'MOVE' and isinstance(cap.B, int):
                    captured_registers.add(cap.B)
    capture_facts = possibly_open_captures(original_analysis) if compact_dispatch and groups and connect_closures else None
    open_summaries = summarize_open_groups(original_analysis, groups) if compact_dispatch and groups else {}

    def improve(nodes):
        nodes = fold_lookup_chains(nodes, captured_registers, register_name)
        nodes = inline_literal_arguments(nodes, original_analysis, captured_registers, liveness_budget, register_name, capture_facts, open_summaries)
        nodes = inline_move_arguments(nodes, original_analysis, captured_registers, liveness_budget, register_name)
        nodes = fold_literal_tables(nodes, original_analysis, captured_registers, liveness_budget, register_name)
        return remove_dead_literal_writes(nodes, original_analysis, captured_registers, liveness_budget)

    visited: Set[int] = set()
    branch_sites: Set[int] = set()

    def reg(num, defined):
        if not isinstance(num, int) or not 0 <= num < chunk.MaxStack:
            raise Unsupported(f'invalid register {num}')
        if num not in defined:
            raise Unsupported(f'unresolved register R{num}')
        return register_name(num)

    def dst(num):
        if not isinstance(num, int) or not 0 <= num < chunk.MaxStack:
            raise Unsupported(f'invalid register R{num}')
        return register_name(num)

    def candidate_literal(value):
        if isinstance(value, str) and value == '' and allow_ambiguous_empty:
            result.runtime_bindings.add('__herc_ambiguous_empty')
            return '__herc_ambiguous_empty'
        return literal(value)

    def operand(ins: Instruction, value, is_b: bool, defined):
        if ins.s if is_b else ins.a:
            idx = value - 256 if isinstance(value, int) else -1
            if not 0 <= idx < len(chunk.Constants): raise Unsupported(f'unresolved constant K{idx}')
            return candidate_literal(chunk.Constants[idx])
        return reg(value, defined)

    def index_suffix(ins: Instruction, value, is_b: bool, defined):
        """Use field syntax only for identifier constants; no names are inferred."""
        constant = ins.s if is_b else ins.a
        if compact_dispatch and constant and isinstance(value, int):
            idx = value - 256
            if 0 <= idx < len(chunk.Constants) and identifier(chunk.Constants[idx]):
                return '.' + chunk.Constants[idx]
        return '[' + operand(ins, value, is_b, defined) + ']'

    def trace(start: int, defined: Set[int], ancestors: Set[int], depth: int, dispatch: bool = False) -> list:
        if depth > 64: raise Unsupported('branch nesting exceeds 64')
        statements = []
        pc = start
        while True:
            if pc in ancestors: raise Unsupported('cyclic control flow')
            if pc not in analysis.edges: raise Unsupported(f'invalid control-flow target {pc}')
            size_budget[0] += 1
            if total_work is not None:
                total_work[0] += 1
                if total_work[0] > 200000:
                    raise Unsupported('aggregate reconstruction work budget exceeded')
            if size_budget[0] > 10000: raise Unsupported('structured output budget exceeded')
            ancestors.add(pc)
            visited.add(pc)
            ins = chunk.Instructions[pc]
            op = ins.opname
            A, B, C = ins.A, ins.B, ins.C
            nexts = analysis.edges[pc]
            if op in ('EQ', 'LT', 'LE', 'TEST', 'TESTSET'):
                if op in ('TEST', 'TESTSET'):
                    if C not in (0, 1): raise Unsupported(f'pc {pc}: invalid {op} flag')
                    val = reg(B if op == 'TESTSET' else A, defined)
                    cond = val if C else 'not ' + val
                else:
                    if A not in (0, 1): raise Unsupported(f'pc {pc}: invalid comparison flag')
                    symbol = {'EQ': '==', 'LT': '<', 'LE': '<='}[op]
                    expr = f'{operand(ins, B, True, defined)} {symbol} {operand(ins, C, False, defined)}'
                    cond = f'({expr})' if A else f'not ({expr})'
                branch_sites.add(pc)
                visited.add(pc + 1)  # branch consumes the paired JMP
                yes_defined = set(defined)
                assign = []
                if op == 'TESTSET':
                    assign = [Statement(f'{dst(A)} = {reg(B, defined)}')]
                    yes_defined.add(A)
                if dispatch:
                    yes = assign + [Statement(f'__herc_pc = {nexts[0]}', ('dispatch', nexts[0]))]
                    no = [Statement(f'__herc_pc = {nexts[1]}', ('dispatch', nexts[1]))]
                else:
                    yes = assign + trace(nexts[0], yes_defined, set(ancestors), depth + 1)
                    no = trace(nexts[1], set(defined), set(ancestors), depth + 1)
                statements.append(If(cond, yes, no))
                return statements
            if op == 'JMP':
                if dispatch:
                    statements.append(Statement(f'__herc_pc = {nexts[0]}', ('dispatch', nexts[0])))
                    return statements
                pc = nexts[0]
                continue
            if op == 'FORPREP':
                if not dispatch: raise Unsupported('loop requires graph reconstruction')
                init, limit, step = (reg(A + j, defined) for j in range(3))
                result.runtime_bindings.add('__herc_vm_tonumber')
                statements.append(Statement(f'do local __herc_i, __herc_l, __herc_s = __herc_vm_tonumber({init}), __herc_vm_tonumber({limit}), __herc_vm_tonumber({step}); {dst(A)} = __herc_i - __herc_s; {dst(A+1)} = __herc_l; {dst(A+2)} = __herc_s end'))
                statements.append(Statement(f'__herc_pc = {nexts[0]}', ('dispatch', nexts[0])))
                return statements
            if op == 'FORLOOP':
                if not dispatch: raise Unsupported('loop requires graph reconstruction')
                index, limit, step = (reg(A + j, defined) for j in range(3))
                result.runtime_bindings.add('__herc_vm_abs')
                statements.append(Statement(f'do local __herc_step = {step}; local __herc_n = {index} + __herc_step; local __herc_limit = {limit}; local __herc_positive = __herc_step == __herc_vm_abs(__herc_step); if (__herc_positive and __herc_n <= __herc_limit) or (not __herc_positive and __herc_n >= __herc_limit) then {dst(A)} = __herc_n; {dst(A+3)} = __herc_n; __herc_pc = {nexts[0]} else __herc_pc = {nexts[1]} end end'))
                branch_sites.add(pc)
                return statements
            if op == 'TFORLOOP':
                if not dispatch: raise Unsupported('loop requires graph reconstruction')
                if not isinstance(C, int) or C < 1: raise Unsupported(f'pc {pc}: unsupported iterator result count')
                fn, state, control = (reg(A + j, defined) for j in range(3))
                dests = [dst(A + 3 + j) for j in range(C)]
                statements.append(Statement(f'{", ".join(dests)} = {fn}({state}, {control})'))
                statements.append(If(f'{dests[0]} ~= nil', [Statement(f'{dst(A+2)} = {dests[0]}'), Statement(f'__herc_pc = {nexts[0]}')], [Statement(f'__herc_pc = {nexts[1]}')]))
                branch_sites.add(pc)
                visited.add(pc + 1)
                return statements
            expr = None
            lift = None
            if op == 'MOVE':
                expr = reg(B, defined)
                lift = ('move', A, B)
            elif op in ('GETUPVAL', 'SETUPVAL'):
                if not isinstance(B, int) or not 0 <= B < chunk.Upvals:
                    raise Unsupported(f'pc {pc}: invalid upvalue U{B}')
                if connect_closures:
                    result.runtime_bindings.add('__herc_up')
                    if op == 'GETUPVAL': expr = f'__herc_up[{B}].get()'
                    else: statements.append(Statement(f'__herc_up[{B}].set({reg(A, defined)})'))
                else:
                    name = f'__herc_u{B}'
                    if op == 'GETUPVAL': expr = name
                    else: statements.append(Statement(f'{name} = {reg(A, defined)}'))
            elif op == 'CLOSE':
                if not connect_closures: raise Unsupported(f'pc {pc}: closure integration is disabled')
                if not isinstance(A, int) or not 0 <= A <= chunk.MaxStack:
                    raise Unsupported(f'pc {pc}: invalid CLOSE base')
                statements.append(Statement(f'__herc_close({A})'))
            elif op == 'CLOSURE':
                if not connect_closures: raise Unsupported(f'pc {pc}: closure integration is disabled')
                if ins.F is None or not 0 <= ins.F < len(chunk.Protos):
                    raise Unsupported(f'pc {pc}: invalid closure prototype')
                child = chunk.Protos[ins.F]
                # Upvalue cells are shared by register number until CLOSE.
                captures = []
                for i in range(child.Upvals):
                    pseudo = chunk.Instructions[pc + 1 + i]
                    if pseudo.opname == 'MOVE':
                        # A closure may capture its own destination (the common
                        # recursive-local shape). The capture stores accessors,
                        # not the value, and cannot invoke the child before the
                        # closure assignment completes. Other captures must
                        # still be definitely defined at this instruction.
                        name = dst(A) if pseudo.B == A else reg(pseudo.B, defined)
                        captures.append(f'[{i}] = __herc_capture({pseudo.B}, function() return {name} end, function(__herc_v) {name} = __herc_v end)')
                    elif pseudo.opname == 'GETUPVAL':
                        if not isinstance(pseudo.B, int) or not 0 <= pseudo.B < chunk.Upvals:
                            raise Unsupported(f'pc {pc}: invalid enclosing upvalue')
                        result.runtime_bindings.add('__herc_up')
                        captures.append(f'[{i}] = __herc_up[{pseudo.B}]')
                    else:
                        raise Unsupported(f'pc {pc}: invalid closure capture')
                    visited.add(pc + 1 + i)
                from .vm_analysis import analyse_proto
                nested_result = reconstruct(analyse_proto(child, f'{analysis.path}.P{ins.F}'), total_work, True, nesting + 1, native_len_not_pow=native_len_not_pow, allow_ambiguous_empty=allow_ambiguous_empty, compact_dispatch=compact_dispatch, register_prefix=register_prefix)
                if not nested_result.source:
                    raise Unsupported(f'pc {pc}: child P{ins.F}: {nested_result.reason}')
                result.runtime_bindings.update(nested_result.runtime_bindings - {'__herc_up'})
                if compact_dispatch and not captures:
                    # The child cannot refer to __herc_up when Upvals == 0.
                    expr = nested_result.source
                else:
                    expr = '(function(__herc_up) return ' + nested_result.source + ' end)({' + ', '.join(captures) + '})'
            elif op == 'LOADK':
                if not ins.g or ins.F is None or not 0 <= ins.F < len(chunk.Constants):
                    raise Unsupported(f'pc {pc}: unresolved LOADK')
                expr = candidate_literal(chunk.Constants[ins.F])
                if isinstance(chunk.Constants[ins.F], (bool, int, float, str)) and chunk.Constants[ins.F] != '':
                    lift = ('literal', A, expr)
            elif op == 'LOADBOOL':
                if B not in (0, 1) or C not in (0, 1): raise Unsupported(f'pc {pc}: invalid LOADBOOL')
                expr = 'true' if B else 'false'
                lift = ('literal', A, expr)
            elif op == 'LOADNIL':
                if B is None or B < A: raise Unsupported(f'pc {pc}: invalid LOADNIL range')
                dests = [dst(i) for i in range(A, B + 1)]
                statements.append(Statement(', '.join(dests) + ' = ' + ', '.join('nil' for _ in dests)))
                defined.update(range(A, B + 1))
            elif op in ('GETGLOBAL', 'SETGLOBAL'):
                if not ins.g or ins.F is None or not 0 <= ins.F < len(chunk.Constants): raise Unsupported(f'pc {pc}: unresolved global')
                name = chunk.Constants[ins.F]
                if not identifier(name): raise Unsupported(f'pc {pc}: non-identifier global')
                if op == 'GETGLOBAL':
                    expr = name
                    lift = ('lookup', A, expr)
                else: statements.append(Statement(f'{name} = {reg(A, defined)}'))
            elif op == 'NEWTABLE':
                expr = '{}'
                lift = ('newtable', A)
            elif op == 'GETTABLE':
                key = index_suffix(ins, C, False, defined)
                expr = f'{reg(B, defined)}{key}'
                if B == A and ins.a:
                    lift = ('index', A, key)
                elif ins.a and key.startswith('.'):
                    lift = ('method_lookup', A, B, key[1:])
            elif op == 'SETTABLE':
                statements.append(Statement(f'{reg(A, defined)}{index_suffix(ins, B, True, defined)} = {operand(ins, C, False, defined)}'))
            elif op == 'SETLIST':
                if B is None or B == 0 or C is None:
                    raise Unsupported(f'pc {pc}: open SETLIST')
                block = C
                if C == 0:
                    block = chunk.Instructions[pc + 1].raw
                    visited.add(pc + 1)
                if block < 1 or block > 0x7fffffff:
                    raise Unsupported(f'pc {pc}: invalid SETLIST block')
                table = reg(A, defined)
                for j in range(1, B + 1):
                    statements.append(Statement(f'{table}[{(block - 1) * 50 + j}] = {reg(A + j, defined)}', ('setlist_item', pc, A, A + j, (block - 1) * 50 + j, B)))
            elif op == 'SELF':
                key = operand(ins, C, False, defined)
                obj = reg(B, defined)
                index = C - 256 if ins.a and isinstance(C, int) else -1
                if compact_dispatch and 0 <= index < len(chunk.Constants) and identifier(chunk.Constants[index]):
                    # Only a literal key: no mutable key register is re-read
                    # after writing A+1. Preserve assignment and lookup order.
                    statements.append(Statement(f'{dst(A + 1)} = {obj}', ('move', A + 1, B)))
                    method_lift = ('index', A, '.' + chunk.Constants[index]) if B == A else ('method_lookup', A, B, chunk.Constants[index])
                    statements.append(Statement(f'{dst(A)} = {reg(B, defined)}.{chunk.Constants[index]}', method_lift))
                else:
                    statements.append(Statement(f'do local __herc_key = {key}; {dst(A + 1)} = {obj}; {dst(A)} = {reg(B, defined)}[__herc_key] end'))
                defined.update((A, A + 1))
            elif op == 'CONCAT':
                # Hercules VMStrings/Opcode profile: concatenate left-to-right,
                # converting each value with the wrapper's captured functions.
                # This is NOT Lua's native right-associative concat opcode.
                # The actual wrapper bindings are deliberately left external;
                # this remains a candidate, never a certified full program.
                if not isinstance(B, int) or not isinstance(C, int) or B > C:
                    raise Unsupported(f'pc {pc}: invalid CONCAT range')
                values = [reg(i, defined) for i in range(B, C + 1)]
                result.runtime_bindings.update(('__herc_vm_type', '__herc_vm_tostring', '__herc_vm_format'))
                statements.append(Statement('do local __herc_concat = ""'))
                for value in values:
                    statements.append(Statement(
                        f'do local __herc_value = {value}; '
                        'if __herc_vm_type(__herc_value) == "number" then '
                        'if __herc_value % 1 == 0 then '
                        '__herc_concat = __herc_concat .. __herc_vm_format("%d", __herc_value) '
                        'else __herc_concat = __herc_concat .. __herc_vm_format("%g", __herc_value) end '
                        'else __herc_concat = __herc_concat .. __herc_vm_tostring(__herc_value) end end'))
                statements.append(Statement(f'{dst(A)} = __herc_concat end'))
                defined.add(A)
            elif op in BINARY:
                expr = f'({operand(ins, B, True, defined)} {BINARY[op]} {operand(ins, C, False, defined)})'
            elif op in UNARY: expr = f'({UNARY[op]}{reg(B, defined)})'
            elif pc in groups:
                group = groups[pc]
                # Count work for the records folded into this block as well.
                size_budget[0] += len(group) - 1
                if total_work is not None:
                    total_work[0] += len(group) - 1
                    if total_work[0] > 200000: raise Unsupported('aggregate reconstruction work budget exceeded')
                if size_budget[0] > 10000: raise Unsupported('structured output budget exceeded')
                result.runtime_bindings.update(('__herc_vm_select', '__herc_vm_unpack'))
                if op == 'CALL':
                    fn = reg(A, defined)
                    args = ', '.join(reg(A + j, defined) for j in range(1, B))
                    pack = '(function(...) return {n = __herc_vm_select("#", ...), ...} end)'
                    statements.append(Statement('do local __herc_values = ' + pack + '(' + fn + '(' + args + '))', ('open_call', pc, A, B, group[-1])))
                else:
                    dst(A)
                    statements.append(Statement('do local __herc_values = __herc_varargs'))
                base = A
                for consumer_pc in group[1:]:
                    # Write in-range values before calling the next function;
                    # captured upvalues may observe these register updates.
                    for offset in range(chunk.MaxStack - base):
                        regnum = base + offset
                        # The open values themselves still flow to every
                        # consumer.  Only omit the mirror write to a register
                        # when no capture can observe it and no path after the
                        # group reads it before a definite overwrite.  Later
                        # consumers in this group read their call target and
                        # fixed prefix strictly below the current base.
                        if (compact_dispatch and regnum not in (capture_facts.get(pc, captured_registers) if capture_facts is not None else captured_registers)
                                and liveness_budget[0] > 0
                                and dead_after(original_analysis, group[-1], regnum, budget=liveness_budget, open_summaries=open_summaries)):
                            continue
                        statements.append(Statement(f'if __herc_values.n >= {offset + 1} then {dst(regnum)} = __herc_values[{offset + 1}] end'))
                    consumer = chunk.Instructions[consumer_pc]
                    start = consumer.A if consumer.opname == 'RETURN' else consumer.A + 1
                    prefix = [reg(i, defined) for i in range(start, base)]
                    values = ', '.join(prefix + ['__herc_vm_unpack(__herc_values, 1, __herc_values.n)'])
                    visited.add(consumer_pc)
                    if consumer.opname == 'RETURN':
                        if needs_capture_helpers: statements.append(Statement('__herc_close(0)'))
                        statements.append(Statement('return ' + values + ' end', ('terminal',)))
                        return statements
                    target = reg(consumer.A, defined)
                    call = f'{target}({values})'
                    if consumer.opname == 'TAILCALL':
                        if needs_capture_helpers: statements.append(Statement('__herc_close(0)'))
                        statements.append(Statement('return ' + call + ' end', ('terminal',)))
                        return statements
                    if consumer.C == 0:
                        statements.append(Statement('__herc_values = (function(...) return {n = __herc_vm_select("#", ...), ...} end)(' + call + ')'))
                        base = consumer.A
                        continue
                    if consumer.C == 1:
                        statements.append(Statement(call + ' end'))
                    else:
                        dests = [dst(consumer.A + j) for j in range(consumer.C - 1)]
                        statements.append(Statement(', '.join(dests) + ' = ' + call + ' end'))
                        defined.update(range(consumer.A, consumer.A + consumer.C - 1))
            elif op == 'VARARG':
                if not isinstance(B, int) or B < 1: raise Unsupported(f'pc {pc}: open vararg results')
                dests = [dst(A + j) for j in range(B)]
                statements.append(Statement(', '.join(dests) + ' = ' + ', '.join(f'__herc_varargs[{j + 1}]' for j in range(B))))
                defined.update(range(A, A + B))
            elif op == 'CALL':
                if B is None or C is None or B == 0 or C == 0:
                    raise Unsupported(f'pc {pc}: open call arguments/results')
                fn = reg(A, defined)
                args = ', '.join(reg(A + j, defined) for j in range(1, B))
                call = f'{fn}({args})'
                if C == 1: statements.append(Statement(call, ('call', pc, A, B, C)))
                else:
                    dests = [dst(A + j) for j in range(C - 1)]
                    statements.append(Statement(', '.join(dests) + ' = ' + call, ('call', pc, A, B, C)))
                    defined.update(range(A, A + C - 1))
            elif op == 'TAILCALL':
                if B is None or B == 0: raise Unsupported(f'pc {pc}: open tail-call arguments')
                fn = reg(A, defined)
                args = ', '.join(reg(A + j, defined) for j in range(1, B))
                if needs_capture_helpers: statements.append(Statement('__herc_close(0)'))
                statements.append(Statement(f'return {fn}({args})', ('terminal',)))
                return statements
            elif op == 'RETURN':
                if B is None or B == 0: raise Unsupported(f'pc {pc}: open return')
                values = ', '.join(reg(A + j, defined) for j in range(B - 1))
                if needs_capture_helpers: statements.append(Statement('__herc_close(0)'))
                statements.append(Statement('return' + (' ' + values if values else ''), ('terminal',)))
                return statements
            else: raise Unsupported(f'pc {pc}: unsupported {op}')
            if expr is not None:
                statements.append(Statement(f'{dst(A)} = {expr}', lift, pc if lift and lift[0] == 'literal' else None))
                defined.add(A)
            if dispatch:
                statements.append(Statement(f'__herc_pc = {nexts[0]}', ('dispatch', nexts[0])))
                return statements
            pc = nexts[0]

    try:
        if cyclic or _force_dispatch:
            facts = definite_registers(analysis, groups)
            blocks = []
            for pc in sorted(analysis.reachable):
                blocks.append((pc, trace(pc, facts[pc], set(), 0, dispatch=True)))
            if compact_dispatch:
                # Fuse only linear, single-predecessor blocks.  Control-flow
                # joins and loop entries retain their dispatcher targets.
                predecessors = {pc: set() for pc in analysis.reachable}
                for pc in analysis.reachable:
                    for target in analysis.edges[pc]:
                        if target in predecessors:
                            predecessors[target].add(pc)
                block_map = dict(blocks)
                consumed = set()
                compacted = []
                for pc, _ in blocks:
                    if pc in consumed:
                        continue
                    chain = []
                    current = pc
                    while True:
                        consumed.add(current)
                        nodes = block_map[current]
                        targets = analysis.edges[current]
                        if (len(targets) == 1 and nodes and isinstance(nodes[-1], Statement)
                                and nodes[-1].text == f'__herc_pc = {targets[0]}'
                                and targets[0] != 0 and targets[0] not in consumed
                                and predecessors.get(targets[0]) == {current}):
                            chain.extend(nodes[:-1])
                            current = targets[0]
                        else:
                            chain.extend(nodes)
                            break
                    compacted.append((pc, chain))
                blocks = compacted
            structured = None
            if compact_dispatch:
                blocks = [(pc, improve(nodes)) for pc, nodes in blocks]
                if cyclic and not _force_dispatch:
                    structured = structure_single_cycle(analysis, blocks)
                # A linear block whose only exit returns to its own entry is
                # an actual endless loop, not dead code. Keep every operation
                # and its order; only replace the dispatch backedge.
                blocks = [(pc, [Forever(nodes[:-1])]
                           if nodes and isinstance(nodes[-1], Statement)
                           and nodes[-1].lift == ('dispatch', pc)
                           else nodes) for pc, nodes in blocks]
            body = structured if structured is not None else []
        else:
            structured = None
            body = trace(0, set(range(chunk.Parameters)), set(), 0)
            if compact_dispatch:
                body = improve(body)
        params = ', '.join([*(register_name(i) for i in range(chunk.Parameters)), *(['...'] if uses_varargs else [])])
        locals_ = ', '.join(register_name(i) for i in range(chunk.Parameters, chunk.MaxStack))
        header = [f'function({params})']
        if locals_: header.append('    local ' + locals_)
        if uses_varargs:
            result.runtime_bindings.add('__herc_vm_select')
            header.append('    local __herc_varargs = {n = __herc_vm_select("#", ...), ...}')
        if needs_capture_helpers:
            header.extend([
                '    local __herc_open = {}',
                '    local function __herc_capture(i, get, set)',
                '        local cell = __herc_open[i]',
                '        if not cell then cell = {get = get, set = set}; __herc_open[i] = cell end',
                '        return cell',
                '    end',
                '    local function __herc_close(base)',
                f'        for i = base, {chunk.MaxStack - 1} do',
                '            local cell = __herc_open[i]',
                '            if cell then',
                '                local value = cell.get()',
                '                cell.get = function() return value end',
                '                cell.set = function(v) value = v end',
                '                __herc_open[i] = nil',
                '            end',
                '        end',
                '    end',
            ])
        if (cyclic or _force_dispatch) and structured is None:
            header.extend(['    local __herc_pc = 0', '    while true do'])
            for i, (pc, nodes) in enumerate(blocks):
                header.append(f"        {'if' if i == 0 else 'elseif'} __herc_pc == {pc} then")
                header.extend(render(nodes, 3))
            header.extend(['        else', '            error("invalid Hercules control-flow target")', '        end', '    end'])
            result.source = '\n'.join(header + ['end'])
        else:
            result.source = '\n'.join(header + render(body) + ['end'])
        if len(result.source.encode('utf-8')) > 1024 * 1024:
            if structured is not None and not _force_dispatch:
                return reconstruct(original_analysis, total_work, connect_closures, nesting,
                                   native_len_not_pow=native_len_not_pow, allow_ambiguous_empty=allow_ambiguous_empty,
                                   compact_dispatch=compact_dispatch, register_prefix=register_prefix, _force_dispatch=True)
            raise Unsupported('candidate function exceeds output budget')
        result.translated = visited
        result.branches = len(branch_sites)
        if cyclic:
            result.loop_edges = sum(target <= pc for pc in analysis.reachable for target in analysis.edges[pc])
    except (Unsupported, RecursionError) as exc:
        # Acyclic graphs with many joins can explode if both branches are
        # recursively duplicated. Retry as a bounded CFG dispatcher rather
        # than dropping the function. This remains an isolated candidate.
        if not cyclic and not _force_dispatch and (str(exc) in ('structured output budget exceeded', 'branch nesting exceeds 64') or isinstance(exc, RecursionError)):
            return reconstruct(original_analysis, total_work, connect_closures, nesting,
                               native_len_not_pow=native_len_not_pow, allow_ambiguous_empty=allow_ambiguous_empty,
                               compact_dispatch=compact_dispatch, register_prefix=register_prefix, _force_dispatch=True)
        result.source = ''
        result.reason = str(exc) or 'reconstruction depth exceeded'
    return result
