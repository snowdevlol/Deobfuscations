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


def guarded_copy_observations(tree, opcodes, prototypes):
    """Match ``if integer_guard then return -1 end; r[m[...]]=...; return pc``."""
    inventory = {e.randomized_id: e for e in opcodes.entries if e.canonical >= 114}
    candidates = {}
    for node in _walk(tree):
        if (isinstance(node, N.Field) and isinstance(node.key, N.Number)
                and type(node.key.n) is int and node.key.n in inventory
                and isinstance(node.value, N.AnonymousFunction)):
            candidates.setdefault(node.key.n, []).append(node.value)
    found, count = [], 0
    for proto_index, proto in enumerate(prototypes):
        for ins in proto.instructions:
            matches = candidates.get(ins.opid, ())
            entry = inventory.get(ins.opid)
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
                    'caveat': 'unique matching table-field syntax only; dispatch binding, decoder and wrapper behavior unverified; instruction remains unresolved'})
    return {'observations': found, 'count': count, 'truncated': count > MAX_RECORDS}
