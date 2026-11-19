"""Conservative acyclic control-flow structuring for the experimental VM IR.

The result is an analysis graph, not Lua. In particular, no simplification or
assumption about environment, closures, constants or effects is performed.
Only a verified compiler can justify interpreting branch successor order.
Unsupported loops, cache instructions and non-terminating paths fail closed.
"""
from dataclasses import dataclass
from inspect_v13 import MAX_VALUES, Unsupported
from vm_model import ExpressionModel
from vm_statements import StatementModel, Stmt

MAX_DEPTH = 128
MAX_BLOCKS = 10_000


@dataclass(frozen=True)
class StructuredBlock:
    statement: Stmt
    # For branches, first is the true edge and second is the false edge.
    successors: tuple


def structure_acyclic(root, prototype_id, expressions, *, verified_compiler=False):
    """Return a DAG of statements and ordered successors; reject cycles.

    Shared tails remain shared, so this function does not duplicate a join or
    accidentally imply that a block is executed more than once per path. A
    future source generator must preserve that property and separately prove
    all expression, assignment, closure and environment semantics.
    """
    if not verified_compiler:
        raise Unsupported('compiler semantics have not been verified')
    if not isinstance(root, dict) or not isinstance(expressions, ExpressionModel):
        raise Unsupported('invalid structured graph input')
    prototypes, transitions = root.get(b's'), root.get(b'h')
    if not isinstance(prototypes, dict) or not isinstance(transitions, dict):
        raise Unsupported('invalid structured graph tables')
    if type(prototype_id) is not int:
        raise Unsupported('invalid structured graph prototype ID')
    prototype = prototypes.get(prototype_id)
    if not isinstance(prototype, dict) or not isinstance(prototype.get(b'G'), dict):
        raise Unsupported('invalid structured graph prototype')
    native = prototype.get(b'H')
    if native is not None and native is not False:
        raise Unsupported('native prototype is unsupported')
    blocks = prototype[b'G']
    if not 0 < len(blocks) <= MAX_BLOCKS:
        raise Unsupported('structured graph size limit exceeded')
    entry = prototype.get(b'n')
    if type(entry) is not int or entry not in blocks:
        raise Unsupported('invalid structured graph entry')
    builder = StatementModel(expressions, verified_fused=True)
    done = {}
    active = set()

    def visit(label):
        if label in done:
            return done[label]
        if label in active:
            raise Unsupported('cyclic control flow is not structured yet')
        if len(active) >= MAX_DEPTH or len(done) + len(active) >= min(MAX_VALUES, MAX_BLOCKS):
            raise Unsupported('structured graph work limit exceeded')
        block = blocks.get(label)
        if (not isinstance(block, list) or len(block) != 4
                or any(type(value) is not int for value in block)):
            raise Unsupported('invalid structured graph block')
        node, mode, direct, _ = block
        statement = builder.statement(node)
        if mode == 27:
            next_labels = [direct]
        elif mode == 189:
            next_labels = transitions.get(node)
            if not isinstance(next_labels, list):
                raise Unsupported('invalid structured graph successors')
        else:
            raise Unsupported('unknown structured graph block mode')
        if any(type(target) is not int or target == 0 or target not in blocks for target in next_labels):
            raise Unsupported('unsupported structured graph exit')
        if statement.kind == 'branch':
            if mode != 189 or len(next_labels) != 2:
                raise Unsupported('invalid conditional graph edges')
        elif statement.kind in ('return', 'tail-return'):
            if mode != 189 or next_labels:
                raise Unsupported('invalid return graph edges')
        elif statement.kind == 'jump':
            if mode != 189 or len(next_labels) != 1:
                raise Unsupported('invalid jump graph edge')
        elif statement.kind in ('assign', 'assign-initialize', 'initialize-then-assign', 'effect', 'fused'):
            if mode != 27 or len(next_labels) != 1:
                raise Unsupported('invalid statement graph edge')
        else:
            raise Unsupported('control-flow statement is not supported')
        active.add(label)
        try:
            result = StructuredBlock(statement, tuple(visit(target) for target in next_labels))
            done[label] = result
            return result
        finally:
            active.remove(label)

    return visit(entry)
