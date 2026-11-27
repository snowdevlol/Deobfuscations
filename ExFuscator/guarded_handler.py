"""Specialize a narrow unknown-handler syntax for evidence, never for rewriting.

A table-field match does not prove dispatch identity or the validity of the
instruction decoder. The observations here do not alter CFG or source output.
"""
from luaparser import astnodes as N

from exfuscator import _walk

MAX_RECORDS = 128
LIMIT = 2 ** 53


def _integer(node, instruction_name, operands, depth=0):
    if depth > 24:
        return None
    if isinstance(node, N.Number) and type(node.n) is int:
        value = node.n
    elif isinstance(node, N.Index) and isinstance(node.value, N.Name) and node.value.id == instruction_name:
        if not isinstance(node.idx, N.Number) or type(node.idx.n) is not int:
            return None
        value = operands.get(node.idx.n)
    elif isinstance(node, N.UMinusOp):
        child = _integer(node.operand, instruction_name, operands, depth + 1)
        value = None if child is None else -child
    elif type(node) in (N.AddOp, N.SubOp, N.MultOp, N.ModOp):
        a = _integer(node.left, instruction_name, operands, depth + 1)
        b = _integer(node.right, instruction_name, operands, depth + 1)
        if a is None or b is None:
            return None
        if isinstance(node, N.AddOp): value = a + b
        elif isinstance(node, N.SubOp): value = a - b
        elif isinstance(node, N.MultOp): value = a * b
        else:
            if b <= 0: return None
            value = a % b
    else:
        return None
    return value if type(value) is int and abs(value) <= LIMIT else None


def _reg_slot(node, regs, mapping, instruction):
    if not isinstance(node, N.Index) or not isinstance(node.value, N.Name) or node.value.id != regs:
        return None
    node = node.idx
    if not isinstance(node, N.Index) or not isinstance(node.value, N.Name) or node.value.id != mapping:
        return None
    node = node.idx
    if not isinstance(node, N.Index) or not isinstance(node.value, N.Name) or node.value.id != instruction:
        return None
    return node.idx.n if isinstance(node.idx, N.Number) and type(node.idx.n) is int else None


def _key(node):
    """Comparable bounded index/name syntax, never semantic equivalence."""
    if isinstance(node, N.Name):
        return ('name', node.id)
    if isinstance(node, N.Number) and type(node.n) is int:
        return ('number', node.n)
    if isinstance(node, N.Index):
        base, index = _key(node.value), _key(node.idx)
        return ('index', base, index) if base is not None and index is not None else None
    return None


def _statements(block):
    return [x for x in block.body if not isinstance(x, N.SemiColon)] if isinstance(block, N.Block) else []


