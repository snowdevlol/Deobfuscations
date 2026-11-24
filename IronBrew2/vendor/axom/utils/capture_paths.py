# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded disjunctive capture analysis; diagnostic only, not a verifier.

A state keeps the reaching definition and open-cell lifetime correlated.
Conditions are deliberately not solved: both CFG edges are explored and
possible writes fork states. Dynamic closure instances and detached-cell
contents are not identified, and environment/debug effects are out of scope.
"""
from collections import deque
from .capture_flow import _graph, _access, _integer, IncompleteFlow, MAY_INVOKE

MAX_STATES = 120000
MAX_STATES_PER_PC = 128
MAX_TRANSFERS = 250000
MAX_REPORT_STATES = 10000
MAX_ACTIVE_CAPTURE_SITES = 64


def analyze_capture_paths(chunk, reg, *, max_states=MAX_STATES,
                          max_states_per_pc=MAX_STATES_PER_PC,
                          max_transfers=MAX_TRANSFERS):
    """Track correlated abstract paths for a single register.

    `complete` means this bounded *abstract* exploration finished, not that
    branch feasibility, arbitrary external code or semantic equivalence is
    proven. A `proven` property is only a universal claim within that model.
    Fail closed on unknown instructions and budgets; never return partial proof.
    """
    if not isinstance(reg, int) or not 0 <= reg < 256:
        raise ValueError('register must be in 0..255')
    insts = chunk.get('Instructions', [])
    try:
        edges = _graph(insts)
        protos = chunk.get('Prototypes', [])
        for ins in insts:
            if not ins.get('_skip') and ins.get('OpName') == 'Closure':
                if not 0 <= _integer(ins, 'B') < len(protos):
                    raise IncompleteFlow('invalid prototype')
        if not insts:
            return {'status': 'complete', 'captures': [], 'semantic_equivalence': 'unverified'}
        if max_states < 1 or max_states_per_pc < 1 or max_transfers < 1:
            raise IncompleteFlow('path state or transfer limit')
        # (definition PC, open capture sites, last CLOSE PC, post-capture
        # write, backedge crossed while open). PC -1 is the initial value and
        # close -1 means no close in this abstract path. A capture site is not
        # a dynamic closure instance; iterations can instantiate it repeatedly.
        initial = (-1, (), -1, False, False)
        states = [set() for _ in insts]
        states[0].add(initial)
        queue = deque([(0, initial)])
        count, transfers = 1, 0
        while queue:
            pc, state = queue.popleft()
            transfers += 1
            if transfers > max_transfers:
                raise IncompleteFlow('path transfer limit')
            ins = insts[pc]
            definition, sites, last_close, written, looped = state
            op = ins.get('OpName')
            custom = ins.get('CustomOp')
            _, write = _access(ins, reg)
            # May-write operations and unknown callback effects have both a
            # write and no-write successor, even when Top is known syntactically.
            possible_callback = not custom and op in MAY_INVOKE and bool(sites)
            if write == 'must':
                write_choices = (True,)
            elif write == 'may' or possible_callback:
                write_choices = (False, True)
            else:
                write_choices = (False,)
            for did_write in write_choices:
                next_def = pc if did_write else definition
                next_sites = sites
                next_close = last_close
                next_written = written or (did_write and bool(sites))
                next_looped = looped
                if not custom and op == 'Close' and _integer(ins, 'A') <= reg:
                    next_sites, next_close, next_written, next_looped = (), pc, False, False
                if (not custom and op == 'Closure'
                    and ('reg', reg) in ins.get('_upval_bindings', [])):
                    # Binding precedes writing the created closure into A.
                    # If A is the captured slot, that write is post-capture.
                    if did_write and _integer(ins, 'A') == reg:
                        next_written = True
                    next_sites = tuple(sorted(set(next_sites) | {pc}))
                    if len(next_sites) > MAX_ACTIVE_CAPTURE_SITES:
                        raise IncompleteFlow('active capture-site limit')
                for dest in edges[pc]:
                    crosses = next_looped or (bool(next_sites) and dest <= pc)
                    new_state = (next_def, next_sites, next_close, next_written, crosses)
                    if new_state in states[dest]:
                        continue
                    if len(states[dest]) >= max_states_per_pc or count >= max_states:
                        raise IncompleteFlow('path state limit')
                    states[dest].add(new_state)
                    count += 1
                    queue.append((dest, new_state))

        captures, reported = [], 0
        for pc, ins in enumerate(insts):
            if (not states[pc] or ins.get('_skip') or ins.get('CustomOp')
                or ins.get('OpName') != 'Closure'
                or ('reg', reg) not in ins.get('_upval_bindings', [])):
                continue
            alternatives = sorted(states[pc])
            reported += len(alternatives)
            if reported > MAX_REPORT_STATES:
                raise IncompleteFlow('path report limit')
            open_values = {bool(sites) for _, sites, _, _, _ in alternatives}
            defs = {definition for definition, _, _, _, _ in alternatives}
            writes = {written for _, sites, _, written, _ in alternatives if sites}
            def verdict(values):
                return {'status': 'proven', 'value': next(iter(values))} if len(values) == 1 else {'status': 'ambiguous'}
            captures.append({
                'pc': pc,
                'binding_model': 'register-reference',
                'cell_already_open': verdict(open_values),
                'reaching_definition_site_at_entry': verdict(defs),
                'write_since_prior_capture_when_open': verdict(writes) if writes else {'status': 'not-applicable'},
                'alternatives': [
                    {'definition': definition, 'open_capture_sites': list(sites),
                     'last_close': last_close, 'write_since_first_capture': written,
                     'backedge_since_capture': looped}
                    for definition, sites, last_close, written, looped in alternatives
                ],
            })
        return {'status': 'complete', 'scope': 'bounded-abstract-paths',
                'assumptions': 'decoded CFG and VM register cells; no branch feasibility, debug or external stack access',
                'captures': captures, 'states': count, 'transfers': transfers,
                'semantic_equivalence': 'unverified'}
    except (IncompleteFlow, KeyError, IndexError, TypeError, RecursionError) as exc:
        return {'status': 'incomplete', 'reason': str(exc), 'semantic_equivalence': 'unverified'}
