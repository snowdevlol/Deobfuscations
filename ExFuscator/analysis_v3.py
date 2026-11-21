"""Conservative, bounded decoded-instruction CFG and uncertainty reports.

The graph is relative to *entry of each prototype*, assuming the decoded VM
model and normal completion of preceding operations. Wrapper bindings, calls,
exceptions, and opcode handlers are not proven. Nothing in this module executes
Lua or removes code; an unknown transfer invalidates negative reachability.
"""
from collections import Counter, defaultdict, deque

from exfuscator import Unsupported
from vm_instructions import OP_NAMES, _JUMPS

MAX_INSTRUCTIONS = 65536
HALT = {52, 53, 54, 66, 69, 70, 71, 72, 73, 74, 96, 97}
UNCONDITIONAL = {33, 60, 109}
CONDITIONAL = _JUMPS - UNCONDITIONAL


def _name(ins):
    return OP_NAMES[ins.canonical] if 0 <= ins.canonical < len(OP_NAMES) else 'OPCODE_%s' % ins.canonical


def _transfer(ins, proto, opaque, state_targets):
    """Return explicit edges and a flag for unknown additional transfers."""
    n, op, pc = len(proto.instructions), ins.canonical, ins.pc
    if opaque or op == 63 or (op not in _JUMPS and ins.jump_target is not None):
        return [], True
    if op == 111:
        targets = state_targets.get(ins.s, ())
        if len(targets) != 1 or not 1 <= targets[0] <= n + 1:
            return [], True
        return [(targets[0], 'state_jump')], False
    if op in _JUMPS:
        target = ins.jump_target
        if not isinstance(target, int) or isinstance(target, bool) or not 1 <= target <= n + 1:
            return [], True
        if op in UNCONDITIONAL:
            return [(target, 'jump')], False
        return [(target, 'branch'), (pc + 1, 'fallthrough')], False
    if op in HALT:
        return [], False
    return [(pc + 1, 'fallthrough')], False


def _register_effects(ins):
    """Small exact syntactic subset; None means all register effects unknown."""
    op, a, b = ins.canonical, ins.a, ins.b
    if op == 0: return {b}, {a}
    if op in (1, 2, 3, 4, 5, 6): return set(), {a}
    if op == 7: return {a}, set()
    if op == 33 or op in (96, 111): return set(), set()
    if op in (40, 41, 42, 43) or 85 <= op <= 92: return {a}, set()
    if 34 <= op <= 39 or 44 <= op <= 49: return {a, b}, set()
    if op == 97: return {a}, set()
    if op == 53 and 0 < b <= 256 and a + b <= 513: return set(range(a, a + b - 1)), set()
    if op in (93, 94, 95) and 0 < b <= 256 and a + b <= 513:
        reads = set(range(a, a + 1 + op - 92))
        return reads, set(range(a, a + b - 1))
    return None


def _render(program, proto, ins, state_targets):
    # Use the lifter's operand validation, without using its structured output.
    from decompile import _statement
    if ins.canonical == 111:
        targets = state_targets.get(ins.s, ())
        if len(targets) == 1 and 1 <= targets[0] <= len(proto.instructions) + 1:
            return 'goto pc_%d' % targets[0], False
        return 'UNRESOLVED_EDGE(%d)' % ins.pc, True
    def closure(child_index):
        if not 1 <= child_index <= len(proto.children): return None
        child = proto.children[child_index - 1] - 1
        if not 0 <= child < len(program.prototypes): return None
        return 'prototype_%d' % child, bool(program.prototypes[child].upvalues)
    def reg(i):
        if not 0 <= i <= 512:
            raise Unsupported('UNRESOLVED: invalid register index')
        return 'r%d' % i
    return _statement(ins, proto, program.pool, reg, closure)


