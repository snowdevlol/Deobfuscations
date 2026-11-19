"""Structural recognizer for one bounded, pure byte-stream transform shape.

No sample functions are executed. The matcher checks the VM IR and full CFG;
its result is conditional on independently verified bindings for floor, join,
number conversion and the guard. It is not wired to a source-output command.
"""
from dataclasses import dataclass
from inspect_v13 import MAX_INPUT, Unsupported
from vm_model import Expr, ExpressionModel
from vm_statements import StatementModel, Stmt


@dataclass(frozen=True)
class StreamTransform:
    seed: int
    multiplier: int
    increment: int
    period: int
    offset: int
    modulus: int
    byte_modulus: int
    floor_divisor: int
    chunk_size: int
    state_coefficients: tuple
    guard_cell: int
    floor_cell: int
    output_state_cell: int


def unwrap(x):
    while isinstance(x, Expr) and x.kind == 'single-value' and len(x.children) == 1:
        x = x.children[0]
    return x


def numeric(x):
    x = unwrap(x)
    if not isinstance(x, Expr) or x.kind != 'constant-number' or not isinstance(x.value, bytes):
        raise Unsupported('stream transform needs a literal integer')
    data = x.value
    if not 1 <= len(data) <= 10 or any(c < 48 or c > 57 for c in data):
        raise Unsupported('stream transform integer syntax unsupported')
    number = int(data)
    if number > 100_000_000:
        raise Unsupported('stream transform integer limit exceeded')
    return number


def binary(x, op):
    x = unwrap(x)
    if not isinstance(x, Expr) or x.kind != 'binary' or x.value != op or len(x.children) != 2:
        raise Unsupported('unsupported stream expression')
    return x.children


def is_reg(x, value):
    x = unwrap(x)
    return isinstance(x, Expr) and x.kind == 'register' and x.value == value


def is_cell(x, value):
    x = unwrap(x)
    return isinstance(x, Expr) and x.kind == 'cell' and x.value == value


def is_empty_string(x):
    x = unwrap(x)
    return isinstance(x, Expr) and x.kind == 'constant-string' and x.value == b''


def length_of(x, reg):
    x = unwrap(x)
    return isinstance(x, Expr) and x.kind == 'unary' and x.value == '#' and len(x.children) == 1 and is_reg(x.children[0], reg)


