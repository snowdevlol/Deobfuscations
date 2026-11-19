"""Conservative symbolic scan for a straight-line bootstrap return.

This never executes Lua or simulates the environment. Results are candidate
closure IDs only: external environment/debug effects are not proven absent.
"""
from inspect_v13 import MAX_VALUES, Unsupported
from vm_cache import resolve_caches
from vm_model import ExpressionModel, Expr
from vm_statements import StatementModel


def find_return_candidates(root, expressions, *, verified_fused=False, isolated_registers=False):
    # Optional conditional analysis: only valid if the caller has independently
    # established that calls/metamethods/debug hooks cannot access this frame's
    # ordinary register table. Closure cells are *not* tracked. This is not
    # established for the external sample and is never a production guarantee.
    if type(isolated_registers) is not bool:
        raise Unsupported('invalid isolated-register assumption')
    if not isinstance(expressions, ExpressionModel) or not isinstance(root, dict):
        raise Unsupported('invalid bootstrap entry input')
    prototypes = root.get(b's')
    entry = root.get(b'v')
    if not isinstance(prototypes, dict) or entry not in prototypes:
        raise Unsupported('bootstrap entry prototype is missing')
    prototype = prototypes[entry]
    if not isinstance(prototype, dict) or not isinstance(prototype.get(b'G'), dict):
        raise Unsupported('unsupported bootstrap entry prototype')
    if prototype.get(b'X') != []:
        raise Unsupported('bootstrap entry has parameters')
    blocks, transitions = prototype[b'G'], root.get(b'h')
    if not isinstance(transitions, dict):
        raise Unsupported('bootstrap transitions are missing')
    resolved, _ = resolve_caches({b's': {entry: prototype}, b'h': transitions},
                                  expressions, verified_fused=verified_fused)
    model = StatementModel(expressions, verified_fused=verified_fused)
    registers = {}
    label = prototype.get(b'n')
    seen = set()

    def invalidate_on_effect():
        if not isolated_registers:
            registers.clear()

    def possible_effect(expr):
        if not isinstance(expr, Expr):
            return True
        if expr.kind in ('call', 'method-call', 'environment-index', 'index', 'binary', 'unary'):
            return True
        return any(possible_effect(child) for child in expr.children)

    def value(expr):
        if expr.kind == 'closure':
            if expr.value not in prototypes:
                raise Unsupported('bootstrap closure prototype is missing')
            return expr.value
        if expr.kind == 'register':
            return registers.get(expr.value)
        if expr.kind == 'single-value':
            return value(expr.children[0])
        return None

    def apply(stmt):
        if stmt.kind == 'fused':
            for child in stmt.children:
                apply(child)
        elif stmt.kind in ('assign', 'assign-initialize'):
            targets = stmt.expressions[:stmt.value]
            values = stmt.expressions[stmt.value:]
            if any(possible_effect(v) for v in values) or any(t.kind not in ('target-register', 'target-cell') for t in targets):
                invalidate_on_effect()
            interpreted = [value(v) for v in values] if len(targets) == len(values) else []
            for i, target in enumerate(targets):
                if target.kind == 'target-register':
                    candidate = interpreted[i] if interpreted else None
                    if candidate is None:
                        registers.pop(target.value, None)
                    else:
                        registers[target.value] = candidate
        elif stmt.kind == 'fused-write':
            action, reg = stmt.value
            (expression,) = stmt.expressions
            if possible_effect(expression):
                invalidate_on_effect()
            if action == 'register':
                candidate = value(expression)
                if candidate is None:
                    registers.pop(reg, None)
                else:
                    registers[reg] = candidate
        elif stmt.kind == 'cached-assignment':
            (mode, register), (expression,) = stmt.value, stmt.expressions
            if possible_effect(expression):
                invalidate_on_effect()
            if mode == 0:
                candidate = value(expression)
                if candidate is None:
                    registers.pop(register, None)
                else:
                    registers[register] = candidate
        elif stmt.kind == 'effect':
            invalidate_on_effect()
        elif stmt.kind == 'unresolved-cache-setup':
            # Cache setup may evaluate arbitrary expressions. Do not retain
            # closure candidates across a potentially effectful setup.
            if any(possible_effect(v) for v in stmt.expressions):
                invalidate_on_effect()
        elif stmt.kind != 'jump':
            raise Unsupported('bootstrap entry needs a branch or unsupported effect')

    while True:
        if label in seen or label not in blocks or len(seen) >= MAX_VALUES:
            raise Unsupported('bootstrap entry is not a supported straight-line path')
        seen.add(label)
        block = blocks[label]
        if not isinstance(block, list) or len(block) != 4:
            raise Unsupported('invalid bootstrap entry block')
        node, kind, direct, _ = block
        statement = model.statement(node)
        if statement.kind == 'unresolved-cached-assignment':
            statement = resolved.get((entry, label))
            if statement is None:
                raise Unsupported('bootstrap entry has an unresolved cache')
        if statement.kind == 'return':
            candidates = []
            for expression in statement.expressions:
                # An earlier returned call/index/operator may alter captured
                # registers before a later return expression is evaluated.
                if possible_effect(expression):
                    invalidate_on_effect()
                candidates.append(value(expression))
            return tuple(candidates)
        apply(statement)
        if kind == 27:
            label = direct
        elif kind == 189 and statement.kind == 'jump':
            next_labels = transitions.get(node)
            if not isinstance(next_labels, list) or len(next_labels) != 1:
                raise Unsupported('bootstrap entry jump is ambiguous')
            label = next_labels[0]
        else:
            raise Unsupported('bootstrap entry path is not statically straight-line')