def dispatch_chain_check(tree):
    """Audit structural pieces of condition 3; never assert complete binding.

    Matches a loop selecting variant[loop-key] or base[loop-key], plus a
    decoder record carrying opcode/handler and a call through its slot 8. This
    does not prove aliases, permutation inverses, reaching definitions, refresh,
    or that the called record is the decoded one; any such gap fails closed.
    No sample-specific identifier or opcode is used.
    """
    loops, records, slot_calls, recognized_targets = [], [], set(), set()
    for node in _walk(tree):
        if isinstance(node, N.Fornum) and isinstance(node.target, N.Name):
            items = _statements(node.body)
            if len(items) != 2 or not isinstance(items[0], N.LocalAssign) or not isinstance(items[1], N.If):
                continue
            init, branch = items
            if (len(init.targets) != 1 or len(init.values) != 1 or not isinstance(init.targets[0], N.Name)
                    or not isinstance(branch.test, N.Name) or branch.test.id != init.targets[0].id):
                continue
            variant = init.values[0]
            yes, no = _statements(branch.body), _statements(branch.orelse)
            if (not isinstance(variant, N.Index) or _key(variant.idx) != _key(node.target)
                    or not isinstance(variant.value, N.Name) or len(yes) != 1 or len(no) != 1
                    or not isinstance(yes[0], N.Assign) or not isinstance(no[0], N.Assign)):
                continue
            a, b = yes[0], no[0]
            if any(len(x.targets) != 1 or len(x.values) != 1 for x in (a, b)):
                continue
            target = a.targets[0]
            if (not isinstance(target, N.Index) or not isinstance(target.value, N.Name)
                    or _key(target) is None or _key(target) != _key(b.targets[0])
                    or not isinstance(a.values[0], N.Index) or not isinstance(a.values[0].value, N.Name)
                    or a.values[0].value.id != init.targets[0].id
                    or not isinstance(b.values[0], N.Index) or not isinstance(b.values[0].value, N.Name)
                    or _key(b.values[0].idx) != _key(node.target)):
                continue
            # Require the destination key to depend syntactically on this very
            # loop key; a fixed/different opcode is not a same-key fill.
            if not any(isinstance(x, N.Name) and x.id == node.target.id for x in _walk(target.idx)):
                continue
            loops.append((target.value.id, variant.value.id, b.values[0].value.id))
            recognized_targets.update((id(a.targets[0]), id(b.targets[0])))
        elif isinstance(node, N.Return) and len(node.values) == 1 and isinstance(node.values[0], N.Table):
            fields = {f.key.n: f.value for f in node.values[0].fields
                      if isinstance(f, N.Field) and isinstance(f.key, N.Number) and type(f.key.n) is int}
            opcode, handler = fields.get(7), fields.get(8)
            if isinstance(opcode, N.Name) and isinstance(handler, N.Index) and isinstance(handler.value, N.Name):
                records.append(handler.value.id)
        elif isinstance(node, N.Call) and isinstance(node.func, N.Index):
            func = node.func
            if (isinstance(func.value, N.Name) and isinstance(func.idx, N.Number) and func.idx.n == 8
                    and len(node.args) == 5 and isinstance(node.args[3], N.Name)
                    and node.args[3].id == func.value.id):
                slot_calls.add(func.value.id)
    linked_tables = {dst for dst, _variant, _base in loops if dst in records}
    other_writes = 0
    for node in _walk(tree):
        if not isinstance(node, (N.Assign, N.LocalAssign)):
            continue
        for target in node.targets:
            if id(target) in recognized_targets:
                continue
            if isinstance(target, N.Index):
                base = target
                while isinstance(base, N.Index):
                    base = base.value
                if isinstance(base, N.Name) and base.id in linked_tables:
                    other_writes += 1
    return {'status': 'UNRESOLVED', 'precondition': 3,
            'same_key_fill_loop_count': len(loops), 'decoder_slot8_from_fill_table': bool(linked_tables),
            'other_indexed_writes_to_decoder_table': other_writes,
            'slot8_called_with_instruction': bool(slot_calls),
            'reason': 'condition 3: complete decoder/dispatch binding, aliases, refresh and opcode permutation not proved'}


def classify_guarded_nop_handler(handler, entry, ins):
    """Check a handler's syntax/guard without claiming VM dispatch identity.

    A positive is a conditional candidate only, NOT an executable rewrite:
    the separately necessary table binding, decoder, dispatch and register
    table/metamethod assumptions are not established by a handler AST.
    """
    def unresolved(reason):
        return {'classification': 'UNRESOLVED', 'failed_condition': reason}

    if not isinstance(handler, N.AnonymousFunction) or len(handler.args) != 5:
        return unresolved('handler signature')
    if any(not isinstance(arg, N.Name) for arg in handler.args):
        return unresolved('handler signature')
    names = [arg.id for arg in handler.args]
    if len(set(names)) != 5:
        return unresolved('handler signature')
    _, regs, mapping, instruction, pc = names
    statements = _statements(handler.body)
    if len(statements) != 3:
        return unresolved('handler effects')
    guard, action, finish = statements
    if (not isinstance(guard, N.If) or guard.orelse is not None or not isinstance(guard.test, N.EqToOp)
            or not isinstance(guard.test.right, N.Number) or type(guard.test.right.n) is not int):
        return unresolved('pure arithmetic guard')
    guard_body = _statements(guard.body)
    if (len(guard_body) != 1 or not isinstance(guard_body[0], N.Return)
            or len(guard_body[0].values) != 1
            or _integer(guard_body[0].values[0], instruction, {}) != -1):
        return unresolved('guard return')
    if (not isinstance(finish, N.Return) or len(finish.values) != 1
            or not isinstance(finish.values[0], N.Name) or finish.values[0].id != pc):
        return unresolved('handler return')
    if len(entry.slots) != 5 or len(set(entry.slots)) != 5:
        return unresolved('operand slots')
    operands = dict(zip(entry.slots[:3], (ins.a, ins.b, ins.c)))
    left = _integer(guard.test.left, instruction, operands)
    right = _integer(guard.test.right, instruction, operands)
    if left is None or right is None:
        return unresolved('pure arithmetic guard or decoded operand')
    if left == right:
        return unresolved('guard evaluates true')
    if isinstance(action, N.LocalAssign):
        # A seemingly unused read can invoke __index; no proof of the mapping
        # and register table metatables is currently available.
        return unresolved('unused read effects unverified')
    if not isinstance(action, N.Assign) or len(action.targets) != 1 or len(action.values) != 1:
        return unresolved('handler effects')
    dst = _reg_slot(action.targets[0], regs, mapping, instruction)
    src = _reg_slot(action.values[0], regs, mapping, instruction)
    if dst is None or src is None or dst != src or dst not in operands:
        return unresolved('not a same-slot register copy')
    return {'classification': 'UNRESOLVED', 'failed_condition': 'dispatch binding and register table effects unverified',
            'conditional_candidate': 'NOP', 'guard_left': left, 'guard_right': right,
            'register': operands[dst]}


