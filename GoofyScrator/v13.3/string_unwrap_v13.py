"""Conditional static lifting for the studied Goofy V13 string decoder.

The LUT and the closure binding are hypotheses, not runtime-proven values.
Only a strict fingerprint and literal arguments permit rewriting. This never
executes Lua, user functions, Roblox, or calls an external service.
"""
import dataclasses
import hashlib
import json

from cfg_structurer import structure_acyclic
from inspect_v13 import MAX_INPUT, Unsupported
from vm_cache import resolve_caches
from vm_model import Expr
from vm_statements import StatementModel, Stmt

# Digest covers the audited decoder prototype's statement graph, constants,
# parameter/capture shape, loop edges and instructions. An unmatched program
# simply gets no candidate string substitutions.
DECODER_FINGERPRINT = 'e9bfad1b05349d3f012aa12517ac2ba0b8107a02be6d4bc7bb4a8d0a0ef3f599'
DECODER_ID = 12825
DECODER_CELL = 293
LAZY_SLOT = 2692
MAX_WORK = 2_000_000
MAX_DEPTH = 96


def decode_candidate(ciphertext, key, seed, permutation):
    """Translate one fingerprinted decoder to bounded, pure byte arithmetic."""
    if not isinstance(ciphertext, bytes) or not isinstance(key, bytes):
        raise Unsupported('invalid candidate string arguments')
    if len(ciphertext) > MAX_INPUT or len(key) > MAX_INPUT:
        raise Unsupported('candidate string input limit exceeded')
    if type(seed) is not int or not 0 <= seed <= 2**53 - 1:
        raise Unsupported('invalid candidate seed')
    if not isinstance(permutation, bytes) or len(permutation) != 256 or len(set(permutation)) != 256:
        raise Unsupported('invalid candidate permutation')
    if not key:
        return b''
    k, n = seed % 256, len(key)
    state = (4465 + (seed % 65521) * 121 + n * 17) % 65521
    for i, value in enumerate(key, 1):
        state = (state * 137 + value * (i % 7 + 1) + k + i) % 65521
    prev_plain = (n + k * 3 + 2) % 256
    prev_cipher = (k + n * 7 + 3) % 256
    output = bytearray()
    for i in range(1, len(ciphertext) + 1):
        key_byte = key[(i * 5 + k) % n]
        state = ((state + key_byte + prev_cipher) * 213 + k + i * 7 + prev_plain * 23) % 65521
        mask = (state + state // 256 + key_byte * 11 + prev_plain + (prev_cipher * i) % 256) % 256
        raw = ciphertext[-i]
        lo, hi = raw % 16, raw // 16
        hi = (hi - lo * (key_byte // 16 + 1) - mask // 16) % 16
        lo = (lo - hi * (key_byte % 16) - mask % 16) % 16
        value = lo * 16 + hi
        output.append(permutation[value])
        prev_plain, prev_cipher = value, raw
    return bytes(output)


def _stable(value):
    if isinstance(value, (Expr, Stmt)):
        return {'node': type(value).__name__, **{f.name: _stable(getattr(value, f.name)) for f in dataclasses.fields(value)}}
    if isinstance(value, bytes):
        return {'bytes': value.hex()}
    if value is None or type(value) in (bool, int, str):
        return value
    if isinstance(value, (tuple, list)):
        return [_stable(x) for x in value]
    if isinstance(value, dict):
        return [[_stable(key), _stable(value[key])] for key in sorted(value)]
    raise Unsupported('unsupported fingerprint value')


def fingerprint_decoder(root, model):
    proto = root.get(b's', {}).get(DECODER_ID)
    if not isinstance(proto, dict) or not isinstance(proto.get(b'G'), dict):
        raise Unsupported('candidate decoder not found')
    graph, transitions, builder = proto[b'G'], root.get(b'h'), StatementModel(model, verified_fused=True)
    if not isinstance(transitions, dict) or len(graph) > 1000:
        raise Unsupported('invalid decoder graph')
    blocks = []
    for pc, block in sorted(graph.items()):
        if not isinstance(block, list) or len(block) != 4:
            raise Unsupported('invalid decoder block')
        slot, mode, direct, _ = block
        edges = [direct] if mode == 27 else transitions.get(slot) if mode == 189 else None
        if not isinstance(edges, list):
            raise Unsupported('invalid decoder edges')
        blocks.append([pc, block, edges, _stable(builder.statement(slot))])
    obj = {'meta': _stable([proto.get(k) for k in (b'n', b'X', b'p', b'J', b'j', b'H')]), 'blocks': blocks}
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(',', ':')).encode('ascii')).hexdigest()


def _unwrap(expr):
    depth = 0
    while isinstance(expr, Expr) and expr.kind == 'single-value' and len(expr.children) == 1:
        expr = expr.children[0]
        depth += 1
        if depth > MAX_DEPTH:
            raise Unsupported('expression depth exceeded')
    return expr


def _int_constant(expr, depth=0):
    if depth >= MAX_DEPTH:
        raise Unsupported('integer depth exceeded')
    expr = _unwrap(expr)
    if not isinstance(expr, Expr):
        raise Unsupported('not an integer expression')
    if expr.kind == 'constant-number' and isinstance(expr.value, bytes) and 1 <= len(expr.value) <= 16 and expr.value.isdigit():
        value = int(expr.value)
    elif expr.kind == 'binary' and expr.value in ('+', '-', '*') and len(expr.children) == 2:
        a, b = (_int_constant(x, depth + 1) for x in expr.children)
        value = a + b if expr.value == '+' else a - b if expr.value == '-' else a * b
    else:
        raise Unsupported('not a static integer')
    if not 0 <= value <= 2**53 - 1:
        raise Unsupported('integer outside exact range')
    return value


def _decoder_reference(expr, depth=0):
    if depth > MAX_DEPTH:
        return False
    expr = _unwrap(expr)
    if not isinstance(expr, Expr):
        return False
    if expr.kind == 'cell' and expr.value == DECODER_CELL and not expr.children:
        return True
    # A fresh one-element table indexed at 1 has no metatable; it is a common
    # way the wrapper hides the same captured cell in the studied graph.
    if expr.kind != 'index' or len(expr.children) != 2:
        return False
    table, key = _unwrap(expr.children[0]), expr.children[1]
    try:
        if _int_constant(key) != 1:
            return False
    except Unsupported:
        return False
    if not isinstance(table, Expr) or table.kind != 'table' or len(table.children) != 1:
        return False
    field = table.children[0]
    return field.kind == 'array-field' and len(field.children) == 1 and _decoder_reference(field.children[0], depth + 1)


def forwarding_wrappers(root, model):
    """Recognize only side-effect-free exact 4-argument forwarding closures."""
    result = set()
    for pid, proto in root[b's'].items():
        if not isinstance(proto, dict) or proto.get(b'p') != [] or proto.get(b'J') not in ([], {}):
            continue
        params, mode = proto.get(b'X'), proto.get(b'j')
        if not isinstance(params, list) or not ((mode == 0 and len(params) == 4) or (mode == 1 and not params)):
            continue
        try:
            node = structure_acyclic(root, pid, model, verified_compiler=True)
            seen, instructions = set(), []
            while id(node) not in seen:
                seen.add(id(node))
                st = node.statement
                if st.kind != 'jump':
                    instructions.append(st)
                if not node.successors:
                    break
                if len(node.successors) != 1 or len(seen) > 100:
                    raise Unsupported('not a straight wrapper')
                node = node.successors[0]
            else:
                raise Unsupported('cyclic wrapper')
            if mode == 0:
                if len(instructions) != 1:
                    continue
                reg_order = params
                tail = instructions[0]
            else:
                if len(instructions) != 2:
                    continue
                assign, tail = instructions
                if (assign.kind not in ('assign', 'assign-initialize') or assign.value != 4 or len(assign.expressions) != 5
                        or assign.expressions[4].kind != 'varargs'):
                    continue
                targets = assign.expressions[:4]
                if any(t.kind != 'target-register' or t.children for t in targets):
                    continue
                reg_order = [t.value for t in targets]
            if len(set(reg_order)) != 4 or tail.kind not in ('return', 'tail-return') or len(tail.expressions) != 1:
                continue
            call = _unwrap(tail.expressions[0])
            if not isinstance(call, Expr) or call.kind != 'call' or len(call.children) != 4:
                continue
            if any(x.kind != 'register' or x.children or x.value != reg for x, reg in zip(call.children, reg_order)):
                continue
            result.add(pid)
        except (Unsupported, KeyError, TypeError):
            continue
    return result


def _unique_decoder_binding(root, model):
    protos = root.get(b's')
    if not isinstance(protos, dict):
        return False
    entry = root.get(b'v')
    caches, unresolved = resolve_caches(root, model, verified_fused=True)
    if unresolved:
        return False
    builder, writes = StatementModel(model, verified_fused=True), []
    for pid, proto in protos.items():
        if not isinstance(proto, dict) or not isinstance(proto.get(b'G'), dict):
            return False
        param_cells = proto.get(b'J')
        if isinstance(param_cells, dict) and param_cells.get(DECODER_CELL) and DECODER_CELL in proto.get(b'X', []):
            return False
        for label, block in proto[b'G'].items():
            stmt = builder.statement(block[0])
            if stmt.kind == 'unresolved-cached-assignment':
                stmt = caches.get((pid, label), stmt)
            def visit(current):
                if current.kind == 'cached-assignment' and current.value[1] == DECODER_CELL and current.value[0] in (1, 2):
                    writes.append((pid, current))
                elif current.kind == 'fused-write' and current.value[1] == DECODER_CELL and current.value[0] in ('cell-new', 'cell-write'):
                    writes.append((pid, current))
                elif current.kind in ('assign', 'assign-initialize'):
                    if any(x.kind == 'target-cell' and x.value == DECODER_CELL for x in current.expressions[:current.value]):
                        writes.append((pid, current))
                elif current.kind == 'initialize-then-assign' and current.expressions and current.expressions[0].kind == 'target-cell' and current.expressions[0].value == DECODER_CELL:
                    writes.append((pid, current))
                for child in current.children:
                    visit(child)
            visit(stmt)
    if len(writes) != 1:
        return False
    pid, stmt = writes[0]
    return (pid == entry and stmt.kind == 'cached-assignment' and stmt.value == (2, DECODER_CELL)
            and len(stmt.expressions) == 1 and stmt.expressions[0] == Expr('closure', DECODER_ID))


class CandidateStringDecoder:
    def __init__(self, permutation, wrappers):
        if not isinstance(permutation, bytes) or len(permutation) != 256 or len(set(permutation)) != 256:
            raise Unsupported('invalid candidate permutation')
        self.permutation = permutation
        self.wrappers = frozenset(wrappers)
        self.work = 0
        self.replacements = 0

    def candidate(self, expr):
        if not isinstance(expr, Expr) or expr.kind != 'call' or not expr.children:
            return None
        callee, args = _unwrap(expr.children[0]), expr.children[1:]
        if isinstance(callee, Expr) and callee.kind == 'closure' and callee.value in self.wrappers and len(args) == 4:
            if not _decoder_reference(args[0]):
                return None
            args = args[1:]
        elif not _decoder_reference(callee) or len(args) != 3:
            return None
        data, key, seed = (_unwrap(x) for x in args)
        if not isinstance(data, Expr) or data.kind != 'constant-string' or not isinstance(data.value, bytes):
            return None
        if not isinstance(key, Expr) or key.kind != 'constant-string' or not isinstance(key.value, bytes):
            return None
        try:
            seed_value = _int_constant(seed)
            cost = len(data.value) + len(key.value)
            if self.work + cost > MAX_WORK:
                return None
            value = decode_candidate(data.value, key.value, seed_value, self.permutation)
        except Unsupported:
            return None
        self.work += cost
        self.replacements += 1
        return value


def make_candidate_decoder(root, model, details):
    """Fail closed unless exact graph and candidate LUT provenance match."""
    try:
        if fingerprint_decoder(root, model) != DECODER_FINGERPRINT or not _unique_decoder_binding(root, model):
            return None
        descriptor = details['descriptors'][LAZY_SLOT]
        if descriptor['descriptor']['mode'] != 1:
            return None
        return CandidateStringDecoder(descriptor['candidate_lazy_bytes'], forwarding_wrappers(root, model))
    except (Unsupported, KeyError, TypeError, ValueError, IndexError):
        return None
