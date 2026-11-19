"""Conservative control-flow analysis for the experimental VM IR.

The result is an analysis graph, not Lua. In particular, no simplification or
assumption about environment, closures, constants or effects is performed.
Only a verified compiler can justify interpreting branch successor order.
The nested structurer rejects cycles; the flat CFG retains them. Unsupported
VM loop instructions and unverified cache state fail closed. Neither proves
termination.
"""
from dataclasses import dataclass
from inspect_v13 import MAX_VALUES, Unsupported
from vm_model import ExpressionModel
from vm_statements import StatementModel, Stmt
from vm_cache import resolve_caches

MAX_DEPTH = 128
MAX_BLOCKS = 10_000


@dataclass(frozen=True)
class StructuredBlock:
    statement: Stmt
    # For branches, first is the true edge and second is the false edge.
    successors: tuple


@dataclass(frozen=True)
class FlatBlock:
    statement: Stmt
    # IDs are retained so cycles and shared paths can be represented.
    successors: tuple


def build_graph(root, prototype_id, expressions, *, verified_compiler=False, verified_cache=False):
    """Validate reachable CFG edges without traversing or executing Lua.

    Unlike structure_acyclic, this representation allows cycles. It validates
    only the same limited instruction shapes; it does not prove termination or
    the semantic correctness of any expression or runtime assumptions.
    """
    if type(verified_cache) is not bool:
        raise Unsupported('invalid cache verification flag')
    if verified_compiler is not True:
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
    def valid_label(label):
        return type(label) is int and 1 <= label <= 2**53 - 1 and label in blocks
    if not valid_label(entry):
        raise Unsupported('invalid structured graph entry')
    builder = StatementModel(expressions, verified_fused=True)
    cache_resolved = {}
    if verified_cache:
        # The caller must prove cache state is not changed by external debug or
        # instrumentation and that the compiler has the audited semantics.
        cache_resolved, _ = resolve_caches({b's': {prototype_id: prototype}, b'h': transitions},
                                           expressions, verified_fused=True)
    result, pending = {}, [entry]
    while pending:
        label = pending.pop()
        if label in result:
            continue
        if len(result) >= min(MAX_VALUES, MAX_BLOCKS):
            raise Unsupported('structured graph work limit exceeded')
        block = blocks[label]
        if (not isinstance(block, list) or len(block) != 4
                or any(type(value) is not int for value in block)):
            raise Unsupported('invalid structured graph block')
        node, mode, direct, _ = block
        statement = builder.statement(node)
        if verified_cache and statement.kind == 'unresolved-cache-setup':
            # The setup installs compiled expression closures, not their
            # evaluated values. Its private cache is represented by dataflow.
            statement = Stmt('cache-setup')
        elif verified_cache and statement.kind == 'unresolved-cached-assignment':
            statement = cache_resolved.get((prototype_id, label))
            if statement is None:
                raise Unsupported('cache assignment is not uniquely defined on all paths')
        if mode == 27:
            next_labels = [direct]
        elif mode == 189:
            next_labels = transitions.get(node)
            if not isinstance(next_labels, list):
                raise Unsupported('invalid structured graph successors')
        else:
            raise Unsupported('unknown structured graph block mode')
        if any(not valid_label(target) for target in next_labels):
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
        elif statement.kind in ('assign', 'assign-initialize', 'initialize-then-assign', 'effect', 'fused', 'cache-setup', 'cached-assignment'):
            if mode != 27 or len(next_labels) != 1:
                raise Unsupported('invalid statement graph edge')
        else:
            raise Unsupported('control-flow statement is not supported')
        result[label] = FlatBlock(statement, tuple(next_labels))
        pending.extend(x for x in next_labels if x not in result)
    return entry, result


def structure_acyclic(root, prototype_id, expressions, *, verified_compiler=False, verified_cache=False):
    """Return a DAG of ordered statements, rejecting cycles and deep paths."""
    entry, flat = build_graph(root, prototype_id, expressions, verified_compiler=verified_compiler, verified_cache=verified_cache)
    done, active = {}, set()

    def visit(label):
        if label in done:
            return done[label]
        if label in active:
            raise Unsupported('cyclic control flow is not structured yet')
        if len(active) >= MAX_DEPTH:
            raise Unsupported('structured graph work limit exceeded')
        active.add(label)
        try:
            block = flat[label]
            result = StructuredBlock(block.statement, tuple(visit(target) for target in block.successors))
            done[label] = result
            return result
        finally:
            active.remove(label)
    return visit(entry)
