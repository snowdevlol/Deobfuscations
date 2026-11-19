"""Structural statement model for a verified Goofy VM schema.

This is analysis IR only, not executable Lua. In particular fused and cached
assignments are deliberately retained as opaque nodes until their semantics
are verified. No input code is run and no recovered file is written.
"""
from __future__ import annotations
from dataclasses import dataclass
from inspect_v13 import Unsupported
from vm_model import Expr, ExpressionModel


@dataclass(frozen=True)
class Stmt:
    kind: str
    value: object = None
    expressions: tuple = ()
    children: tuple = ()


# Semantic actions for the exact 16 fused-handler definitions verified by the
# inspector's compiler AST signature. Never enable these for an unverified VM.
VERIFIED_FUSED_HANDLERS = {
    479: ('register', 'register', 'register'),
    756: ('cell-write', 'register', 'register'),
    1907: ('register', 'register', 'register', 'effect'),
    4445: ('register', 'register'),
    5920: ('cell-new', 'register', 'cell-new'),
    7597: ('cell-new', 'cell-new'),
    8190: ('cell-write', 'register', 'register', 'register'),
    9896: ('cell-write', 'register'),
    10658: ('effect', 'effect'),
    12063: ('effect', 'register', 'effect'),
    12520: ('effect', 'effect', 'effect'),
    13933: ('register', 'cell-new', 'cell-new', 'cell-new'),
    14202: ('register', 'register', 'register', 'register'),
    14909: ('cell-write', 'cell-new', 'register', 'register'),
    15054: ('register', 'cell-new'),
    15308: ('cell-new', 'cell-new', 'cell-new', 'cell-new'),
}


class StatementModel:
    def __init__(self, expressions, *, verified_fused=False):
        if not isinstance(expressions, ExpressionModel):
            raise Unsupported('invalid expression model')
        self.expressions = expressions
        self.verified_fused = verified_fused
        self.visiting = set()

    def target(self, slot):
        m = self.expressions
        name = m.operation(slot)
        if name == 'sk':
            m.args(slot, 0)
            register, mode = m.attribute(slot, 2)
            if mode not in (0, 1):
                raise Unsupported('unsupported target mode')
            return Expr('target-cell' if mode else 'target-register', register)
        if name == 'Ro':
            obj, key = m.args(slot, 2)
            return Expr('target-index', children=(m.model(obj), m.model(key)))
        if name == 'KX':
            (key,) = m.args(slot, 1)
            return Expr('target-environment', children=(m.model(key),))
        raise Unsupported('unsupported assignment target')

    def _targets(self, slot):
        return tuple(self.target(child) for child in self.expressions.args(slot))

    def _fused(self, slot, handler):
        m = self.expressions
        actions = VERIFIED_FUSED_HANDLERS.get(handler)
        parts = m.args(slot)
        if actions is None or len(actions) != len(parts):
            raise Unsupported('unsupported fused handler')
        result = []
        for action, part in zip(actions, parts):
            opcode = m.operation(part)
            if action == 'effect':
                if opcode != 'nm':
                    raise Unsupported('unsupported fused effect')
                (expression,) = m.args(part, 1)
                result.append(Stmt('effect', expressions=(m.model(expression),)))
                continue
            if opcode not in ('LF', 'zE'):
                raise Unsupported('unsupported fused assignment')
            lhs, rhs = m.args(part, 2)
            (target,) = m.args(lhs, 1)
            (value,) = m.args(rhs, 1)
            if m.operation(target) != 'sk':
                raise Unsupported('unsupported fused target')
            register, mode = m.attribute(target, 2)
            if mode not in (0, 1):
                raise Unsupported('unsupported fused target mode')
            result.append(Stmt('fused-write', (action, register), (m.model(value),)))
        return Stmt('fused', handler, children=tuple(result))

    def statement(self, slot):
        m = self.expressions
        if slot in self.visiting:
            raise Unsupported('cyclic statement graph')
        if len(self.visiting) >= 128:
            raise Unsupported('statement depth limit exceeded')
        self.visiting.add(slot)
        try:
            name = m.operation(slot)
            if name in ('LF', 'zE'):
                lhs, rhs = m.args(slot, 2)
                targets = self._targets(lhs)
                values = m._list(rhs)
                return Stmt('assign-initialize' if name == 'LF' else 'assign',
                            expressions=targets + values, value=len(targets))
            if name == 'nm':
                (expression,) = m.args(slot, 1)
                return Stmt('effect', expressions=(m.model(expression),))
            if name == 'Ed':
                lhs, rhs = m.args(slot, 2)
                return Stmt('initialize-then-assign', expressions=(self.target(lhs), m.model(rhs)))
            if name == 'cm':
                (handler,) = m.attribute(slot, 1)
                if self.verified_fused:
                    return self._fused(slot, handler)
                children = tuple(self.statement(sub) for sub in m.args(slot))
                # Without verified handler signatures, retain it as opaque.
                return Stmt('unresolved-fused-handler', handler, children=children)
            if name == 'aC':
                operands = m.args(slot)
                metadata = m.metadata.get(slot)
                if len(operands) % 2 or not isinstance(metadata, list) or len(metadata) != len(operands) // 2 * 3:
                    raise Unsupported('unsupported assignment cache encoding')
                if any(not isinstance(x, int) or isinstance(x, bool) or x < 0 for x in metadata):
                    raise Unsupported('invalid assignment cache metadata')
                return Stmt('unresolved-cache-setup',
                            value=(tuple(operands[::2]), tuple(metadata)),
                            expressions=tuple(m.model(operands[i]) for i in range(1, len(operands), 2)))
            if name == 'QU':
                m.args(slot, 0)
                return Stmt('unresolved-cached-assignment', slot)
            if name == 'dU':
                m.args(slot, 0)
                return Stmt('jump')
            if name == 'op':
                (condition,) = m.args(slot, 1)
                return Stmt('branch', expressions=(m.model(condition),))
            if name == 'ng':
                (values,) = m.args(slot, 1)
                return Stmt('return', expressions=m._list(values))
            if name == 'ST':
                (call,) = m.args(slot, 1)
                result = m.model(call)
                if result.kind not in ('call', 'method-call'):
                    raise Unsupported('unsupported tail call expression')
                return Stmt('tail-return', expressions=(result,))
            if name == 'IA':
                args = m.args(slot, 3)
                (loop_id,) = m.attribute(slot, 1)
                return Stmt('numeric-loop-init', loop_id, tuple(m.model(x) for x in args))
            if name == 'rS':
                (target,) = m.args(slot, 1)
                (loop_id,) = m.attribute(slot, 1)
                return Stmt('numeric-loop-check', loop_id, (self.target(target),))
            if name == 'xi':
                m.args(slot, 0)
                (loop_id,) = m.attribute(slot, 1)
                return Stmt('numeric-loop-advance', loop_id)
            if name == 'Yd':
                (values,) = m.args(slot, 1)
                (loop_id,) = m.attribute(slot, 1)
                return Stmt('generic-loop-init', loop_id, m._list(values))
            if name == 'fu':
                (targets,) = m.args(slot, 1)
                (loop_id,) = m.attribute(slot, 1)
                return Stmt('generic-loop-check', loop_id, self._targets(targets))
            raise Unsupported('unsupported VM statement kind')
        finally:
            self.visiting.remove(slot)
