# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded conservative may-liveness for generated structured candidate ASTs.

The analysis is informational and does not authorize optimizations. Calls are
assumed unable to inspect synthetic locals via debug facilities, as in the
existing source-candidate contract. This is not SSA or semantic verification.
"""
from __future__ import annotations

from image import A

MAX_TRANSFERS = 120_000


class FlowLimit(Exception):
    pass


def analyze(tree, registers):
    regs = set(registers)
    order = lambda values: sorted(values, key=lambda x: int(x[1:]))
    loops = [n for n in A.walk(tree) if isinstance(n, (A.While, A.NumericFor))]
    loop_ids = {id(node): i for i, node in enumerate(loops)}
    headers = {}
    count = 0
    peak = 0
    all_live = set()
    incomplete = False

    def tick(live):
        nonlocal count, peak
        count += 1
        if count > MAX_TRANSFERS:
            raise FlowLimit()
        peak = max(peak, len(live))
        all_live.update(live)
        return live

    def uses(value):
        return {n.name for n in A.walk(value) if isinstance(n, A.Name) and n.name in regs}

    def block(node, live, break_live):
        for stmt in reversed(node.stmts):
            live = statement(stmt, live, break_live)
        return live

    def loop(stmt, after, break_live):
        # Consider loop exit even for literal-true conditions. This is a
        # conservative over-approximation, not a termination claim.
        if isinstance(stmt, A.While):
            condition = uses(stmt.cond)
        else:
            condition = uses([stmt.start, stmt.stop, stmt.step])
        head = after | condition
        for _ in range(len(regs) + 2):
            before = block(stmt.body, head, after)
            new = after | condition | before
            if new == head:
                headers.setdefault(loop_ids[id(stmt)], set()).update(new)
                return tick(new)
            head = new
        raise FlowLimit()

    def statement(stmt, after, break_live):
        nonlocal incomplete
        after = tick(set(after))
        if isinstance(stmt, A.Assign):
            writes = {t.name for t in stmt.targets if isinstance(t, A.Name) and t.name in regs}
            reads = uses(stmt.values) | uses([t for t in stmt.targets if not isinstance(t, A.Name)])
            return tick(reads | (after - writes))
        if isinstance(stmt, A.LocalAssign):
            writes = set(stmt.names) & regs
            return tick(uses(stmt.values) | (after - writes))
        if isinstance(stmt, A.CallStat):
            return tick(uses(stmt.call) | after)
        if isinstance(stmt, A.Return):
            return tick(uses(stmt.values))
        if isinstance(stmt, A.Break):
            if break_live is None:
                incomplete = True
                return tick(set(regs))
            return tick(set(break_live))
        if isinstance(stmt, A.If):
            live = set(after) if stmt.orelse is None else block(stmt.orelse, set(after), break_live)
            for condition, body in stmt.branches:
                live |= uses(condition) | block(body, set(after), break_live)
            return tick(live)
        if isinstance(stmt, A.Do):
            return tick(block(stmt.body, after, break_live))
        if isinstance(stmt, (A.While, A.NumericFor)):
            return loop(stmt, after, break_live)
        # Unsupported statements are deliberately treated as reading every
        # register, rather than guessing their semantics.
        incomplete = True
        return tick(set(regs))

    try:
        entry = block(tree, set(), None)
    except (FlowLimit, RecursionError):
        return {'status': 'budget-exceeded', 'transfer_limit': MAX_TRANSFERS,
                'semantic_equivalence_status': 'not verified'}
    return {
        'status': 'conservative-incomplete' if incomplete else 'conservative-structured-may-liveness',
        'entry_may_live': order(entry),
        'registers_may_be_live': order(all_live),
        'peak_may_live_registers': peak,
        'loop_headers': [{'index': i, 'may_live': order(headers.get(i, set()))} for i in range(len(loops))],
        'transfers': count,
        'transfer_limit': MAX_TRANSFERS,
        'limitations': 'generated AST only; no SSA, debugger effects, exception-flow or semantic proof',
        'semantic_equivalence_status': 'not verified',
    }
