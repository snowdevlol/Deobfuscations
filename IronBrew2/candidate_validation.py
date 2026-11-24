# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded structural checks only, not a VM-equivalence verifier."""
from dataclasses import fields
from image import A, InvalidImage, parse_source

MAX_NODES = 500_000


def validate_source_structure(source):
    tree = parse_source(source.encode('utf-8'))
    stack = [(tree, 0)]
    nodes = breaks = loops = 0
    while stack:
        value, loop_depth = stack.pop()
        if isinstance(value, (list, tuple)):
            stack.extend((item, loop_depth) for item in value)
            continue
        if not isinstance(value, A.Node):
            continue
        nodes += 1
        if nodes > MAX_NODES:
            raise InvalidImage('source validation node limit exceeded')
        if isinstance(value, A.Break):
            breaks += 1
            if not loop_depth:
                raise InvalidImage('break outside an enclosing loop')
        if isinstance(value, (A.While, A.Repeat, A.NumericFor, A.GenericFor)):
            loops += 1
        for field in fields(value):
            if field.name == 'line':
                continue
            depth = loop_depth
            if isinstance(value, A.Function):
                depth = 0
            elif isinstance(value, (A.While, A.Repeat, A.NumericFor, A.GenericFor)) and field.name == 'body':
                depth += 1
            stack.append((getattr(value, field.name), depth))
    return {'status': 'partially-verified-structure', 'lua_subset_parse': 'passed',
            'break_targets': 'lexically nested loops only', 'loops': loops, 'breaks': breaks,
            'limitations': 'not VM equivalence, operand validation, termination or side-effect proof'}
