# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded, conservative capture diagnostics for preprocessed IB2 chunks.

This analysis does not authorize reconstruction. It over-approximates paths,
including loop backedges, and models unknown closure calls as possible writes.
It does not establish lexical scopes, closure escape, Top or VM equivalence.
Incomplete graphs or exhausted budgets must never be interpreted as proof.
"""
from collections import deque

MAX_INSTRUCTIONS = 50000
MAX_TRANSFERS = 300000
MAX_RELATIONS = 4096
MAX_DEFINITIONS = 8192
MAX_REPORTED_DEFINITIONS = 100000

# Metamethods, iterators, globals and allocation can invoke user code. This is
# deliberately broader than explicit CALL, especially when a cell has escaped.
MAY_INVOKE = frozenset({'Call', 'TailCall', 'TForLoop', 'Closure', 'GetGlobal', 'SetGlobal',
                        'GetTable', 'SetTable', 'Self', 'NewTable', 'Add', 'Sub',
                        'Mul', 'Div', 'Mod', 'Pow', 'Unm', 'Len', 'Concat', 'Eq',
                        'Lt', 'Le', 'ForPrep', 'ForLoop', 'SetList'})


class IncompleteFlow(Exception):
    pass


def _integer(ins, key):
    value = ins.get(key, 0)
    if value is None:
        return 0
    if not isinstance(value, int):
        raise IncompleteFlow('non-integer operand')
    return value


def _graph(insts):
    """Build edges for preprocessed instructions; reject uncertain skips.

    Conditional/jump and closure-binding skips created by preprocesschunk are
    accounted for. Other skips, including collapsed string-decryption blocks,
    remain unsupported. Call preprocesschunk with fold_strings=False to
    analyze their original instructions rather than invent a folded summary.
    """
    n = len(insts)
    if n > MAX_INSTRUCTIONS:
        raise IncompleteFlow('instruction limit')
    owners = set()
    for pc, ins in enumerate(insts):
        if ins.get('_skip'):
            continue
        if ins.get('CustomOp'):
            # AXOM's opcode template maps `Top = Inst[OP_A]` to
            # lowercase settop. It neither accesses the stack nor transfers
            # control. We do not infer Top at joins: open consumers below still
            # conservatively read the entire possible register range.
            if (ins.get('CustomOp') != 'settop'
                or not isinstance(ins.get('OrigA'), int)
                or not 0 <= ins['OrigA'] <= 255
                or any(_integer(ins, key) != 0 for key in ('A', 'B', 'C'))):
                raise IncompleteFlow('custom instruction')
        if ins.get('OpName') == 'Closure':
            bindings = ins.get('_upval_bindings')
            if not isinstance(bindings, list):
                raise IncompleteFlow('closure bindings not preprocessed')
            if 'UpvalueCount' in ins and ins['UpvalueCount'] != len(bindings):
                raise IncompleteFlow('incomplete closure bindings')
            if any(not isinstance(binding, tuple) or len(binding) != 2
                   or binding[0] not in ('reg', 'upval') or not isinstance(binding[1], int)
                   or not 0 <= binding[1] < 256 for binding in bindings):
                raise IncompleteFlow('invalid closure binding')
            for pos in range(pc + 1, pc + 1 + len(bindings)):
                if pos >= n or not insts[pos].get('_skip'):
                    raise IncompleteFlow('invalid closure binding')
                owners.add(pos)
        if '_target_pc' in ins:
            jpc = ins.get('_jmp_pc', pc)
            if not isinstance(jpc, int) or not pc <= jpc < n:
                raise IncompleteFlow('invalid conditional placeholder')
            for pos in range(pc + 1, jpc + 1):
                if not insts[pos].get('_skip'):
                    raise IncompleteFlow('invalid conditional skip')
                owners.add(pos)
    if any(ins.get('_skip') and pc not in owners for pc, ins in enumerate(insts)):
        raise IncompleteFlow('unmodeled skipped instruction')

    edges = [() for _ in insts]
    conditional = {'Eq', 'Lt', 'Le', 'Test', 'TestSet', 'TForLoop'}
    simple = {'Move', 'LoadK', 'LoadNil', 'GetUpval', 'GetGlobal', 'GetTable',
              'SetGlobal', 'SetUpval', 'SetTable', 'NewTable', 'Self', 'Add',
              'Sub', 'Mul', 'Div', 'Mod', 'Pow', 'Unm', 'Not', 'Len', 'Concat',
              'Call', 'SetList', 'Close', 'VarArg'}
    for pc, ins in enumerate(insts):
        if ins.get('_skip'):
            continue
        op = ins.get('OpName')
        if '_target_pc' in ins and op not in conditional:
            raise IncompleteFlow('unexpected conditional target')
        if ins.get('CustomOp') == 'settop':
            targets = [pc + 1]
        elif op in ('Return', 'TailCall'):
            targets = []
        elif op == 'Closure':
            targets = [pc + 1 + len(ins['_upval_bindings'])]
        elif op in conditional:
            if '_target_pc' in ins:
                targets = [ins['_target_pc'], ins.get('_jmp_pc', pc) + 1]
            else:
                targets = [pc + 1, pc + 2]
        elif op == 'LoadBool':
            targets = [pc + (2 if _integer(ins, 'C') else 1)]
        elif op in ('Jmp', 'ForPrep'):
            targets = [pc + 1 + _integer(ins, 'B')]
        elif op == 'ForLoop':
            targets = [pc + 1, pc + 1 + _integer(ins, 'B')]
        elif op in simple:
            targets = [pc + 1]
        else:
            raise IncompleteFlow('unknown opcode')
        valid = []
        for dest in targets:
            if not isinstance(dest, int) or dest < 0 or dest > n:
                raise IncompleteFlow('invalid edge')
            if dest == n:
                raise IncompleteFlow('edge exits chunk without return')
            if insts[dest].get('_skip'):
                raise IncompleteFlow('edge into skipped instruction')
            valid.append(dest)
        edges[pc] = tuple(sorted(set(valid)))
    return edges


def _access(ins, reg):
    """Return (may-read, write kind). Write kind: none, may or must."""
    if ins.get('CustomOp') == 'settop':
        return False, 'none'
    op = ins['OpName']
    a, b, c = (_integer(ins, k) for k in ('A', 'B', 'C'))
    rk = lambda x: x < 256 and x == reg
    read, must, may = False, False, False
    if op == 'Move':
        read, must = b == reg, a == reg
    elif op in ('LoadK', 'LoadBool', 'GetUpval', 'GetGlobal', 'NewTable', 'Closure'):
        must = a == reg
        if op == 'Closure':
            read = ('reg', reg) in ins.get('_upval_bindings', [])
    elif op == 'LoadNil':
        must = a <= reg <= b
    elif op == 'GetTable':
        read, must = b == reg or rk(c), a == reg
    elif op in ('SetGlobal', 'SetUpval'):
        read = a == reg
    elif op == 'SetTable':
        read = a == reg or rk(b) or rk(c)
    elif op == 'Self':
        read, must = b == reg or rk(c), reg in (a, a + 1)
    elif op in ('Add', 'Sub', 'Mul', 'Div', 'Mod', 'Pow'):
        read, must = rk(b) or rk(c), a == reg
    elif op in ('Unm', 'Not', 'Len'):
        read, must = b == reg, a == reg
    elif op == 'Concat':
        read, must = b <= reg <= c, a == reg
    elif op in ('Eq', 'Lt', 'Le'):
        read = rk(b) or rk(c)
    elif op == 'Test':
        read = a == reg
    elif op == 'TestSet':
        read, may = b == reg, a == reg
    elif op in ('Call', 'TailCall'):
        read = reg == a or (reg > a and (b == 0 or reg < a + b))
        if op == 'Call':
            if c == 0:
                may = reg >= a
            elif c > 1:
                must = a <= reg < a + c - 1
    elif op == 'Return':
        read = reg >= a and (b == 0 or reg < a + b - 1)
    elif op in ('ForPrep', 'ForLoop'):
        read = a <= reg <= a + 3
        may = a <= reg <= a + 3
    elif op == 'TForLoop':
        read = a <= reg <= a + 2
        may = a <= reg <= a + 2 + c
    elif op == 'SetList':
        read = reg == a or (reg > a and (b == 0 or reg <= a + b))
    elif op == 'VarArg':
        if b == 0:
            may = reg >= a
        elif b > 1:
            must = a <= reg < a + b - 1
    return read, 'must' if must else 'may' if may else 'none'


def analyze_register(chunk, reg, *, max_transfers=MAX_TRANSFERS, include_uses=True):
    """Return may-reaching definitions, uses and may-open states for one slot.

    PCs are zero-based. Definition -1 denotes the initial slot; a call marked
    as a possible closure mutation is a may-definition even for fixed results.
    This is path-merged may-dataflow, not a feasibility or equivalence proof.
    """
    if not isinstance(reg, int) or not 0 <= reg < 256:
        raise ValueError('register must be in 0..255')
    insts = chunk.get('Instructions', [])
    try:
        edges = _graph(insts)
        protos = chunk.get('Prototypes', [])
        for ins in insts:
            if not ins.get('_skip') and ins.get('OpName') == 'Closure':
                proto = _integer(ins, 'B')
                if not 0 <= proto < len(protos):
                    raise IncompleteFlow('invalid prototype')
        if not insts:
            return {'status': 'complete-overapproximation', 'captures': [], 'uses': [],
                    'uses_included': bool(include_uses), 'backedges': [], 'semantic_equivalence': 'unverified'}
        # First compute may-open cell states, independent of definitions. This
        # includes backedges and joins and prevents unreachable instructions or
        # calls before the first possible capture consuming definition budget.
        cells = [0] * len(insts)  # 1: no open cell; 2: an open cell may exist
        cells[0] = 1
        queue, queued, transfers = deque([0]), {0}, 0
        while queue:
            pc = queue.popleft()
            queued.remove(pc)
            transfers += 1
            if transfers > max_transfers:
                raise IncompleteFlow('transfer limit')
            ins, state = insts[pc], cells[pc]
            if ins.get('OpName') == 'Close' and not ins.get('CustomOp') and _integer(ins, 'A') <= reg:
                state = 1
            if (ins.get('OpName') == 'Closure' and not ins.get('CustomOp')
                and ('reg', reg) in ins.get('_upval_bindings', [])):
                state = 2
            for dest in edges[pc]:
                merged = cells[dest] | state
                if merged != cells[dest]:
                    cells[dest] = merged
                    if dest not in queued:
                        queue.append(dest)
                        queued.add(dest)

        # Allocate bits only for reachable, relevant definitions. Unknown
        # calls and metamethods are possible writes only with a may-open cell.
        defpcs = [pc for pc, ins in enumerate(insts) if cells[pc] and
                  (_access(ins, reg)[1] != 'none' or
                   (not ins.get('CustomOp') and ins.get('OpName') in MAY_INVOKE and cells[pc] & 2))]
        if len(defpcs) > MAX_DEFINITIONS:
            raise IncompleteFlow('definition limit')
        defbits = {pc: 1 << (i + 1) for i, pc in enumerate(defpcs)}
        incoming = [0] * len(insts)
        incoming[0] = 1
        queue, queued = deque([0]), {0}
        while queue:
            pc = queue.popleft()
            queued.remove(pc)
            transfers += 1
            if transfers > max_transfers:
                raise IncompleteFlow('transfer limit')
            ins = insts[pc]
            _, kind = _access(ins, reg)
            defs = incoming[pc]
            bit = defbits.get(pc, 0)
            if kind == 'must':
                defs = bit
            elif kind == 'may':
                defs |= bit
            if not ins.get('CustomOp') and ins.get('OpName') in MAY_INVOKE and cells[pc] & 2:
                defs |= bit
            for dest in edges[pc]:
                newdefs = incoming[dest] | defs
                if newdefs != incoming[dest]:
                    incoming[dest] = newdefs
                    if dest not in queued:
                        queue.append(dest)
                        queued.add(dest)
        def unpack(bits):
            result = []
            while bits:
                bit = bits & -bits
                index = bit.bit_length() - 2
                result.append(-1 if index < 0 else defpcs[index])
                bits ^= bit
            return result
        captures, uses, reported = [], [], 0
        for pc, ins in enumerate(insts):
            if not incoming[pc] or ins.get('_skip'):
                continue
            read, _ = _access(ins, reg)
            indirect = bool(cells[pc] & 2 and not ins.get('CustomOp') and ins.get('OpName') in MAY_INVOKE)
            is_capture = (not ins.get('CustomOp') and ins.get('OpName') == 'Closure'
                          and ('reg', reg) in ins.get('_upval_bindings', []))
            if not is_capture and (not include_uses or not (read or indirect)):
                continue
            reported += incoming[pc].bit_count()
            if reported > MAX_REPORTED_DEFINITIONS:
                raise IncompleteFlow('report limit')
            entry = {'pc': pc, 'reaching_definitions': unpack(incoming[pc]),
                     'may_have_open_cell': bool(cells[pc] & 2),
                     'may_have_no_open_cell': bool(cells[pc] & 1),
                     'may_read_through_closure': indirect}
            if is_capture:
                captures.append(entry)
            if include_uses and (read or indirect):
                uses.append(entry)
        return {'status': 'complete-overapproximation', 'captures': captures, 'uses': uses,
                'uses_included': bool(include_uses),
                'backedges': [(pc, dest) for pc, targets in enumerate(edges) for dest in targets if dest <= pc],
                'transfers': transfers, 'semantic_equivalence': 'unverified'}
    except (IncompleteFlow, KeyError, IndexError, TypeError, RecursionError) as exc:
        return {'status': 'incomplete', 'reason': str(exc), 'semantic_equivalence': 'unverified'}


def upvalue_relations(chunk, reg, preprocess, *, max_relations=MAX_RELATIONS):
    """List direct and inherited child-upvalue uses, without assuming escape.

    `preprocess` is the engine's preprocessing function; copies are used so
    callers' chunks and existing reconstruction are not mutated.
    """
    import copy
    if not isinstance(reg, int) or not 0 <= reg < 256:
        raise ValueError('register must be in 0..255')
    relations, pending = [], [(copy.deepcopy(chunk), None, (), 0)]
    try:
        while pending:
            part, inherited, path, depth = pending.pop()
            if depth > 64:
                raise IncompleteFlow('prototype depth limit')
            preprocess(part)
            insts, protos = part.get('Instructions', []), part.get('Prototypes', [])
            _graph(insts)
            if inherited is not None:
                for pc, ins in enumerate(insts):
                    if not ins.get('_skip') and ins.get('OpName') in ('GetUpval', 'SetUpval') and _integer(ins, 'B') in inherited:
                        relations.append({'path': path, 'pc': pc, 'upvalue': _integer(ins, 'B'), 'operation': ins['OpName']})
            for pc, ins in enumerate(insts):
                if ins.get('_skip') or ins.get('OpName') != 'Closure':
                    continue
                bindings = ins.get('_upval_bindings', [])
                indexes = {i for i, binding in enumerate(bindings)
                           if (inherited is None and binding == ('reg', reg))
                           or (inherited is not None and binding[0] == 'upval' and binding[1] in inherited)}
                if not indexes:
                    continue
                proto = _integer(ins, 'B')
                if not 0 <= proto < len(protos):
                    raise IncompleteFlow('invalid prototype')
                relations.append({'path': path, 'pc': pc, 'prototype': proto, 'bound_upvalues': sorted(indexes)})
                if len(relations) + len(pending) > max_relations:
                    raise IncompleteFlow('relationship limit')
                pending.append((protos[proto], indexes, path + ((pc, proto),), depth + 1))
            if len(relations) > max_relations:
                raise IncompleteFlow('relationship limit')
        return {'status': 'syntactic-overapproximation', 'relations': relations,
                'escape': 'unknown', 'semantic_equivalence': 'unverified'}
    except (IncompleteFlow, RecursionError, KeyError, IndexError, TypeError) as exc:
        return {'status': 'incomplete', 'reason': str(exc), 'semantic_equivalence': 'unverified'}