def conditional_same_register_copy(handler, entry, ins):
    """Collect a conditional same-register-copy observation, never rewrite it.

    The guard body need not be understood when the *modeled* guard is false.
    This is not proof: decoded operands, table lookup behavior, handler binding,
    and dispatch remain unverified, so even a positive observation is unresolved.
    """
    if not isinstance(handler, N.AnonymousFunction) or len(handler.args) != 5:
        return None
    if any(not isinstance(arg, N.Name) for arg in handler.args):
        return None
    names = [arg.id for arg in handler.args]
    if len(set(names)) != 5 or len(entry.slots) != 5 or len(set(entry.slots)) != 5:
        return None
    _, regs, mapping, instruction, pc = names
    statements = _statements(handler.body)
    if len(statements) != 3:
        return None
    guard, action, finish = statements
    if (not isinstance(guard, N.If) or guard.orelse is not None
            or not isinstance(guard.test, N.EqToOp)
            or not isinstance(action, N.Assign) or len(action.targets) != 1 or len(action.values) != 1
            or not isinstance(finish, N.Return) or len(finish.values) != 1
            or not isinstance(finish.values[0], N.Name) or finish.values[0].id != pc):
        return None
    operands = dict(zip(entry.slots[:3], (ins.a, ins.b, ins.c)))
    left = _integer(guard.test.left, instruction, operands)
    right = _integer(guard.test.right, instruction, operands)
    dst = _reg_slot(action.targets[0], regs, mapping, instruction)
    src = _reg_slot(action.values[0], regs, mapping, instruction)
    if left is None or right is None or left == right or dst not in operands or src not in operands:
        return None
    if type(operands[dst]) is not int or operands[dst] != operands[src]:
        return None
    return {'classification': 'UNRESOLVED', 'conditional_candidate': 'same-register copy',
            'guard_left': left, 'guard_right': right, 'register': operands[dst],
            'caveat': 'conditional syntax only: decoded guard operands, handler/dispatch binding, guard access and register/map effects are unverified; not a NOP or rewrite'}


def conditional_guarded_not(handler, entry, ins):
    """Observe a guarded logical-not handler without inferring dispatch.

    Only layouts with an untouched zero signed field are considered. Handler
    guards, operand decoding, register mapping and dispatch remain assumptions;
    this observation is never an instruction rewrite.
    """
    if (not isinstance(handler, N.AnonymousFunction) or len(handler.args) != 5
            or any(not isinstance(arg, N.Name) for arg in handler.args)):
        return None
    names = [arg.id for arg in handler.args]
    if len(set(names)) != 5 or len(entry.slots) != 5 or len(set(entry.slots)) != 5:
        return None
    _, regs, mapping, instruction, pc = names
    statements = _statements(handler.body)
    if not 3 <= len(statements) <= 6:
        return None
    guards, action, finish = statements[:-2], statements[-2], statements[-1]
    if (not isinstance(action, N.Assign) or len(action.targets) != 1 or len(action.values) != 1
            or not isinstance(action.values[0], N.ULNotOp)
            or not isinstance(finish, N.Return) or len(finish.values) != 1
            or not isinstance(finish.values[0], N.Name) or finish.values[0].id != pc):
        return None
    operands = dict(zip(entry.slots[:3], (ins.a, ins.b, ins.c)))
    # On these layouts the upstream decoder initializes the signed field to
    # zero and does not subsequently decode it. Never use a transformed jump
    # or nonzero signed field to evaluate a guard.
    if getattr(entry, 'layout', None) in (0, 1, 2, 5, 6, 10, 11) and ins.s == 0 and ins.jump_target is None:
        operands[entry.slots[3]] = 0
    dst = _reg_slot(action.targets[0], regs, mapping, instruction)
    src = _reg_slot(action.values[0].operand, regs, mapping, instruction)
    if dst not in entry.slots[:3] or src not in entry.slots[:3]:
        return None
    evaluations = []
    for guard in guards:
        if not isinstance(guard, N.If) or guard.orelse is not None or not isinstance(guard.test, N.EqToOp):
            return None
        left = _integer(guard.test.left, instruction, operands)
        right = _integer(guard.test.right, instruction, operands)
        if left is None or right is None or left == right:
            return None
        evaluations.append({'left': left, 'right': right})
    return {'classification': 'UNRESOLVED', 'conditional_candidate': 'logical not',
            'destination': operands[dst], 'source': operands[src], 'false_guards': evaluations,
            'caveat': 'conditional syntax only; guard bodies, decoder, dispatch and register mapping remain unverified; not a rewrite'}


