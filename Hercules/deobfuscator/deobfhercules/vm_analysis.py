"""Bounded, static Hercules VM control-flow and instruction inventory.

This module never executes input. Edges follow the VM's fetch-then-increment
convention; comparison/test and TFORLOOP consume the following JMP. Closure
capture records and SETLIST's extended word are marked as data, not code.
"""
from __future__ import annotations

from collections import Counter, deque
from dataclasses import dataclass, field
from typing import Dict, List, Set, Tuple

from .deserializer import Chunk


@dataclass
class ProtoAnalysis:
    path: str
    chunk: Chunk
    edges: Dict[int, Tuple[int, ...]] = field(default_factory=dict)
    data: Set[int] = field(default_factory=set)
    reachable: Set[int] = field(default_factory=set)
    issues: List[str] = field(default_factory=list)
    opcode_counts: Counter = field(default_factory=Counter)
    branch_count: int = 0
    back_edges: int = 0


def analyse_proto(chunk: Chunk, path: str) -> ProtoAnalysis:
    a = ProtoAnalysis(path, chunk)
    ins = chunk.Instructions
    n = len(ins)
    a.opcode_counts.update(x.opname for x in ins)
    # Discover non-executable records first so control flow cannot enter one.
    for pc, op in enumerate(ins):
        if pc in a.data:
            continue
        if op.opname == 'CLOSURE':
            target = op.F
            if target is None or not 0 <= target < len(chunk.Protos):
                a.issues.append(f'pc {pc}: invalid closure prototype {target}')
                continue
            count = chunk.Protos[target].Upvals
            if pc + count >= n:
                a.issues.append(f'pc {pc}: truncated closure captures')
                continue
            for off in range(1, count + 1):
                pos = pc + off
                if pos in a.data:
                    a.issues.append(f'pc {pos}: overlapping data records')
                a.data.add(pos)
                if ins[pos].opname not in ('MOVE', 'GETUPVAL'):
                    a.issues.append(f'pc {pos}: invalid closure capture {ins[pos].opname}')
        elif op.opname == 'SETLIST' and op.C == 0:
            if pc + 1 >= n:
                a.issues.append(f'pc {pc}: missing SETLIST extension word')
            else:
                if pc + 1 in a.data:
                    a.issues.append(f'pc {pc + 1}: overlapping data records')
                a.data.add(pc + 1)
    for pc, op in enumerate(ins):
        if pc in a.data:
            continue
        name = op.opname
        nxt = pc + 1
        edges: Tuple[int, ...]
        if name in ('RETURN', 'TAILCALL'):
            edges = ()
        elif name in ('JMP', 'FORPREP'):
            edges = (nxt + op.f,) if op.f is not None else ()
            if op.f is None: a.issues.append(f'pc {pc}: missing jump displacement')
        elif name == 'FORLOOP':
            edges = (nxt + op.f, nxt) if op.f is not None else ()
            a.branch_count += 1
            if op.f is None: a.issues.append(f'pc {pc}: missing loop displacement')
        elif name in ('EQ', 'LT', 'LE', 'TEST', 'TESTSET', 'TFORLOOP'):
            a.branch_count += 1
            if nxt >= n or ins[nxt].opname != 'JMP' or ins[nxt].f is None:
                a.issues.append(f'pc {pc}: {name} is not followed by a valid JMP')
                edges = ()
            else:
                edges = (pc + 2 + ins[nxt].f, pc + 2)
        elif name == 'LOADBOOL' and op.C:
            edges = (pc + 2,)
        elif name == 'CLOSURE' and op.F is not None and 0 <= op.F < len(chunk.Protos):
            edges = (nxt + chunk.Protos[op.F].Upvals,)
        elif name == 'SETLIST' and op.C == 0:
            edges = (pc + 2,)
        else:
            edges = (nxt,)
        a.edges[pc] = edges
        for target in edges:
            if target < 0 or target >= n:
                a.issues.append(f'pc {pc}: target {target} outside prototype')
            elif target in a.data:
                a.issues.append(f'pc {pc}: target {target} enters a data record')
            elif target <= pc:
                a.back_edges += 1
    if n:
        todo = [0]
        while todo:
            pc = todo.pop()
            if pc in a.reachable or pc not in a.edges:
                continue
            a.reachable.add(pc)
            todo.extend(a.edges[pc])
    else:
        a.issues.append('empty prototype')
    return a


def analyse_tree(root: Chunk) -> List[ProtoAnalysis]:
    result: List[ProtoAnalysis] = []
    todo = [(root, 'main')]
    while todo:
        chunk, path = todo.pop()
        result.append(analyse_proto(chunk, path))
        todo.extend((sub, f'{path}.P{i}') for i, sub in reversed(list(enumerate(chunk.Protos))))
    return result
