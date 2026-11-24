# SPDX-License-Identifier: AGPL-3.0-only
"""Heuristically infer the original 2.7 VM serializer profile from a Lua AST.

Not a verifier: all results are candidates and can be forged by arbitrary Lua.
The matcher does not evaluate input or claim handler/source equivalence.
"""
from __future__ import annotations

from image import InvalidImage, parse_source, candidate_literal
from luastdeob import ast_nodes as A


def unparen(n):
    while isinstance(n, A.Paren):
        n = n.inner
    return n


def name(n, text=None):
    n = unparen(n)
    return isinstance(n, A.Name) and (text is None or n.name == text)


def number(n, value=None):
    n = unparen(n)
    return isinstance(n, A.Number) and type(n.value) is int and (value is None or n.value == value)


def call(n, fn=None, argc=None):
    n = unparen(n)
    return isinstance(n, A.Call) and name(n.func, fn) and (argc is None or len(n.args) == argc)


def local_value(s):
    if isinstance(s, A.LocalAssign) and len(s.names) == len(s.values) == 1:
        return s.names[0], s.values[0]
    return None, None


def assignment(s):
    if isinstance(s, A.Assign) and len(s.targets) == len(s.values) == 1:
        return s.targets[0], s.values[0]
    return None, None


def index(n, obj, key=None):
    n = unparen(n)
    return (isinstance(n, A.Index) and name(n.obj, obj) and
            (key is None or number(n.key, key)))


def function_decls(stmts):
    return [(i, s.target.name, s.func) for i, s in enumerate(stmts)
            if isinstance(s, A.FunctionStat) and s.is_local and isinstance(s.target, A.Name)]


def find_reader(stmts):
    """Recognize the byte and word reader skeletons and their shared XOR key."""
    found = []
    declarations = function_decls(stmts)
    for i, nm, fn in declarations:
        if fn.params or fn.is_vararg or len(fn.body.stmts) != 3:
            continue
        var, v = local_value(fn.body.stmts[0])
        if not (var and call(v, argc=2) and call(v.args[0], argc=3) and number(v.args[1])
                and 0 <= v.args[1].value <= 255 and name(v.args[0].args[0])):
            continue
        target, increment = assignment(fn.body.stmts[1])
        ret = fn.body.stmts[2]
        if not (name(target) and isinstance(increment, A.BinOp) and increment.op == '+'
                and name(increment.left, target.name) and number(increment.right, 1)
                and isinstance(ret, A.Return) and len(ret.values) == 1 and name(ret.values[0], var)):
            continue
        bytefunc, xor, imagevar, key = v.args[0].func.name, v.func.name, v.args[0].args[0].name, v.args[1].value
        for j, wordname, word in declarations:
            if j >= i or word.params or len(word.body.stmts) != 7:
                continue
            first = word.body.stmts[0]
            if not (isinstance(first, A.LocalAssign) and len(first.names) == 4 and len(first.values) == 1
                    and call(first.values[0], bytefunc, 3) and name(first.values[0].args[0], imagevar)):
                continue
            valid = True
            for stmt, varname in zip(word.body.stmts[1:5], first.names):
                t, v2 = assignment(stmt)
                if not (name(t, varname) and call(v2, xor, 2) and name(v2.args[0], varname) and number(v2.args[1], key)):
                    valid = False
            nums = {n.value for n in A.walk(word.body.stmts[-1]) if isinstance(n, A.Number)}
            if valid and {16777216, 65536, 256}.issubset(nums):
                found.append((i, nm, wordname, xor, key, imagevar))
    if len(found) != 1:
        raise InvalidImage('expected one byte/word reader candidate')
    return found[0]


def find_functions(stmts, before):
    found = []
    for i, nm, fn in function_decls(stmts):
        if i <= before or fn.params or fn.is_vararg:
            continue
        body = fn.body.stmts
        if len(body) < 5:
            continue
        parts = [local_value(x) for x in body[:4]]
        table = parts[3][1]
        if not (all(k for k, _ in parts) and all(isinstance(v, A.Table) for _, v in parts[:3])
                and isinstance(table, A.Table) and not table.hash_items and len(table.array_items) == 5
                and name(table.array_items[0], parts[0][0]) and isinstance(table.array_items[1], A.Nil)
                and name(table.array_items[2], parts[1][0]) and isinstance(table.array_items[3], A.Nil)
                and name(table.array_items[4], parts[2][0])):
            continue
        ret = body[-1]
        if isinstance(ret, A.Return) and len(ret.values) == 1 and name(ret.values[0], parts[3][0]):
            found.append((i, nm, fn, tuple(k for k, _ in parts)))
    if len(found) != 1:
        raise InvalidImage('expected one deserializer candidate')
    return found[0]