def guarded_copy_observations(tree, opcodes, prototypes):
    """Match ``if integer_guard then return -1 end; r[m[...]]=...; return pc``."""
    inventory = {e.randomized_id: e for e in opcodes.entries if e.canonical >= 114}
    candidates = {}
    for node in _walk(tree):
        if (isinstance(node, N.Field) and isinstance(node.key, N.Number)
                and type(node.key.n) is int and node.key.n in inventory
                and isinstance(node.value, N.AnonymousFunction)):
            candidates.setdefault(node.key.n, []).append(node.value)
    found, count, checks, checks_count = [], 0, [], 0
    for proto_index, proto in enumerate(prototypes):
        for ins in proto.instructions:
            matches = candidates.get(ins.opid, ())
            entry = inventory.get(ins.opid)
            if entry is not None and entry.canonical == ins.canonical:
                checks_count += 1
                if len(checks) < MAX_RECORDS:
                    if len(matches) != 1:
                        check = {'classification': 'UNRESOLVED', 'failed_condition': 'handler key is absent or ambiguous'}
                    else:
                        check = classify_guarded_nop_handler(matches[0], entry, ins)
                        candidate = conditional_same_register_copy(matches[0], entry, ins)
                        if candidate is not None:
                            check['conditional_copy_observation'] = candidate
                        candidate_not = conditional_guarded_not(matches[0], entry, ins)
                        if candidate_not is not None:
                            check['conditional_not_observation'] = candidate_not
                    checks.append({'prototype': proto_index, 'instruction': ins.pc,
                                   'opid': ins.opid, **check})
            if len(matches) != 1 or entry is None or entry.canonical != ins.canonical:
                continue
            fn = matches[0]
            if len(fn.args) != 5 or any(not isinstance(x, N.Name) for x in fn.args):
                continue
            names = [x.id for x in fn.args]
            if len(set(names)) != 5: continue
            _, regs, mapping, instruction, pc = names
            statements = [x for x in fn.body.body if not isinstance(x, N.SemiColon)]
            if len(statements) != 3: continue
            guard, assign, finish = statements
            if (not isinstance(guard, N.If) or guard.orelse is not None
                    or not isinstance(guard.test, N.EqToOp)):
                continue
            guard_body = [x for x in guard.body.body if not isinstance(x, N.SemiColon)]
            if (len(guard_body) != 1 or not isinstance(guard_body[0], N.Return)
                    or len(guard_body[0].values) != 1
                    or _integer(guard_body[0].values[0], instruction, {}) != -1):
                continue
            if (not isinstance(finish, N.Return) or len(finish.values) != 1
                    or not isinstance(finish.values[0], N.Name) or finish.values[0].id != pc):
                continue
            if not isinstance(assign, N.Assign) or len(assign.targets) != 1 or len(assign.values) != 1:
                continue
            dst = _reg_slot(assign.targets[0], regs, mapping, instruction)
            src = _reg_slot(assign.values[0], regs, mapping, instruction)
            if len(entry.slots) != 5 or len(set(entry.slots)) != 5: continue
            # Only A/B/C register operands are mapped here. Signed and
            # constant fields may have different runtime encodings.
            operands = dict(zip(entry.slots[:3], (ins.a, ins.b, ins.c)))
            if dst not in operands or src not in operands: continue
            left = _integer(guard.test.left, instruction, operands)
            right = _integer(guard.test.right, instruction, operands)
            if left is None or right is None: continue
            count += 1
            if len(found) < MAX_RECORDS:
                found.append({'prototype': proto_index, 'instruction': ins.pc, 'opid': ins.opid,
                    'canonical': ins.canonical, 'guard_left': left, 'guard_right': right,
                    'guard_taken': left == right, 'copy_destination': operands[dst], 'copy_source': operands[src],
                    'caveat': 'unique matching table-field syntax only; dispatch binding, decoder and wrapper behavior unverified; instruction remains unresolved; condition 3 not proved; standard pairs/next/type/rawequal environment functions are an analysis assumption, not established'})
    return {'observations': found, 'count': count, 'truncated': count > MAX_RECORDS,
            'nop_checks': checks, 'nop_checks_count': checks_count,
            'nop_checks_truncated': checks_count > MAX_RECORDS,
            'dispatch_chain': dispatch_chain_check(tree)}
