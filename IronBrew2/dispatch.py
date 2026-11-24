# SPDX-License-Identifier: AGPL-3.0-only
"""Report possible VM handler ASTs by resolving only numeric dispatch predicates.

This is not semantic devirtualization: the handler bodies are left intact,
including jumps, side effects, superoperators, and nested conditionals. The
chosen image words may be data rather than executed opcodes.
"""
from __future__ import annotations

import base64
import dataclasses

from image import A, InvalidImage, parse_source
from profile_inference import assignment, index, name, number, unparen

MAX_HANDLERS = 256
MAX_NODES = 200_000


def find_dispatch(block):
    candidates = []
    for node in A.walk(block):
        if not isinstance(node, A.While) or not isinstance(unparen(node.cond), A.TrueLit) or len(node.body.stmts) != 4:
            continue
        first, second, dispatch, last = node.body.stmts
        inst, fetch = assignment(first)
        enum, opfetch = assignment(second)
        pc, advance = assignment(last)
        if not (name(inst) and isinstance(fetch, A.Index) and name(fetch.obj) and name(fetch.key)
                and name(enum) and index(opfetch, inst.name, 1) and name(pc, fetch.key.name)
                and isinstance(advance, A.BinOp) and advance.op == '+' and name(advance.left, pc.name)
                and number(advance.right, 1) and isinstance(dispatch, A.If)):
            continue
        candidates.append((enum.name, dispatch))
    if len(candidates) != 1:
        raise InvalidImage('expected one VM dispatch loop candidate')
    return candidates[0]


def comparison(cond, enum, opcode):
    cond = unparen(cond)
    if not (isinstance(cond, A.BinOp) and cond.op in ('==', '>', '<=', '<', '>=', '~=')
            and name(cond.left, enum) and number(cond.right)):
        return None
    val = cond.right.value
    return {'==': opcode == val, '>': opcode > val, '<=': opcode <= val,
            '<': opcode < val, '>=': opcode >= val, '~=': opcode != val}[cond.op]


def select_handler(dispatch, enum, opcode):
    if type(opcode) is not int or not 0 <= opcode <= 2047:
        raise InvalidImage('invalid virtual opcode')
    selected = A.Block([dispatch])
    depth = 0
    while len(selected.stmts) == 1 and isinstance(selected.stmts[0], A.If):
        test = selected.stmts[0]
        # Never evaluate arbitrary expressions. If any condition is not a simple
        # enum-versus-literal comparison, retain the full conditional as handler.
        results = [comparison(c, enum, opcode) for c, _ in test.branches]
        if not results or any(r is None for r in results) or test.orelse is None:
            break
        selected = next((branch for result, (_, branch) in zip(results, test.branches) if result), test.orelse)
        depth += 1
        if depth > 64:
            raise InvalidImage('dispatch nesting exceeds limit')
    if depth == 0:
        raise InvalidImage('unsupported dispatch predicates')
    return selected


def ast_data(value, budget):
    if isinstance(value, A.Node):
        budget[0] += 1
        if budget[0] > MAX_NODES:
            raise InvalidImage('handler AST node limit exceeded')
        result = {'node': type(value).__name__}
        for field in dataclasses.fields(value):
            # Original source locations are not meaningful after AST selection.
            if field.name != 'line':
                result[field.name] = ast_data(getattr(value, field.name), budget)
        return result
    if isinstance(value, bytes):
        return {'bytes_base64': base64.b64encode(value).decode('ascii')}
    if isinstance(value, (list, tuple)):
        return [ast_data(v, budget) for v in value]
    return value


def handler_candidates(source, opcodes):
    opcodes = sorted(set(opcodes))
    if len(opcodes) > MAX_HANDLERS:
        raise InvalidImage('too many distinct virtual opcode candidates')
    enum, dispatch = find_dispatch(parse_source(source))
    budget = [0]
    return {str(op): ast_data(select_handler(dispatch, enum, op), budget) for op in opcodes}


def prototype_opcodes(chunk):
    result = set()
    stack = [chunk]
    while stack:
        current = stack.pop()
        result.update(ins['virtual_opcode'] for ins in current['instructions'] if 'virtual_opcode' in ins)
        stack.extend(current['functions'])
    return result