def classify_type_loop(loop, byte_name, float_name, string_name):
    body = loop.body.stmts
    if len(body) != 4:
        return None
    tag, value = local_value(body[0])
    if not tag or not call(value, byte_name, 0) or not isinstance(body[1], A.LocalAssign) or not isinstance(body[2], A.If):
        return None
    conditional = body[2]
    if conditional.orelse is not None or len(conditional.branches) != 3:
        return None
    tags = {}
    for cond, branch in conditional.branches:
        cond = unparen(cond)
        if not (isinstance(cond, A.BinOp) and cond.op == '==' and name(cond.left, tag) and number(cond.right)
                and 0 <= cond.right.value <= 3 and len(branch.stmts) == 1):
            return None
        target, value = assignment(branch.stmts[0])
        value = unparen(value)
        if not name(target):
            return None
        if (isinstance(value, A.BinOp) and value.op == '~=' and call(value.left, byte_name, 0)
                and number(value.right, 0)):
            kind = 1
        elif call(value, float_name, 0):
            kind = 2
        elif call(value, string_name, 0):
            kind = 3
        else:
            return None
        if kind in tags:
            return None
        tags[kind] = cond.right.value
    if len(set(tags.values())) != 3:
        return None
    missing = (set(range(4)) - set(tags.values())).pop()
    return [missing, tags[1], tags[2], tags[3]]


def infer_profile(source: bytes):
    block = parse_source(source)
    candidate_imagevar, _ = candidate_literal(block)
    stmts = block.stmts
    reader_index, byte_name, word_name, xor_name, key, imagevar = find_reader(stmts)
    try:
        des_index, des_name, des, (instrs, functions, lines, chunk) = find_functions(stmts, reader_index)
    except InvalidImage as exc:
        if str(exc) != 'expected one deserializer candidate':
            raise
        # Separate, inspection-only wire format. Source generation explicitly
        # refuses this profile until its wrapper/handlers are verified.
        from descriptor_inspection import infer_descriptor_profile
        return infer_descriptor_profile(source)
    # A name match is only a heuristic; shadowing or later writes can invalidate it.
    if imagevar != candidate_imagevar:
        raise InvalidImage('reader not connected to the image candidate')
    floats, strings = [], []
    for i, nm, fn in function_decls(stmts):
        if not reader_index < i < des_index:
            continue
        nums = {n.value for n in A.walk(fn.body) if isinstance(n, A.Number)}
        if not fn.params and {1023, 2047, 52}.issubset(nums):
            floats.append(nm)
        elif len(fn.params) == 1 and any(isinstance(n, A.Call) and call(n, xor_name, 2) and number(n.args[1], key) for n in A.walk(fn.body)):
            strings.append(nm)
    if len(floats) != 1 or len(strings) != 1:
        raise InvalidImage('ambiguous float or string reader')
    float_name, string_name = floats[0], strings[0]
    steps, mapping, keys = [], None, None
    body = des.body.stmts
    i = 4
    while i < len(body) - 1:
        st = body[i]
        target, val = assignment(st)
        if index(target, chunk, 4) and call(val, byte_name, 0):
            steps.append('ParameterCount'); i += 1; continue
        # Constants are emitted as count, table, loop, and Chunk[2] assignment.
        if i + 3 < len(body) - 1:
            count_name, count_val = local_value(st)
            const_name, const_val = local_value(body[i + 1])
            loop = body[i + 2]
            t, v = assignment(body[i + 3])
            if (count_name and call(count_val, word_name, 0) and const_name and isinstance(const_val, A.Table)
                    and isinstance(loop, A.NumericFor) and name(loop.stop, count_name)
                    and index(t, chunk, 2) and name(v, const_name)):
                mapping = classify_type_loop(loop, byte_name, float_name, string_name)
                if mapping is None:
                    raise InvalidImage('unrecognized constant tag branches')
                steps.append('Constants'); i += 4; continue
        if isinstance(st, A.NumericFor) and call(st.stop, word_name, 0):
            loop_body = st.body.stmts
            if len(loop_body) == 1:
                t, v = assignment(loop_body[0])
                if index(t, functions) and call(v, des_name, 0):
                    steps.append('Functions'); i += 1; continue
                if index(t, lines) and call(v, word_name, 0):
                    steps.append('LineInfo'); i += 1; continue
            if len(loop_body) >= 4:
                name1, d1 = local_value(loop_body[0]); name2, d2 = local_value(loop_body[1])
                if (name1 and name2 and call(d1, xor_name, 2) and call(d2, xor_name, 2)
                        and call(d1.args[0], word_name, 0) and call(d2.args[0], word_name, 0)
                        and number(d1.args[1]) and number(d2.args[1])
                        and all(0 <= d.args[1].value <= 255 for d in (d1, d2))):
                    keys = (d1.args[1].value, d2.args[1].value)
                    steps.append('Instructions'); i += 1; continue
        raise InvalidImage('unsupported deserializer statement')
    if len(steps) != len(set(steps)) or set(steps) - {'ParameterCount','Constants','Instructions','Functions','LineInfo'} or not {'ParameterCount','Constants','Instructions','Functions'}.issubset(steps) or mapping is None or keys is None:
        raise InvalidImage('missing or duplicate deserializer steps')
    preserve = 'LineInfo' in steps
    if not preserve:
        steps.append('LineInfo')  # omitted from the stream when disabled
    steps.append('StringTable')  # always a no-op in this upstream serializer
    return {'primary_xor_key': key, 'instruction_xor_key1': keys[0], 'instruction_xor_key2': keys[1],
            'chunk_steps': steps, 'constant_mapping': mapping, 'preserve_line_info': preserve}