def literal_copy_candidates(proto, rendered):
    """Find adjacent literal/copy pairs in a completely straight-line frame.

    No captures, calls, side effects, jumps, state table, or opaque operation
    are allowed. Return PC pairs; the caller renders the explicit IR rewrite.
    """
    code = proto.instructions
    if len(code) > 512 or proto.upvalues or proto.children or proto.flat:
        return []
    if any(ins.canonical not in (0, 1, 2, 3, 4, 5, 53, 96, 97)
           or rendered[ins.pc][1] or _register_effects(ins) is None for ins in code):
        return []
    result, occupied = [], set()
    for i in range(len(code) - 1):
        first, copy = code[i:i + 2]
        if (i in occupied or first.canonical not in (1, 2, 3, 4, 5)
                or copy.canonical != 0 or first.a != copy.b or copy.a == first.a):
            continue
        dead = True
        for ins in code[i + 2:]:
            reads, writes = _register_effects(ins)
            if first.a in reads:
                dead = False
                break
            if first.a in writes or ins.canonical in (53, 96, 97):
                break
        if dead:
            result.append({'literal_pc': first.pc, 'copy_pc': copy.pc,
                           'temporary': first.a, 'destination': copy.a,
                           'evidence': 'adjacent literal and copy; no later read before overwrite or return in a straight-line noncaptured frame'})
            occupied.update((i, i + 1))
    return result


def _dataflow(code, blocks, reachable, rendered, proto):
    """Bounded reaching definitions and liveness on a small closed CFG subset.

    Calls, environment operations, upvalues and unsupported instructions are
    barriers. This is a report only; no code is removed on its authority.
    """
    active = [b for b in blocks if b['start'] in reachable]
    if proto.children or proto.upvalues:
        return {'available': False, 'reason': 'capture or nested-prototype bindings not modeled'}
    if len(code) > 512 or len(active) > 128 or any(b['unknown_successors'] for b in active):
        return {'available': False, 'reason': 'CFG is open or exceeds dataflow limits'}
    effects, regs = {}, set()
    for block in active:
        for pc in range(block['start'], block['end'] + 1):
            ins = code[pc - 1]
            if (rendered[pc][1] or ins.canonical in (6, 7, 93, 94, 95)
                    or 34 <= ins.canonical <= 39 or 42 <= ins.canonical <= 49
                    or 85 <= ins.canonical <= 92):
                return {'available': False, 'reason': 'reachable operation has unresolved, call, or metamethod-sensitive effects'}
            effect = _register_effects(ins)
            if effect is None:
                return {'available': False, 'reason': 'reachable register effects not modeled'}
            effects[pc] = effect
            regs.update(effect[0] | effect[1])
    if len(regs) > 64:
        return {'available': False, 'reason': 'dataflow register limit'}
    entries = {r: {0} for r in regs}  # 0 = unknown value at prototype entry
    pred = defaultdict(list)
    for block in active:
        for edge in block['edges']:
            if edge['to'] in reachable:
                pred[edge['to']].append(block['start'])
    ins_, outs = {b['start']: {} for b in active}, {b['start']: {} for b in active}
    live_in, live_out = {b['start']: set() for b in active}, {b['start']: set() for b in active}
    budget = 20000
    changed = True
    while changed:
        changed = False
        for block in active:
            budget -= 1
            if budget < 0: return {'available': False, 'reason': 'reaching-definitions budget'}
            start = block['start']
            merged = defaultdict(set)
            if start == 1:
                for r, defs in entries.items(): merged[r].update(defs)
            for previous in pred[start]:
                for r, defs in outs[previous].items(): merged[r].update(defs)
            new_in = dict(merged)
            new_out = {r: set(defs) for r, defs in new_in.items()}
            for pc in range(start, block['end'] + 1):
                for r in effects[pc][1]: new_out[r] = {pc}
            if new_in != ins_[start] or new_out != outs[start]:
                ins_[start], outs[start], changed = new_in, new_out, True
    changed = True
    while changed:
        changed = False
        for block in reversed(active):
            budget -= 1
            if budget < 0: return {'available': False, 'reason': 'liveness budget'}
            start = block['start']
            out = set().union(*(live_in[e['to']] for e in block['edges'] if e['to'] in reachable))
            live = set(out)
            for pc in range(block['end'], start - 1, -1):
                read, write = effects[pc]
                live.difference_update(write)
                live.update(read)
            if live != live_in[start] or out != live_out[start]:
                live_in[start], live_out[start], changed = live, out, True
    uses, dead_literals = [], []
    for block in active:
        start = block['start']
        reaching = {r: set(defs) for r, defs in ins_[start].items()}
        for pc in range(start, block['end'] + 1):
            read, write = effects[pc]
            for r in sorted(read):
                uses.append({'instruction': pc, 'register': 'r%d' % r,
                             'reaching_definitions': ['entry' if x == 0 else x for x in sorted(reaching.get(r, ())) ]})
            for r in write: reaching[r] = {pc}
        live = set(live_out[start])
        for pc in range(block['end'], start - 1, -1):
            read, write = effects[pc]
            if code[pc - 1].canonical in (1, 2, 3, 4, 5) and write.isdisjoint(live):
                dead_literals.append({'instruction': pc, 'register': 'r%d' % code[pc - 1].a,
                                      'status': 'candidate only; not removed'})
            live.difference_update(write)
            live.update(read)
    return {'available': True, 'scope': 'reachable decoded model; initial values unknown; no VM equivalence proof',
            'blocks': [{'start': b['start'], 'live_in': ['r%d' % r for r in sorted(live_in[b['start']])],
                        'live_out': ['r%d' % r for r in sorted(live_out[b['start']])]} for b in active],
            'uses': uses, 'dead_literal_candidates': sorted(dead_literals, key=lambda x: x['instruction'])}


