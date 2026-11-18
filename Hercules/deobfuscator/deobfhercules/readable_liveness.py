"""Conservative register liveness for a small, explicit VM opcode subset.

Used solely for optional candidate readability. Unknown effects are barriers;
this module never examines generated Lua text or executes the input.
"""
from __future__ import annotations

from collections import deque


def _access(ins, stack):
    op, a, b, c = ins.opname, ins.A, ins.B, ins.C
    if not isinstance(a, int): return None
    reads, writes = set(), set()
    def operand(value, const):
        if not const:
            if not isinstance(value, int) or not 0 <= value < stack:
                raise ValueError('invalid register operand')
            reads.add(value)
    try:
        if op in ('LOADK', 'LOADBOOL', 'GETGLOBAL', 'GETUPVAL', 'NEWTABLE'):
            writes.add(a)
        elif op == 'LOADNIL':
            if not isinstance(b, int) or b < a or b >= stack: return None
            writes.update(range(a, b + 1))
        elif op in ('SETGLOBAL', 'SETUPVAL'):
            operand(a, False)
        elif op == 'CLOSE':
            pass  # callers exclude registers whose open cells can observe writes
        elif op == 'CONCAT':
            if not isinstance(b, int) or not isinstance(c, int) or b > c: return None
            for i in range(b, c + 1): operand(i, False)
            writes.add(a)
        elif op == 'MOVE':
            operand(b, False); writes.add(a)
        elif op == 'GETTABLE':
            operand(b, False); operand(c, ins.a); writes.add(a)
        elif op == 'SETTABLE':
            operand(a, False); operand(b, ins.s); operand(c, ins.a)
        elif op == 'SELF':
            operand(b, False); operand(c, ins.a); writes.update((a, a + 1))
        elif op in ('ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW'):
            operand(b, ins.s); operand(c, ins.a); writes.add(a)
        elif op in ('UNM', 'NOT', 'LEN'):
            operand(b, False); writes.add(a)
        elif op in ('EQ', 'LT', 'LE'):
            operand(b, ins.s); operand(c, ins.a)
        elif op == 'TEST':
            operand(a, False)
        elif op == 'TESTSET':
            operand(b, False)  # conditional write does not kill the old value
        elif op == 'FORPREP':
            for i in range(a, a + 3): operand(i, False)
            writes.update(range(a, a + 3))
        elif op == 'FORLOOP':
            for i in range(a, a + 3): operand(i, False)
            # Both writes depend on the loop continuing, so neither kills.
        elif op == 'TFORLOOP':
            if not isinstance(c, int) or c < 1 or a + 2 + c >= stack: return None
            for i in range(a, a + 3): operand(i, False)
            writes.update(range(a + 3, a + 3 + c))
        elif op == 'JMP':
            pass
        elif op == 'CALL':
            if not isinstance(b, int) or not isinstance(c, int) or b < 1 or c < 1:
                return None  # open stack ranges are deliberately barriers
            if a + b > stack or a + c - 1 > stack:
                return None
            reads.update(range(a, a + b))
            writes.update(range(a, a + c - 1))
        elif op in ('RETURN', 'TAILCALL'):
            if not isinstance(b, int) or b < 1:
                return None
            end = a + b - (1 if op == 'RETURN' else 0)
            if end > stack:
                return None
            reads.update(range(a, end))
        elif op == 'SETLIST':
            if not isinstance(b, int) or b < 1:
                return None
            if a + b >= stack:
                return None
            reads.update(range(a, a + b + 1))
        elif op == 'CLOSURE':
            writes.add(a)  # captured registers are excluded separately
        else:
            return None
        if any(r < 0 or r >= stack for r in reads | writes): return None
    except ValueError:
        return None
    return reads, writes


