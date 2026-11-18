"""Conservative names inferred from the emitted Level 1 AST, not original names.

Only unique local bindings with one non-nil write are named from directly
visible globals, fields, or GetService's literal argument. This pass does not
change expressions, eliminate reads, or infer a runtime object's identity.
"""
from __future__ import annotations

from . import ast_nodes as A
from .printer import is_ident


def _lower_first(value):
    if not value or not value.isascii() or not is_ident(value):
        return None
    return value[0].lower() + value[1:]


def _field(node):
    if not isinstance(node, A.String):
        return None
    try:
        return _lower_first(node.value.decode('ascii'))
    except UnicodeDecodeError:
        return None


def _preferred(expr, locals_, known):
    if isinstance(expr, A.Paren):
        return _preferred(expr.inner, locals_, known)
    if isinstance(expr, A.Name):
        if expr.name in locals_:
            return known.get(expr.name)
        name = _lower_first(expr.name)
        return name + 'Ref' if name else None
    if isinstance(expr, A.Index):
        name = _field(expr.key)
        if name:
            # A global property capture differs from a local object's field.
            if isinstance(expr.obj, A.Name) and expr.obj.name not in locals_:
                return name + 'Ref'
            return name
    if (isinstance(expr, A.MethodCall) and expr.method == 'GetService'
            and len(expr.args) == 1):
        name = _field(expr.args[0])
        if name:
            return name + 'Service'
    return None


def infer_local_names(tree, original_tree):
    """Map emitted unique locals to collision-free descriptive alternatives.

    Nil initialization before a value is ignored, but later reassignment,
    ambiguous multi-return assignment, repeated writes, and unknown expressions
    all prevent naming based on an earlier value. Names are labels derived from
    syntax, not proof of original identifiers or of the runtime value/type.
    """
    declarations = [n for n in A.walk(tree) if isinstance(n, A.LocalAssign)]
    names = [name for node in declarations for name in node.names]
    locals_ = set(names)
    if len(names) != len(locals_):
        return {}
    writes = {name: [] for name in names}
    unknown = object()

    def record(targets, values):
        if not values:
            vals = [A.Nil()] * len(targets)
        elif len(targets) == len(values):
            vals = values
        else:
            vals = [unknown] * len(targets)
        for target, value in zip(targets, vals):
            if isinstance(target, A.Name) and target.name in writes:
                writes[target.name].append(value)

    # Walk in program order; the emitter contains only locals, assignments,
    # calls, and lexical do-blocks, so preorder is statement execution order.
    for node in A.walk(tree):
        if isinstance(node, A.LocalAssign):
            record([A.Name(name) for name in node.names], node.values)
        elif isinstance(node, A.Assign):
            record(node.targets, node.values)

    candidates = {}
    for name, values in writes.items():
        non_nil = [v for v in values if not isinstance(v, A.Nil)]
        if len(non_nil) == 1 and non_nil[0] is not unknown and values[-1] is non_nil[0]:
            candidates[name] = non_nil[0]

    known = {}
    for _ in range(len(candidates) + 1):
        changed = False
        for name, expr in candidates.items():
            if name not in known:
                preferred = _preferred(expr, locals_, known)
                if preferred and is_ident(preferred):
                    known[name] = preferred
                    changed = True
        if not changed:
            break

    used = set(locals_)
    for root in (tree, original_tree):
        for node in A.walk(root):
            if isinstance(node, A.Name):
                used.add(node.name)
            elif isinstance(node, A.LocalAssign):
                used.update(node.names)
            elif isinstance(node, A.Function):
                used.update(node.params)
            elif isinstance(node, A.NumericFor):
                used.add(node.var)
            elif isinstance(node, A.GenericFor):
                used.update(node.names)

    result = {}
    # Declaration order makes suffixes stable and avoids global/binding capture.
    for name in names:
        preferred = known.get(name)
        if preferred:
            candidate, index = preferred, 2
            while candidate in used or not is_ident(candidate):
                candidate = preferred + str(index)
                index += 1
            result[name] = candidate
            used.add(candidate)
    return result