def analyze(program):
    """Return JSON-serializable reports, conditional on the decoded VM model."""
    if sum(len(p.instructions) for p in program.prototypes) > MAX_INSTRUCTIONS:
        raise Unsupported('V3 instruction count limit')
    reports, operations, environments = [], [], []
    render_budget = 8 * 1024 * 1024
    handler_candidates = {opid: (kind, dst, src) for opid, kind, dst, src in getattr(program, 'decoy_writes', ())}
    guard_evidence = getattr(program, 'guarded_handler_evidence', None) or {'observations': [], 'count': 0, 'truncated': False}
    guard_candidates = {(item['prototype'], item['instruction']): item for item in guard_evidence['observations']}
    for proto_index, proto in enumerate(program.prototypes):
        code, n = proto.instructions, len(proto.instructions)
        if any(ins.pc != i + 1 for i, ins in enumerate(code)):
            raise Unsupported('invalid instruction positions')
        transfers, rendered, opaque_ops, leaders = {}, {}, set(), {1} if n else set()
        state_targets = defaultdict(list)
        for state, target in proto.flat:
            state_targets[state].append(target)
        for ins in code:
            text, unresolved = _render(program, proto, ins, state_targets)
            render_budget -= len(text)
            if render_budget < 0:
                raise Unsupported('V3 rendered instruction budget')
            rendered[ins.pc] = (text, unresolved)
            opaque = text.startswith(('UNRESOLVED_INSTRUCTION(', 'UNRESOLVED_EDGE('))
            edges, unknown = _transfer(ins, proto, opaque, state_targets)
            transfers[ins.pc] = (edges, unknown)
            if opaque: opaque_ops.add(ins.pc)
            for dst, kind in edges:
                if kind != 'fallthrough' and 1 <= dst <= n: leaders.add(dst)
            if (unknown or ins.canonical in _JUMPS or ins.canonical in HALT or ins.canonical in (63, 111)) and ins.pc < n:
                leaders.add(ins.pc + 1)
        # Flat-table references are address metadata, not independent entries.
        leaders.update(target for _, target in proto.flat if isinstance(target, int) and 1 <= target <= n)
        starts = sorted(leaders)
        blocks, owner = [], {}
        for i, start in enumerate(starts):
            end = starts[i + 1] - 1 if i + 1 < len(starts) else n
            for pc in range(start, end + 1): owner[pc] = start
            blocks.append({'start': start, 'end': end})
        by_start = {block['start']: block for block in blocks}
        incoming, flat_refs = defaultdict(list), defaultdict(list)
        for state, target in proto.flat:
            flat_refs[target].append(state)
        for block in blocks:
            edges, unknown = transfers[block['end']]
            outgoing = []
            for dst, kind in edges:
                to = owner[dst] if dst <= n else 'EXIT'
                edge = {'to': to, 'kind': kind, 'instruction': block['end']}
                outgoing.append(edge)
                if to != 'EXIT': incoming[to].append({'from': block['start'], 'kind': kind, 'instruction': block['end']})
            block['edges'] = outgoing
            block['unknown_successors'] = unknown
            block['exception_exit'] = 'possible; not modeled per instruction'
        # 0 = path without conditional edge, 1 = at least one conditional edge.
        seen, queue = set(), deque([(1, 0)] if n else [])
        unknown_reachable = False
        while queue:
            start, conditional = queue.popleft()
            if (start, conditional) in seen: continue
            seen.add((start, conditional))
            block = by_start[start]
            unknown_reachable |= block['unknown_successors']
            for edge in block['edges']:
                if edge['to'] != 'EXIT':
                    is_branch = code[block['end'] - 1].canonical in CONDITIONAL
                    queue.append((edge['to'], int(bool(conditional or is_branch))))
        reachable_starts = {s for s, _ in seen}
        for block in blocks:
            start = block['start']
            if (start, 0) in seen: state = 'REACHABLE'
            elif (start, 1) in seen: state = 'CONDITIONALLY_REACHABLE'
            elif unknown_reachable: state = 'UNKNOWN'
            else: state = 'UNREACHABLE'
            block['reachability'] = state
            block['incoming'] = incoming[start]
            block['flat_table_states'] = flat_refs[start]
            block['evidence'] = ('relative to prototype entry; decoded edges only; '
                + ('reachable path without a branch' if state == 'REACHABLE' else
                   'at least one decoded conditional edge; feasibility not proven' if state == 'CONDITIONALLY_REACHABLE' else
                   'reachable opaque transfer can have unknown successors' if state == 'UNKNOWN' else
                   'no path from entry in the closed decoded-edge model'))
        registers = defaultdict(lambda: {'reads': [], 'writes': []})
        unknown_effects = []
        for ins in code:
            block = by_start[owner[ins.pc]]
            text, unresolved = rendered[ins.pc]
            effects = None if ins.pc in opaque_ops else _register_effects(ins)
            if (effects is None or unresolved or ins.canonical in (6, 7, 93, 94, 95)
                    or 34 <= ins.canonical <= 39 or 42 <= ins.canonical <= 49
                    or 85 <= ins.canonical <= 92):
                unknown_effects.append(ins.pc)
            if effects is not None:
                for r in effects[0]: registers[r]['reads'].append(ins.pc)
                for r in effects[1]: registers[r]['writes'].append(ins.pc)
            if ins.canonical in (6, 7, 64):
                environments.append({'prototype': proto_index, 'instruction': ins.pc,
                    'operation': _name(ins), 'kind': {6:'global_read', 7:'global_write', 64:'global_resolver_then_index'}[ins.canonical],
                    'constant_index': ins.k, 'register': ins.a, 'binding': 'UNRESOLVED',
                    'confidence': 'LOW', 'reason': 'decoded operation does not prove host environment identity or shadowing'})
            if unresolved:
                handler = handler_candidates.get(ins.opid)
                indicators = []
                if ins.canonical >= len(OP_NAMES): indicators.append('outside known canonical opcode range')
                if handler: indicators.append('candidate handler contains a syntactic register write; binding and other effects unknown')
                if block['reachability'] == 'UNREACHABLE': indicators.append('no path in the closed decoded CFG')
                # No handler identity or decoy semantics has been established.
                classification = ('UNREACHABLE' if block['reachability'] == 'UNREACHABLE' else
                                  'REACHABLE' if block['reachability'] in ('REACHABLE', 'CONDITIONALLY_REACHABLE') else 'UNKNOWN')
                operations.append({'prototype': proto_index, 'instruction': ins.pc, 'opcode': _name(ins),
                    'canonical': ins.canonical, 'opid': ins.opid,
                    'operands': {'a': ins.a, 'b': ins.b, 'c': ins.c, 's': ins.s, 'k': ins.k,
                                 'jump_target': ins.jump_target},
                    'register_dependencies': {'reads': sorted(effects[0]), 'writes': sorted(effects[1])} if effects is not None else 'UNKNOWN: may read/write any register',
                    'block': block['start'], 'reachability': block['reachability'], 'classification': classification,
                    'incoming_edges': block['incoming'][:32], 'incoming_edges_total': len(block['incoming']),
                    'incoming_edges_truncated': len(block['incoming']) > 32,
                    'outgoing_edges': block['edges'], 'unknown_successors': block['unknown_successors'],
                    'indicators': indicators, 'confidence': 'LOW',
                    'guarded_handler_observation': guard_candidates.get((proto_index, ins.pc)),
                    'reason': ('unsupported instruction or operands; handler, effects and control flow unverified' if ins.pc in opaque_ops
                               else 'environment, arity, error policy, capture or other lift binding is unresolved'),
                    'candidate_handler_write': ({'kind': handler[0], 'destination_operand': handler[1],
                                                 'destination_register': getattr(ins, handler[1]),
                                                 'source_operand': handler[2] or None,
                                                 'source_register': getattr(ins, handler[2]) if handler[2] else None,
                                                 'caveat': 'syntactic candidate only; other reads and writes remain unknown'}
                                                if handler else None)})
        reg_report = [{'register': 'r%d' % r, 'original_name': None, 'proposed_name': None,
                       'reads': data['reads'], 'writes': data['writes'], 'confidence': 'LOW',
                       'reason': 'decoded operand roles only; original binding unknown' +
                                 ('; unknown instruction effects may read or write this register' if unknown_effects else '')}
                      for r, data in sorted(registers.items())]
        reports.append({'prototype': proto_index, 'entry': 1 if n else None, 'entry_assumption': 'if this prototype is invoked',
                        'children': list(proto.children), 'upvalues': list(proto.upvalues), 'blocks': blocks,
                        'unknown_transfer_reachable': unknown_reachable, 'registers': reg_report,
                        'ambiguous_state_entries': [{'state': state, 'targets': targets,
                                                     'reason': 'multiple entries; unique transition not proven'}
                                                    for state, targets in state_targets.items() if len(targets) > 1],
                        'unknown_register_effect_instructions': unknown_effects,
                        'dataflow': _dataflow(code, blocks, reachable_starts, rendered, proto),
                        'literal_copy_candidates': literal_copy_candidates(proto, rendered),
                        'label_references': [{'pc': start, 'decoded_incoming': len(incoming[start]),
                                              'flat_table_references': len(flat_refs[start])} for start in starts]})
    return {'schema': 'exfuscator-v3-1',
            'limitations': ['relative CFG only; prototype invocation and wrapper bindings unverified',
                            'conditional edges are not feasibility proofs; errors and side effects may stop execution',
                            'unresolved handlers may alter control flow and read/write any register',
                            'no decoy identity is confirmed; unreachable does not mean decoy',
                            'register observations and bounded dataflow are conditional on the model; no original names or general liveness'],
            'prototypes': reports, 'unresolved_instructions': operations, 'environment_operations': environments,
            'guarded_handler_observations_count': guard_evidence['count'],
            'guarded_handler_observations_truncated': guard_evidence['truncated'],
            'guarded_handler_dispatch_chain': guard_evidence.get('dispatch_chain'),
            'guarded_nop_checks': guard_evidence.get('nop_checks', []),
            'guarded_nop_checks_count': guard_evidence.get('nop_checks_count', 0),
            'guarded_nop_checks_truncated': guard_evidence.get('nop_checks_truncated', False),
            'classification_counts': dict(Counter(op['classification'] for op in operations))}
