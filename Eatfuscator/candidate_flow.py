# SPDX-License-Identifier: AGPL-3.0-only
# Control-flow rules studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Candidate normal-continuation graph; not VM execution or proven reachability."""
from collections import deque
from inner_image import InvalidImage
from seed_profile import NAMES

CONDITIONAL_SKIP = frozenset(('TEST', 'TESTSET', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE'))
CONDITIONAL_BRANCH = frozenset(('FORPREP', 'FORLOOP', 'TFORLOOP'))
UNCONDITIONAL_BRANCH = frozenset(('JMP', 'TFORPREP'))
TERMINAL = frozenset(('RETURN', 'TAILCALL'))
MAX_NODES = 40000


def analyze(instructions):
    if len(instructions) > MAX_NODES:
        raise InvalidImage('candidate control flow exceeds node limit')
    nodes = []
    for pc, ins in enumerate(instructions, 1):
        if ins.get('position') != pc:
            raise InvalidImage('non-sequential candidate instruction positions')
        name = ins.get('candidate_name')
        edges = []
        def edge(target, kind):
            edges.append({'target': target, 'kind': kind, 'in_range': 1 <= target <= len(instructions)})
        if name is None or name not in NAMES:
            status = 'unknown-opcode'
        elif name in TERMINAL:
            status = 'terminal'
        else:
            status = 'normal-continuation'
            if name in UNCONDITIONAL_BRANCH:
                edge(pc + 1 + ins['combined_signed_d'], 'branch')
            elif name in CONDITIONAL_BRANCH:
                edge(pc + 1, 'fallthrough')
                edge(pc + 1 + ins['combined_signed_d'], 'branch')
            elif name in CONDITIONAL_SKIP:
                edge(pc + 1, 'fallthrough')
                edge(pc + 2, 'skip')
            elif name == 'LOADBOOL' and ins['c'] != 0:
                edge(pc + 2, 'skip')
            else:
                edge(pc + 1, 'fallthrough')
        nodes.append({'position': pc, 'status': status, 'successors': edges})
    # This is graph traversal only, not symbolic evaluation. Unknown instructions
    # are frontiers; no claim is made that nonvisited nodes are truly unreachable.
    visited = set()
    pending = deque([1] if nodes else [])
    while pending:
        pc = pending.popleft()
        if pc in visited:
            continue
        visited.add(pc)
        for edge in nodes[pc-1]['successors']:
            if edge['in_range'] and edge['target'] not in visited:
                pending.append(edge['target'])
    return {'classification': 'unverified-candidate-normal-flow',
            'entry': 1 if nodes else None, 'nodes': nodes,
            'visited_from_entry': sorted(visited),
            'unknown_frontier': [pc for pc in sorted(visited) if nodes[pc-1]['status'] == 'unknown-opcode'],
            'out_of_range_from_visited': sum(not edge['in_range'] for pc in visited for edge in nodes[pc-1]['successors']),
            'warning': 'Normal-continuation graph assumes candidate opcodes, seed and field layout. It does not model exceptions, host checks, calls, actual branch conditions or execution; unvisited nodes are not proven unreachable.'}
