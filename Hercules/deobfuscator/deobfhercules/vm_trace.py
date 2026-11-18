"""Static per-prototype link inventory; observed bindings are not execution proof."""
from __future__ import annotations

from .vm_analysis import analyse_tree
from .vm_reconstruction import reconstruct


def trace_vm(root):
    """Record every decoded prototype, constant reference and closure capture.

    Includes unreachable records and pseudoinstructions; relationships describe
    wire references, not proof that a closure is executed or source recovered.
    """
    analyses = analyse_tree(root)
    out = []
    total_work = [0]
    candidate_bytes = 0
    for a in analyses:
        c = a.chunk
        references, closures, upvalue_accesses = [], [], []
        for pc, inst in enumerate(c.Instructions):
            refs = []
            if inst.g and inst.F is not None:
                refs.append(('F', inst.F))
            elif not inst.g:
                if inst.s and inst.B is not None: refs.append(('B', inst.B - 256))
                if inst.a and inst.C is not None: refs.append(('C', inst.C - 256))
            for operand, index in refs:
                valid = 0 <= index < len(c.Constants)
                references.append({'pc': pc, 'opcode': inst.opname, 'operand': operand,
                                   'index': index, 'resolved': valid,
                                   'wire_type': type(c.Constants[index]).__name__ if valid else None,
                                   'reachable': pc in a.reachable, 'data': pc in a.data})
            if inst.opname in ('GETUPVAL', 'SETUPVAL') and pc not in a.data:
                upvalue_accesses.append({'pc': pc, 'opcode': inst.opname, 'index': inst.B,
                                         'valid': isinstance(inst.B, int) and 0 <= inst.B < c.Upvals,
                                         'reachable': pc in a.reachable})
            if inst.opname != 'CLOSURE' or pc in a.data:
                continue
            valid_child = isinstance(inst.F, int) and 0 <= inst.F < len(c.Protos)
            capture = []
            if valid_child:
                for slot in range(c.Protos[inst.F].Upvals):
                    pos = pc + 1 + slot
                    if pos >= len(c.Instructions):
                        capture.append({'slot': slot, 'kind': 'missing', 'valid': False})
                        continue
                    pseudo = c.Instructions[pos]
                    kind = {'MOVE': 'register', 'GETUPVAL': 'parent_upvalue'}.get(pseudo.opname, 'invalid')
                    limit = c.MaxStack if kind == 'register' else c.Upvals
                    valid = kind != 'invalid' and isinstance(pseudo.B, int) and 0 <= pseudo.B < limit
                    capture.append({'slot': slot, 'pc': pos, 'kind': kind, 'index': pseudo.B, 'valid': valid})
            closures.append({'pc': pc, 'reachable': pc in a.reachable,
                             'child': f'{a.path}.P{inst.F}' if valid_child else None,
                             'child_index': inst.F, 'valid_child': valid_child, 'captures': capture})
        from .vm_reconstruction import Reconstruction
        if candidate_bytes >= 2 * 1024 * 1024 or total_work[0] >= 200000:
            attempt = Reconstruction(reason='candidate output budget exceeded')
        else:
            attempt = reconstruct(a, total_work)
            if not attempt.source and any(c.Instructions[pc].opname in ('CLOSURE', 'CLOSE') for pc in a.reachable):
                attempt = reconstruct(a, total_work, connect_closures=True)
            candidate_bytes += len(attempt.source.encode('utf-8'))
        out.append({'prototype': a.path, 'parameters': c.Parameters, 'upvalues': c.Upvals,
                    'max_stack': c.MaxStack, 'instructions': len(c.Instructions),
                    'reachable': len(a.reachable), 'data_records': len(a.data),
                    'declared_constants': c.declared_constant_count, 'decoded_constants': len(c.Constants),
                    'children': [f'{a.path}.P{i}' for i in range(len(c.Protos))],
                    'constant_references': references, 'closure_records': closures, 'upvalue_accesses': upvalue_accesses,
                    'cfg_issues': a.issues, 'candidate_generated': bool(attempt.source),
                    'candidate_records': len(attempt.translated), 'candidate_rejection': attempt.reason or None})
    return {'prototypes': out, 'wire_warnings': list(getattr(root, 'wire_warnings', ())),
            'note': 'Static wire/CFG links and isolated candidates only; not semantic validation or executable source.'}