def recognize_stream(root, prototype_id, expressions, *, verified_fused=False):
    if not verified_fused:
        raise Unsupported('fused handler definitions have not been verified')
    if not isinstance(root, dict) or not isinstance(expressions, ExpressionModel):
        raise Unsupported('invalid stream analysis input')
    protos, targets = root.get(b's'), root.get(b'h')
    if not isinstance(protos, dict) or prototype_id not in protos or not isinstance(targets, dict):
        raise Unsupported('stream prototype is missing')
    proto = protos[prototype_id]
    if not isinstance(proto, dict) or not isinstance(proto.get(b'G'), dict):
        raise Unsupported('invalid stream prototype')
    args, captures = proto.get(b'X'), proto.get(b'p')
    if (not isinstance(args, list) or len(args) != 3 or not isinstance(captures, list)
            or any(not isinstance(x, int) or isinstance(x, bool) for x in args + captures)):
        raise Unsupported('unsupported stream prototype signature')
    native, mode = proto.get(b'H'), proto.get(b'j')
    if type(mode) is not int or mode != 0 or (native is not None and native is not False):
        raise Unsupported('unsupported stream prototype mode')
    blocks = proto[b'G']
    if not 1 <= len(blocks) <= 100:
        raise Unsupported('unsupported stream graph size')
    model = StatementModel(expressions, verified_fused=True)
    stmts, edges = {}, {}
    for label, block in blocks.items():
        if not isinstance(label, int) or isinstance(label, bool) or not isinstance(block, list) or len(block) != 4:
            raise Unsupported('invalid stream graph block')
        node, mode, direct, _ = block
        stmts[label] = model.statement(node)
        if mode == 27:
            nxt = [direct]
        elif mode == 189:
            nxt = targets.get(node)
            if not isinstance(nxt, list) or len(nxt) > 2:
                raise Unsupported('invalid stream transitions')
        else:
            raise Unsupported('unsupported stream block mode')
        nxt = [x for x in nxt if x != 0]
        if any(x not in blocks for x in nxt):
            raise Unsupported('invalid stream branch destination')
        edges[label] = nxt

    used = set()
    def skip(label):
        local = set()
        while True:
            if label not in stmts or label in local:
                raise Unsupported('invalid stream jump chain')
            used.add(label)
            if stmts[label].kind != 'jump':
                return label
            local.add(label)
            if len(edges[label]) != 1:
                raise Unsupported('ambiguous stream jump')
            label = edges[label][0]

    def stmt(label, kind):
        label = skip(label)
        out = stmts[label]
        if out.kind != kind:
            raise Unsupported('unrecognized stream control flow')
        return label, out

    def one(label):
        if len(edges[label]) != 1:
            raise Unsupported('unrecognized stream successor')
        return skip(edges[label][0])

    def two(label):
        if len(edges[label]) != 2:
            raise Unsupported('unrecognized stream branch')
        return tuple(skip(x) for x in edges[label])

    entry, check_guard = stmt(proto.get(b'n'), 'branch')
    if len(check_guard.expressions) != 1:
        raise Unsupported('invalid stream guard')
    guard_left, guard_right = binary(check_guard.expressions[0], '~=')
    guard_left = unwrap(guard_left)
    if not isinstance(guard_left, Expr) or guard_left.kind != 'cell' or guard_left.value not in captures:
        raise Unsupported('unsupported stream guard')
    numeric(guard_right)
    guard_cell = guard_left.value
    fail_label, init_label = two(entry)
    fail_label, fail = stmt(fail_label, 'effect')
    if len(fail.expressions) != 1:
        raise Unsupported('invalid stream guard failure')
    call = unwrap(fail.expressions[0])
    if not isinstance(call, Expr) or call.kind != 'call' or not call.children:
        raise Unsupported('unsupported stream guard failure')
    callee = unwrap(call.children[0])
    if (not isinstance(callee, Expr) or callee.kind != 'environment-index' or len(callee.children) != 1
            or unwrap(callee.children[0]) != Expr('constant-string', b'error')):
        raise Unsupported('unsupported stream guard failure')
    init_label, init = stmt(init_label, 'fused')
    if one(fail_label) != init_label or len(init.children) != 4:
        raise Unsupported('unsupported stream initialization')
    c0, c1, c2, c3 = init.children
    if (c0.kind != 'fused-write' or c0.value != ('cell-write', guard_cell)
            or len(c0.expressions) != 1 or unwrap(c0.expressions[0]) != Expr('constant-nil', None)):
        raise Unsupported('unsupported stream guard reset')
    for item in (c1, c2, c3):
        if item.kind != 'fused-write' or item.value[0] != 'register' or len(item.expressions) != 1:
            raise Unsupported('unsupported stream register setup')
    state_reg, chunks_reg, chunk_reg = c1.value[1], c2.value[1], c3.value[1]
    if len({state_reg, chunks_reg, chunk_reg, *args}) != 6:
        raise Unsupported('overlapping stream registers')
    seed = numeric(c1.expressions[0])
    if unwrap(c2.expressions[0]) != Expr('table', children=()) or not is_empty_string(c3.expressions[0]):
        raise Unsupported('unsupported stream buffer setup')

    init_loop_label, init_loop = stmt(one(init_label), 'numeric-loop-init')
    if (len(init_loop.expressions) != 3 or numeric(init_loop.expressions[0]) != 1
            or not length_of(init_loop.expressions[1], args[0]) or numeric(init_loop.expressions[2]) != 1):
        raise Unsupported('unsupported stream loop bounds')
    check_label, check = stmt(one(init_loop_label), 'numeric-loop-check')
    if check.value != init_loop.value or len(check.expressions) != 1 or check.expressions[0].kind != 'target-register':
        raise Unsupported('unsupported stream loop register')
    loop_reg = check.expressions[0].value
    if loop_reg in {state_reg, chunks_reg, chunk_reg, *args}:
        raise Unsupported('overlapping stream loop register')
    body_label, end_label = two(check_label)
    body_label, body = stmt(body_label, 'fused')
    if len(body.children) != 2:
        raise Unsupported('unsupported stream loop body')
    update, append = body.children
    if (update.kind != 'fused-write' or update.value != ('register', state_reg) or len(update.expressions) != 1
            or append.kind != 'fused-write' or append.value != ('register', chunk_reg) or len(append.expressions) != 1):
        raise Unsupported('unsupported stream updates')

    # ((state * multiplier + increment + (i % period) * ((i % period) + offset)) % modulus)
    numerator, modulus_x = binary(update.expressions[0], '%')
    modulus = numeric(modulus_x)
    first_sum, product = binary(numerator, '+')
    product_left, product_right = binary(product, '*')
    period_reg, period_x = binary(product_left, '%')
    period = numeric(period_x)
    if not is_reg(period_reg, loop_reg):
        raise Unsupported('unsupported stream state index')
    repeated, offset_x = binary(product_right, '+')
    repeated_reg, repeated_period = binary(repeated, '%')
    if not is_reg(repeated_reg, loop_reg) or numeric(repeated_period) != period:
        raise Unsupported('unsupported stream period')
    offset = numeric(offset_x)
    product_state, increment_x = binary(first_sum, '+')
    state_x, multiplier_x = binary(product_state, '*')
    if not is_reg(state_x, state_reg):
        raise Unsupported('unsupported stream state variable')
    multiplier, increment = numeric(multiplier_x), numeric(increment_x)

    old_chunk, lookup = binary(append.expressions[0], '..')
    lookup = unwrap(lookup)
    if not is_reg(old_chunk, chunk_reg) or not isinstance(lookup, Expr) or lookup.kind != 'index' or len(lookup.children) != 2 or not is_reg(lookup.children[0], args[1]):
        raise Unsupported('unsupported stream output lookup')
    index_mod, plus_one = binary(lookup.children[1], '+')
    if numeric(plus_one) != 1:
        raise Unsupported('unsupported byte-table index')
    difference, byte_mod_x = binary(index_mod, '%')
    byte_modulus = numeric(byte_mod_x)
    input_byte, key_mod = binary(difference, '-')
    input_byte = unwrap(input_byte)
    if (not isinstance(input_byte, Expr) or input_byte.kind != 'index' or len(input_byte.children) != 2
            or not is_reg(input_byte.children[0], args[0]) or not is_reg(input_byte.children[1], loop_reg)):
        raise Unsupported('unsupported stream byte input')
    key_sum, key_modulus = binary(key_mod, '%')
    if numeric(key_modulus) != byte_modulus:
        raise Unsupported('unsupported stream byte modulus')
    key_state, floor_call = binary(key_sum, '+')
    floor_call = unwrap(floor_call)
    if not is_reg(key_state, state_reg) or not isinstance(floor_call, Expr) or floor_call.kind != 'call' or len(floor_call.children) != 2:
        raise Unsupported('unsupported stream floor operation')
    floor_fn = unwrap(floor_call.children[0])
    if not isinstance(floor_fn, Expr) or floor_fn.kind != 'cell' or floor_fn.value not in captures:
        raise Unsupported('unverified stream floor binding')
    dividend, divisor = binary(floor_call.children[1], '/')
    if not is_reg(dividend, state_reg):
        raise Unsupported('unsupported stream floor input')
    floor_divisor = numeric(divisor)
    if byte_modulus != 256 or floor_divisor != 256:
        raise Unsupported('unsupported stream byte arithmetic')

    chunk_check_label, chunk_check = stmt(one(body_label), 'branch')
    if len(chunk_check.expressions) != 1:
        raise Unsupported('invalid stream chunk branch')
    chunk_len, chunk_size_x = binary(chunk_check.expressions[0], '==')
    chunk_size = numeric(chunk_size_x)
    if not length_of(chunk_len, chunk_reg) or not 0 < chunk_size <= MAX_INPUT:
        raise Unsupported('unsupported stream chunk condition')
    flush_label, advance_label = two(chunk_check_label)

    def check_append(label):
        label, put = stmt(label, 'assign')
        if put.value != 1 or len(put.expressions) != 2:
            raise Unsupported('unsupported stream chunk append')
        target, value = put.expressions
        if target.kind != 'target-index' or len(target.children) != 2 or not is_reg(target.children[0], chunks_reg) or not is_reg(value, chunk_reg):
            raise Unsupported('unsupported stream chunk target')
        length, one_x = binary(target.children[1], '+')
        if not length_of(length, chunks_reg) or numeric(one_x) != 1:
            raise Unsupported('unsupported stream chunk position')
        return label

    flush_label = check_append(flush_label)
    reset_label, reset = stmt(one(flush_label), 'assign')
    if (reset.value != 1 or len(reset.expressions) != 2 or reset.expressions[0] != Expr('target-register', chunk_reg)
            or not is_empty_string(reset.expressions[1])):
        raise Unsupported('unsupported stream chunk reset')
    advance_label, advance = stmt(advance_label, 'numeric-loop-advance')
    if one(reset_label) != advance_label or advance.value != init_loop.value or one(advance_label) != check_label:
        raise Unsupported('unsupported stream loop continuation')

    end_label, end_check = stmt(end_label, 'branch')
    if len(end_check.expressions) != 1:
        raise Unsupported('invalid final stream branch')
    end_len, zero = binary(end_check.expressions[0], '>')
    if not length_of(end_len, chunk_reg) or numeric(zero) != 0:
        raise Unsupported('unsupported final stream chunk condition')
    last_flush, state_label = two(end_label)
    last_flush = check_append(last_flush)
    state_label, state_out = stmt(state_label, 'assign')
    if one(last_flush) != state_label or state_out.value != 1 or len(state_out.expressions) != 2:
        raise Unsupported('unsupported stream final state')
    target, table = state_out.expressions
    table = unwrap(table)
    if target.kind != 'target-cell' or target.value not in captures or not isinstance(table, Expr) or table.kind != 'table' or len(table.children) != 4:
        raise Unsupported('unsupported stream final state table')
    coefficients = []
    for field in table.children:
        if field.kind != 'array-field' or len(field.children) != 1:
            raise Unsupported('unsupported stream state field')
        numerator, denominator = binary(field.children[0], '%')
        if numeric(denominator) != modulus:
            raise Unsupported('unsupported stream state modulus')
        product, addend = binary(numerator, '+')
        value, factor = binary(product, '*')
        if not is_reg(value, state_reg):
            raise Unsupported('unsupported stream state formula')
        coefficients.append((numeric(factor), numeric(addend)))
    return_label, result = stmt(one(state_label), 'tail-return')
    if edges[return_label] or len(result.expressions) != 1:
        raise Unsupported('unsupported stream return')
    call = unwrap(result.expressions[0])
    if (not isinstance(call, Expr) or call.kind != 'call' or len(call.children) != 2
            or not is_reg(call.children[0], args[2]) or not is_reg(call.children[1], chunks_reg)):
        raise Unsupported('unsupported stream join')
    if used != set(blocks):
        raise Unsupported('stream graph contains unrecognized blocks')
    if not (0 < modulus <= 1_000_000 and seed < modulus and 0 < period <= 1_000_000):
        raise Unsupported('unsupported stream arithmetic range')
    if modulus * multiplier + increment + period * (period + offset) > 2**53 - 1:
        raise Unsupported('stream arithmetic is not exactly representable')
    return StreamTransform(seed, multiplier, increment, period, offset, modulus,
                           byte_modulus, floor_divisor, chunk_size, tuple(coefficients),
                           guard_cell, floor_fn.value, target.value)