def summarize_open_groups(analysis, groups):
    """Summarize only proven single-entry open-result chains.

    Mirror writes are conditional and are *not* definite kills. Arguments
    below the current open-result base and each function register are reads;
    the final fixed-result CALL is the only definite register write. Rejected
    chains retain the normal unknown-effect barrier.
    """
    chunk = analysis.chunk
    stack = chunk.MaxStack
    result = {}
    predecessors = {pc: set() for pc in analysis.reachable}
    for source in analysis.reachable:
        for target in analysis.edges.get(source, ()):
            if target in predecessors:
                predecessors[target].add(source)
    for pc, group in groups.items():
        if pc not in analysis.reachable or not group or group[0] != pc or len(group) < 2:
            continue
        producer = chunk.Instructions[pc]
        base = producer.A
        if not isinstance(base, int) or not 0 <= base < stack:
            continue
        reads, writes = set(), set()
        if producer.opname == 'CALL' and producer.C == 0 and isinstance(producer.B, int) and producer.B >= 1 and base + producer.B <= stack:
            reads.update(range(base, base + producer.B))
        elif not (producer.opname == 'VARARG' and producer.B == 0):
            continue
        valid = True
        for i, node in enumerate(group[1:], 1):
            if node not in analysis.reachable or predecessors.get(node) != {group[i - 1]}:
                valid = False; break
            op = chunk.Instructions[node]
            if analysis.edges.get(group[i - 1]) != (node,) or op.B != 0 or not isinstance(op.A, int):
                valid = False; break
            if op.opname not in ('CALL', 'TAILCALL', 'RETURN') or not 0 <= op.A < stack:
                valid = False; break
            start = op.A if op.opname == 'RETURN' else op.A + 1
            if start > base:
                valid = False; break
            reads.update(range(start, base))
            if op.opname != 'RETURN':
                reads.add(op.A)
            last = i == len(group) - 1
            if op.opname in ('RETURN', 'TAILCALL'):
                if not last: valid = False
            elif op.C == 0:
                if last: valid = False
                base = op.A
            elif isinstance(op.C, int) and op.C >= 1 and last and op.A + op.C - 1 <= stack:
                writes.update(range(op.A, op.A + op.C - 1))
            else:
                valid = False
            if not valid:
                break
        if valid:
            result[pc] = (frozenset(reads), frozenset(writes), group[-1], len(group))
    return result


def dead_after(analysis, pc: int, register: int, limit: int = 10000, budget: list | None = None, open_summaries=None) -> bool:
    """True only if every path overwrites or terminates before reading register."""
    pending = list(analysis.edges.get(pc, ()))
    seen = set()
    while pending:
        node = pending.pop()
        if node in seen:
            continue
        seen.add(node)
        if budget is not None:
            budget[0] -= 1
            if budget[0] < 0:
                return False
        if len(seen) > limit or node not in analysis.reachable:
            return False
        summary = open_summaries.get(node) if open_summaries else None
        if summary is not None:
            reads, writes, last, cost = summary
            if budget is not None:
                budget[0] -= cost - 1
                if budget[0] < 0: return False
            if register in reads: return False
            if register not in writes:
                pending.extend(analysis.edges.get(last, ()))
            continue
        access = _access(analysis.chunk.Instructions[node], analysis.chunk.MaxStack)
        if access is None:
            return False
        reads, writes = access
        ins = analysis.chunk.Instructions[node]
        if ins.opname == 'CLOSURE':
            # Capturing a local preserves its current value for a later call;
            # it is a read even if the closure is not called immediately.
            if not isinstance(ins.F, int) or not 0 <= ins.F < len(analysis.chunk.Protos): return False
            count = analysis.chunk.Protos[ins.F].Upvals
            captures = analysis.chunk.Instructions[node + 1:node + 1 + count]
            if len(captures) != count: return False
            for cap in captures:
                if cap.opname == 'MOVE':
                    if not isinstance(cap.B, int) or not 0 <= cap.B < analysis.chunk.MaxStack: return False
                    reads.add(cap.B)
                elif cap.opname != 'GETUPVAL': return False
        if register in reads:
            return False
        if register not in writes:
            pending.extend(analysis.edges.get(node, ()))
    return True


def possibly_open_captures(analysis, limit: int = 200000):
    """Conservative may-open register cells at every reachable instruction.

    CLOSE detaches existing cells from registers. Merge by union so an open
    cell on any incoming path is retained. Invalid data or work exhaustion
    returns None and callers must fall back to the global captured set.
    """
    if 0 not in analysis.reachable:
        return None
    incoming = {0: set()}
    queue = deque([0])
    in_queue = {0}
    chunk = analysis.chunk
    while queue:
        limit -= 1
        if limit < 0:
            return None
        pc = queue.popleft()
        in_queue.discard(pc)
        ins = chunk.Instructions[pc]
        cells = set(incoming[pc])
        if ins.opname == 'CLOSURE':
            if not isinstance(ins.F, int) or not 0 <= ins.F < len(chunk.Protos): return None
            count = chunk.Protos[ins.F].Upvals
            caps = chunk.Instructions[pc + 1:pc + 1 + count]
            if len(caps) != count: return None
            for cap in caps:
                if cap.opname == 'MOVE':
                    if not isinstance(cap.B, int) or not 0 <= cap.B < chunk.MaxStack: return None
                    cells.add(cap.B)
                elif cap.opname != 'GETUPVAL': return None
        elif ins.opname == 'CLOSE':
            if not isinstance(ins.A, int) or not 0 <= ins.A <= chunk.MaxStack: return None
            cells = {r for r in cells if r < ins.A}
        for target in analysis.edges.get(pc, ()):
            if target not in analysis.reachable: return None
            old = incoming.get(target)
            merged = cells if old is None else old | cells
            if old is None or merged != old:
                incoming[target] = set(merged)
                if target not in in_queue:
                    queue.append(target)
                    in_queue.add(target)
    return incoming if len(incoming) == len(analysis.reachable) else None
