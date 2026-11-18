"""Conservative register liveness for a small, explicit VM opcode subset.

Used solely for optional candidate readability. Unknown effects are barriers;
this module never examines generated Lua text or executes the input.
"""
from __future__ import annotations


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


def dead_after(analysis, pc: int, register: int, limit: int = 10000, budget: list | None = None) -> bool:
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
        access = _access(analysis.chunk.Instructions[node], analysis.chunk.MaxStack)
        if access is None:
            return False
        reads, writes = access
        if register in reads:
            return False
        if register not in writes:
            pending.extend(analysis.edges.get(node, ()))
    return True
