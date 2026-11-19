"""Bounded, fail-closed unrolling of a narrow Luast 1.1.3 dispatcher.

The input is parsed, never executed. Only numeric, side-effect-free dispatch
conditions are evaluated. The table is replaced by captured values, preserving
all global/property reads in their original order; shuffle operations are
replayed on symbolic values, without executing the input.
"""
from __future__ import annotations

import copy
import math
from dataclasses import fields

from . import ast_nodes as A
from .printer import to_source
from .level1_names import infer_local_names


class _CannotLift(Exception):
    pass


_ALLOW_POOL_FUNCTIONS = False


def _number(n):
    if not isinstance(n, A.Number):
        raise _CannotLift()
    try:
        v = float(n.value)
    except (OverflowError, ValueError):
        raise _CannotLift() from None
    if not math.isfinite(v):
        raise _CannotLift()
    return v


def _pool_index(node, aliases, size):
    if not (isinstance(node, A.Index) and isinstance(node.obj, A.Name)
            and node.obj.name in aliases):
        raise _CannotLift()
    v = _number(node.key)
    if v != int(v) or not 1 <= v <= size:
        raise _CannotLift()
    return int(v) - 1


def _numeric(node, state_name, state_value, aliases, pool):
    if isinstance(node, A.Number):
        return _number(node)
    if isinstance(node, A.Paren):
        return _numeric(node.inner, state_name, state_value, aliases, pool)
    if isinstance(node, A.Name) and node.name == state_name:
        return state_value
    if isinstance(node, A.Index):
        v = pool[_pool_index(node, aliases, len(pool))]
        if isinstance(v, A.Number):
            return _number(v)
        # A syntactic negative numeric literal has no user-observable effects.
        # Never evaluate arbitrary pool expressions as dispatcher constants.
        if isinstance(v, A.UnOp) and v.op == '-' and isinstance(v.operand, A.Number):
            return -_number(v.operand)
        raise _CannotLift()
    if isinstance(node, A.UnOp) and node.op == '-':
        v = _numeric(node.operand, state_name, state_value, aliases, pool)
        if isinstance(v, bool):
            raise _CannotLift()
        return -v
    if isinstance(node, A.BinOp):
        a = _numeric(node.left, state_name, state_value, aliases, pool)
        b = _numeric(node.right, state_name, state_value, aliases, pool)
        if isinstance(a, bool) or isinstance(b, bool):
            raise _CannotLift()
        try:
            if node.op == '+': v = a + b
            elif node.op == '-': v = a - b
            elif node.op == '*': v = a * b
            elif node.op == '/': v = a / b
            elif node.op == '%':
                # Restrict modulo to small exact integers: floating remainder
                # implementations differ at rounding boundaries across runtimes.
                if not a.is_integer() or not b.is_integer() or max(abs(a), abs(b)) > 2**31:
                    raise _CannotLift()
                v = float(int(a) % int(b))
            elif node.op == '<': return a < b
            elif node.op == '<=': return a <= b
            elif node.op == '>': return a > b
            elif node.op == '>=': return a >= b
            elif node.op == '==': return a == b
            elif node.op == '~=': return a != b
            else: raise _CannotLift()
        except (ArithmeticError, ValueError):
            raise _CannotLift() from None
        if not math.isfinite(v):
            raise _CannotLift()
        return v
    raise _CannotLift()


def _choice(node, state_name, state_value, aliases, pool):
    if isinstance(node, A.IfExpr):
        for cond, value in node.branches:
            v = _numeric(cond, state_name, state_value, aliases, pool)
            if not isinstance(v, bool):
                raise _CannotLift()
            if v:
                return _choice(value, state_name, state_value, aliases, pool)
        return _choice(node.orelse, state_name, state_value, aliases, pool)
    v = _numeric(node, state_name, state_value, aliases, pool)
    if isinstance(v, bool) or v != int(v) or abs(v) > 2**53:
        raise _CannotLift()
    return int(v)


def _known_value(node, known):
    if isinstance(node, A.Number):
        return _number(node)
    if isinstance(node, A.TrueLit):
        return True
    if isinstance(node, A.FalseLit):
        return False
    if isinstance(node, A.Name):
        if node.name not in known:
            raise _CannotLift()
        return known[node.name]
    if isinstance(node, A.Paren):
        return _known_value(node.inner, known)
    if isinstance(node, A.IfExpr):
        for condition, value in node.branches:
            result = _known_value(condition, known)
            if not isinstance(result, bool):
                raise _CannotLift()
            if result:
                return _known_value(value, known)
        return _known_value(node.orelse, known)
    if isinstance(node, A.UnOp) and node.op == '-':
        value = _known_value(node.operand, known)
        if isinstance(value, bool):
            raise _CannotLift()
        return _numeric(A.UnOp('-', A.Number(value)), None, None, set(), [])
    if isinstance(node, A.BinOp):
        left = _known_value(node.left, known)
        right = _known_value(node.right, known)
        if isinstance(left, bool) or isinstance(right, bool):
            raise _CannotLift()
        return _numeric(A.BinOp(node.op, A.Number(left), A.Number(right)), None, None, set(), [])
    raise _CannotLift()


def _known_assignments(statements, local_names):
    known = {}
    for statement in statements:
        if isinstance(statement, A.LocalAssign) and len(statement.names) == len(statement.values) == 1:
            name, value = statement.names[0], statement.values[0]
        elif (isinstance(statement, A.Assign) and len(statement.targets) == len(statement.values) == 1
              and isinstance(statement.targets[0], A.Name) and statement.targets[0].name in local_names):
            name, value = statement.targets[0].name, statement.values[0]
        else:
            known.clear()
            continue
        try:
            known[name] = _known_value(value, known)
        except _CannotLift:
            known.clear()
    return known


def _safe_expr(node, aliases, state_name, size, vararg=False):
    # Pool handles may only be used as bases of fixed-index reads, never
    # passed to a function, returned, stored, or accessed dynamically.
    if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
        _pool_index(node, aliases, size)
        return
    if isinstance(node, A.Name):
        if node.name in aliases or node.name == state_name:
            raise _CannotLift()
        return
    if isinstance(node, (A.Number, A.String, A.Nil, A.TrueLit, A.FalseLit)):
        return
    if isinstance(node, A.VarArg):
        if not vararg:
            raise _CannotLift()
        return
    if isinstance(node, A.Function):
        if (len(set(node.params)) != len(node.params)
                or any(n in aliases or n == state_name for n in node.params)):
            raise _CannotLift()
        if not _ALLOW_POOL_FUNCTIONS:
            _validate_runtime_block(node.body, aliases, state_name, size, vararg=node.is_vararg)
        # Pool functions intentionally close over VM locals and M.
        # Treat their bodies as opaque to avoid recursive pool expansion.
        return
    if isinstance(node, A.IfExpr):
        for cond, value in node.branches:
            _safe_expr(cond, aliases, state_name, size, vararg)
            _safe_expr(value, aliases, state_name, size, vararg)
        _safe_expr(node.orelse, aliases, state_name, size, vararg)
        return
    if isinstance(node, A.Table):
        for item in node.array_items:
            _safe_expr(item, aliases, state_name, size, vararg)
        for key, value in node.hash_items:
            _safe_expr(key, aliases, state_name, size, vararg)
            _safe_expr(value, aliases, state_name, size, vararg)
        return
    if isinstance(node, (A.Index, A.Paren, A.UnOp, A.BinOp, A.Call, A.MethodCall)):
        for field in fields(node):
            value = getattr(node, field.name)
            if isinstance(value, A.Node):
                _safe_expr(value, aliases, state_name, size, vararg)
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, A.Node):
                        _safe_expr(item, aliases, state_name, size, vararg)
        return
    raise _CannotLift()


def _rewrite(node, aliases, pool, expand_functions=False):
    """Replace proven pool reads across expressions and structured blocks."""
    if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
        value = copy.deepcopy(pool[_pool_index(node, aliases, len(pool))])
        return _rewrite(value, aliases, pool, expand_functions) if expand_functions else value
    if isinstance(node, A.Function) and _ALLOW_POOL_FUNCTIONS:
        # In source-only mode, parameters can shadow a pool alias. Follow
        # lexical function scope rather than rewriting by name alone.
        return _rewrite_source(node, aliases, pool) if expand_functions else copy.deepcopy(node)
    if isinstance(node, A.Node):
        node = copy.copy(node)
        for field in fields(node):
            setattr(node, field.name, _rewrite(getattr(node, field.name), aliases, pool, expand_functions))
    elif isinstance(node, list):
        return [_rewrite(item, aliases, pool, expand_functions) for item in node]
    elif isinstance(node, tuple):
        return tuple(_rewrite(item, aliases, pool, expand_functions) for item in node)
    return node


def _validate_pool_function(function, pool_names, size):
    def target(node, aliases):
        if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
            raise _CannotLift()
        expression(node, aliases)

    def expression(node, aliases):
        if isinstance(node, A.Name):
            if node.name in aliases:
                raise _CannotLift()
            return
        if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
            _pool_index(node, aliases, size)
            return
        if isinstance(node, A.Function):
            if len(set(node.params)) != len(node.params):
                raise _CannotLift()
            block(node.body, set(aliases) - set(node.params))
            return
        if isinstance(node, A.Block):
            block(node, aliases)
            return
        if isinstance(node, A.Repeat):
            raise _CannotLift()
        if isinstance(node, A.NumericFor) and node.var in aliases:
            raise _CannotLift()
        if isinstance(node, A.GenericFor) and set(node.names) & aliases:
            raise _CannotLift()
        if isinstance(node, A.FunctionStat):
            target(node.target, aliases)
            expression(node.func, aliases)
            return
        if isinstance(node, A.Assign):
            for item in node.targets:
                target(item, aliases)
            expression(node.values, aliases)
            return
        if isinstance(node, A.CompoundAssign):
            target(node.target, aliases)
            expression(node.value, aliases)
            return
        if isinstance(node, A.Node):
            for field in fields(node):
                expression(getattr(node, field.name), aliases)
        elif isinstance(node, (list, tuple)):
            for item in node:
                expression(item, aliases)

    def block(node, aliases):
        active = set(aliases)
        for statement in node.stmts:
            if isinstance(statement, A.LocalAssign):
                if set(statement.names) & active:
                    raise _CannotLift()
                if (len(statement.names) == len(statement.values) == 1
                        and isinstance(statement.values[0], A.Name)
                        and statement.values[0].name in active):
                    active.add(statement.names[0])
                    continue
                expression(statement.values, active)
            else:
                expression(statement, active)

    if len(set(function.params)) != len(function.params):
        raise _CannotLift()
    block(function.body, set(pool_names) - set(function.params))


def _captures_dispatch_state(function, state_name):
    # A parameter or a top-level local masks the outer state for the rest of
    # the function. Initializers are evaluated before the local comes into
    # scope; inspect everything before that point, including nested closures.
    if state_name in function.params:
        return False
    for statement in function.body.stmts:
        if any(isinstance(node, A.Name) and node.name == state_name for node in A.walk(statement)):
            return True
        if isinstance(statement, A.LocalAssign) and state_name in statement.names:
            return False
    return False


def _validate_dispatch_function(function, pool_names, state_name, size):
    if _captures_dispatch_state(function, state_name):
        raise _CannotLift()
    _validate_pool_function(function, pool_names, size)


def _rewrite_source(node, aliases, pool):
    """Expand pool reads while following local aliases such as `local x = M`."""
    if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
        value = copy.deepcopy(pool[_pool_index(node, aliases, len(pool))])
        return _rewrite_source(value, aliases, pool)
    if isinstance(node, A.Function):
        inner = set(aliases) - set(node.params)
        out = copy.copy(node)
        out.body = _rewrite_source(node.body, inner, pool)
        return out
    if isinstance(node, A.Block):
        active = set(aliases)
        statements = []
        for statement in node.stmts:
            if (isinstance(statement, A.LocalAssign) and len(statement.names) == 1
                    and len(statement.values) == 1
                    and isinstance(statement.values[0], A.Name)
                    and statement.values[0].name in active):
                active.add(statement.names[0])
                continue
            statements.append(_rewrite_source(statement, active, pool))
        out = copy.copy(node)
        out.stmts = statements
        return out
    if isinstance(node, A.Node):
        out = copy.copy(node)
        for field in fields(out):
            setattr(out, field.name, _rewrite_source(getattr(out, field.name), aliases, pool))
        return out
    if isinstance(node, list):
        return [_rewrite_source(item, aliases, pool) for item in node]
    if isinstance(node, tuple):
        return tuple(_rewrite_source(item, aliases, pool) for item in node)
    return node


def _validate_runtime_block(block, aliases, state_name, size, loop_depth=0, vararg=False):
    """Keep original user control flow only when it cannot mutate the pool.

    The dispatcher state and pool handles are forbidden to escape. Nested
    loop breaks remain loop-local; breaks at dispatcher depth are rejected.
    """
    for st in block.stmts:
        if isinstance(st, A.LocalAssign):
            if len(set(st.names)) != len(st.names) or any(n in aliases or n == state_name for n in st.names):
                if (len(st.names) == len(st.values) == 1
                        and isinstance(st.values[0], A.Name)
                        and st.values[0].name in aliases
                        and st.names[0] not in aliases
                        and st.names[0] != state_name):
                    aliases.add(st.names[0])
                    continue
                raise _CannotLift()
            for expr in st.values:
                _safe_expr(expr, aliases, state_name, size, vararg)
        elif isinstance(st, A.Assign):
            for target in st.targets:
                if (isinstance(target, A.Name) and (target.name in aliases or target.name == state_name)):
                    raise _CannotLift()
                if (isinstance(target, A.Index) and isinstance(target.obj, A.Name)
                        and target.obj.name in aliases):
                    raise _CannotLift()
                _safe_expr(target, aliases, state_name, size, vararg)
            for expr in st.values:
                _safe_expr(expr, aliases, state_name, size, vararg)
        elif isinstance(st, A.CallStat):
            _safe_expr(st.call, aliases, state_name, size, vararg)
        elif isinstance(st, A.CompoundAssign):
            target = st.target
            if (isinstance(target, A.Name) and (target.name in aliases or target.name == state_name)):
                raise _CannotLift()
            if (isinstance(target, A.Index) and isinstance(target.obj, A.Name)
                    and target.obj.name in aliases):
                raise _CannotLift()
            _safe_expr(target, aliases, state_name, size, vararg)
            _safe_expr(st.value, aliases, state_name, size, vararg)
        elif isinstance(st, A.Do):
            _validate_runtime_block(st.body, aliases, state_name, size, loop_depth, vararg)
        elif isinstance(st, A.If):
            for cond, branch in st.branches:
                _safe_expr(cond, aliases, state_name, size, vararg)
                _validate_runtime_block(branch, aliases, state_name, size, loop_depth, vararg)
            if st.orelse is not None:
                _validate_runtime_block(st.orelse, aliases, state_name, size, loop_depth, vararg)
        elif isinstance(st, A.While):
            _safe_expr(st.cond, aliases, state_name, size, vararg)
            _validate_runtime_block(st.body, aliases, state_name, size, loop_depth + 1, vararg)
        elif isinstance(st, A.NumericFor):
            if st.var in aliases or st.var == state_name:
                raise _CannotLift()
            for expr in (st.start, st.stop, st.step):
                if expr is not None:
                    _safe_expr(expr, aliases, state_name, size, vararg)
            _validate_runtime_block(st.body, aliases, state_name, size, loop_depth + 1, vararg)
        elif isinstance(st, A.GenericFor):
            if len(set(st.names)) != len(st.names) or any(n in aliases or n == state_name for n in st.names):
                raise _CannotLift()
            for expr in st.exprs:
                _safe_expr(expr, aliases, state_name, size, vararg)
            _validate_runtime_block(st.body, aliases, state_name, size, loop_depth + 1, vararg)
        elif isinstance(st, (A.Break, A.Continue)):
            if not loop_depth:
                raise _CannotLift()
        elif isinstance(st, A.Return):
            for expr in st.values:
                _safe_expr(expr, aliases, state_name, size, vararg)
        else:
            raise _CannotLift()



class _Names:
    """Allocate identifiers that do not collide with any input identifier."""
    def __init__(self, tree):
        self.used = set()
        for node in A.walk(tree):
            if isinstance(node, A.Name):
                self.used.add(node.name)
            if isinstance(node, A.LocalAssign):
                self.used.update(node.names)
            if isinstance(node, (A.NumericFor, A.GenericFor)):
                self.used.update([node.var] if isinstance(node, A.NumericFor) else node.names)
            if isinstance(node, A.Function):
                self.used.update(node.params)
        self.next = 1

    def fresh(self):
        while f"Arena{self.next}" in self.used:
            self.next += 1
        name = f"Arena{self.next}"
        self.next += 1
        self.used.add(name)
        return name


def _rename_expr(node, scope, names, rename_map=None):
    if isinstance(node, list):
        return [_rename_expr(x, scope, names, rename_map) for x in node]
    if isinstance(node, tuple):
        return tuple(_rename_expr(x, scope, names, rename_map) for x in node)
    if isinstance(node, A.Name):
        return A.Name(scope.get(node.name, node.name), line=node.line)
    if isinstance(node, A.Function):
        inner = dict(scope)
        params = [rename_map.get(n, n) if rename_map is not None else names.fresh()
                  for n in node.params]
        inner.update(zip(node.params, params))
        return A.Function(params, node.is_vararg,
                          _rename_block(node.body, inner, names, rename_map),
                          name=node.name, line=node.line)
    if not isinstance(node, A.Node):
        return node
    node = copy.copy(node)
    for field in fields(node):
        setattr(node, field.name, _rename_expr(getattr(node, field.name), scope, names, rename_map))
    # Keep the original call form. An __index metamethod can mutate a local
    # receiver between `obj.method` and the explicit `obj` argument; rewriting
    # that call as `obj:method(...)` would evaluate the receiver only once.
    return node


def _rename_block(block, scope, names, rename_map=None):
    scope = dict(scope)
    result = []
    for st in block.stmts:
        if isinstance(st, A.LocalAssign):
            values = [_rename_expr(v, scope, names, rename_map) for v in st.values]
            new_names = [rename_map.get(n, n) if rename_map is not None else names.fresh()
                         for n in st.names]
            scope.update(zip(st.names, new_names))
            if len(scope) > 190:
                raise _CannotLift()
            result.append(A.LocalAssign(new_names, values, line=st.line))
        elif isinstance(st, A.Assign):
            result.append(A.Assign([_rename_expr(t, scope, names, rename_map) for t in st.targets],
                                   [_rename_expr(v, scope, names, rename_map) for v in st.values], line=st.line))
        elif isinstance(st, A.CallStat):
            result.append(A.CallStat(_rename_expr(st.call, scope, names, rename_map), line=st.line))
        elif isinstance(st, A.CompoundAssign):
            result.append(A.CompoundAssign(st.op, _rename_expr(st.target, scope, names, rename_map),
                                           _rename_expr(st.value, scope, names, rename_map), line=st.line))
        elif isinstance(st, A.Do):
            result.append(A.Do(_rename_block(st.body, scope, names, rename_map), line=st.line))
        elif isinstance(st, A.If):
            branches = [(_rename_expr(cond, scope, names, rename_map), _rename_block(body, scope, names, rename_map))
                        for cond, body in st.branches]
            other = _rename_block(st.orelse, scope, names, rename_map) if st.orelse else None
            result.append(A.If(branches, other, line=st.line))
        elif isinstance(st, A.While):
            result.append(A.While(_rename_expr(st.cond, scope, names, rename_map),
                                  _rename_block(st.body, scope, names, rename_map), line=st.line))
        elif isinstance(st, A.NumericFor):
            inner = dict(scope)
            inner[st.var] = rename_map.get(st.var, st.var) if rename_map is not None else names.fresh()
            result.append(A.NumericFor(inner[st.var], _rename_expr(st.start, scope, names, rename_map),
                                       _rename_expr(st.stop, scope, names, rename_map),
                                       _rename_expr(st.step, scope, names, rename_map) if st.step else None,
                                       _rename_block(st.body, inner, names, rename_map), line=st.line))
        elif isinstance(st, A.GenericFor):
            inner = dict(scope)
            loop_names = [rename_map.get(n, n) if rename_map is not None else names.fresh() for n in st.names]
            inner.update(zip(st.names, loop_names))
            result.append(A.GenericFor(loop_names, [_rename_expr(e, scope, names, rename_map) for e in st.exprs],
                                       _rename_block(st.body, inner, names, rename_map), line=st.line))
        elif isinstance(st, (A.Break, A.Continue)):
            result.append(copy.copy(st))
        elif isinstance(st, A.Return):
            result.append(A.Return([_rename_expr(v, scope, names, rename_map) for v in st.values], line=st.line))
        else:
            raise _CannotLift()
    return A.Block(result, line=block.line)


def _capture_pool(stmts, pool_name, state_name, pool, names, declared=None, source_only=False):
    """Preserve non-literal pool expressions without constructing a table."""
    out = []
    captured = []
    preserve_pool_binding = any(isinstance(item, A.Function) for item in pool) and not source_only
    for st in stmts:
        if isinstance(st, A.LocalAssign):
            keep = [i for i, n in enumerate(st.names)
                    if n != state_name and (n != pool_name or preserve_pool_binding)]
            if keep:
                out.append(A.LocalAssign([st.names[i] for i in keep],
                                         [st.values[i] for i in keep] if st.values else [], line=st.line))
        elif (isinstance(st, A.Assign) and len(st.targets) == len(st.values) == 1
              and isinstance(st.targets[0], A.Name)
              and isinstance(st.values[0], A.Nil)
              and (declared is None or st.targets[0].name in declared)):
            # Luast v1.1.3 emits explicit nil clears for locals captured by
            # pool functions before entering the dispatcher. They are already
            # nil after the declarations and carry no recoverable statement.
            continue
        elif st.targets[0].name == pool_name:
            pending = []
            for item in pool:
                if isinstance(item, A.Number):
                    _number(item)
                    captured.append(item)
                elif isinstance(item, A.UnOp) and item.op == '-' and isinstance(item.operand, A.Number):
                    _number(item.operand)
                    captured.append(item)
                elif isinstance(item, (A.String, A.TrueLit, A.FalseLit)):
                    captured.append(item)
                else:
                    name = names.fresh()
                    pending.append((name, item))
                    captured.append(A.Name(name, line=item.line))
            if source_only and any(isinstance(item, A.Function) for item in pool):
                if pending:
                    out.append(A.LocalAssign([name for name, _ in pending], [], line=st.line))
                out.extend(A.Assign([A.Name(name)], [item], line=item.line) for name, item in pending)
            else:
                out.extend(A.LocalAssign([name], [item], line=item.line) for name, item in pending)
        elif st.targets[0].name != state_name:
            raise _CannotLift()
    return out, captured


def _equivalent_suffix(left, right, condition_names, left_map, right_map):
    def same_name(a, b):
        if a not in condition_names and b not in condition_names:
            return a == b
        if a not in condition_names or b not in condition_names:
            return False
        if a in left_map or b in right_map:
            return left_map.get(a) == b and right_map.get(b) == a
        left_map[a], right_map[b] = b, a
        return True

    if type(left) is not type(right):
        return False
    if isinstance(left, A.Name):
        return same_name(left.name, right.name) and left.line == right.line
    if isinstance(left, A.LocalAssign):
        return (len(left.names) == len(right.names)
                and all(same_name(a, b) for a, b in zip(left.names, right.names))
                and _equivalent_suffix(left.values, right.values, condition_names, left_map, right_map)
                and left.line == right.line)
    if isinstance(left, A.Node):
        return all(_equivalent_suffix(getattr(left, field.name), getattr(right, field.name),
                                      condition_names, left_map, right_map)
                   for field in fields(left))
    if isinstance(left, (list, tuple)):
        return len(left) == len(right) and all(
            _equivalent_suffix(a, b, condition_names, left_map, right_map)
            for a, b in zip(left, right))
    return left == right


def _factor_suffix(left, right, condition_names):
    left_map, right_map = {}, {}
    count = 0
    for a, b in zip(reversed(left), reversed(right)):
        new_left, new_right = dict(left_map), dict(right_map)
        if not _equivalent_suffix(a, b, condition_names, new_left, new_right):
            break
        left_map, right_map = new_left, new_right
        count += 1
    if not count:
        return left, right, []
    left_refs = {node.name for item in left[-count:] for node in A.walk(item) if isinstance(node, A.Name)}
    right_refs = {node.name for item in right[-count:] for node in A.walk(item) if isinstance(node, A.Name)}
    left_locals = {name for item in left[:-count] if isinstance(item, A.LocalAssign) for name in item.names}
    right_locals = {name for item in right[:-count] if isinstance(item, A.LocalAssign) for name in item.names}
    if left_refs & left_locals or right_refs & right_locals:
        return left, right, []
    return left[:-count], right[:-count], left[-count:]


def _unroll(tree, source_only=False):
    stmts = [s for s in tree.stmts if not isinstance(s, A.Comment)]
    if not stmts or not isinstance(stmts[-1], A.While):
        raise _CannotLift()
    wh = stmts[-1]
    if not isinstance(wh.cond, A.TrueLit) or len(wh.body.stmts) != 2:
        raise _CannotLift()
    remap, dispatch = wh.body.stmts
    if isinstance(remap, A.CompoundAssign) and isinstance(remap.target, A.Name) and remap.op in ('+', '-'):
        remap = A.Assign([remap.target], [A.BinOp(remap.op, remap.target, remap.value, line=remap.line)], line=remap.line)
    # A dispatcher may wrap its search tree in one or more empty-scope `do`
    # blocks. Only unwrap blocks containing exactly one statement.
    while isinstance(dispatch, A.Do) and len(dispatch.body.stmts) == 1:
        dispatch = dispatch.body.stmts[0]
    if not (isinstance(remap, A.Assign) and len(remap.targets) == len(remap.values) == 1
            and isinstance(remap.targets[0], A.Name) and isinstance(dispatch, A.If)):
        raise _CannotLift()
    state_name = remap.targets[0].name
    # Normalize two equivalent prelude spellings before the conservative
    # analysis: `local pool = {...}` and `local state = 0`. Pool initializers
    # that reference any declared local are still rejected below, including a
    # self-reference that would have different Lua scoping semantics.
    prelude = []
    for st in stmts[:-1]:
        if (isinstance(st, A.LocalAssign) and len(st.names) == len(st.values) == 1
                and (isinstance(st.values[0], A.Table)
                     or (st.names[0] == state_name and not isinstance(st.values[0], A.Nil)))):
            prelude.append(A.LocalAssign(st.names, [], line=st.line))
            prelude.append(A.Assign([A.Name(st.names[0], line=st.line)], st.values, line=st.line))
        else:
            prelude.append(st)
    stmts = prelude + [wh]
    declared = set()
    pool_name = None
    pool = None
    state = None
    for st in stmts[:-1]:
        if isinstance(st, A.LocalAssign):
            if len(set(st.names)) != len(st.names) or any(n in declared for n in st.names):
                raise _CannotLift()
            if st.values and (len(st.names) != len(st.values) or not all(isinstance(v, A.Nil) for v in st.values)):
                raise _CannotLift()
            declared.update(st.names)
        elif (isinstance(st, A.Assign) and len(st.targets) == len(st.values) == 1
              and isinstance(st.targets[0], A.Name) and st.targets[0].name in declared):
            name, val = st.targets[0].name, st.values[0]
            if name == state_name and state is None:
                # `local s = s` reads an outer binding, and `s = s` reads
                # the current runtime value. Neither is a numeric entry state.
                if any(isinstance(n, A.Name) for n in A.walk(val)):
                    raise _CannotLift()
                state = _choice(val, state_name, 0, set(), [])
            elif isinstance(val, A.Nil):
                # Generated v1.1.3 Level 1 prelude clears its captured locals.
                continue
            elif isinstance(val, A.Table) and pool is None and not val.hash_items and name != state_name:
                if not val.array_items or len(val.array_items) > 5000:
                    raise _CannotLift()
                # Pool values may read globals/properties; preserve those reads.
                for item in val.array_items:
                    negative_literal = (isinstance(item, A.UnOp) and item.op == '-'
                                        and isinstance(item.operand, A.Number))
                    if not negative_literal and not isinstance(item, (A.Number, A.String, A.TrueLit, A.FalseLit, A.Nil, A.Name, A.Index, A.Function)):
                        raise _CannotLift()
                    if isinstance(item, A.Function):
                        # Pool functions intentionally close over the VM locals
                        # and the pool itself. Their bodies are validated when
                        # they are emitted, not treated as initializer reads.
                        continue
                    for n in A.walk(item):
                        if isinstance(n, A.Name) and n.name in declared:
                            raise _CannotLift()
                        if isinstance(n, (A.Call, A.MethodCall, A.Table)):
                            raise _CannotLift()
                pool_name, pool = name, list(val.array_items)
            else:
                raise _CannotLift()
        else:
            raise _CannotLift()
    if pool is None or state is None or state_name not in declared:
        raise _CannotLift()
    names = _Names(tree)
    pool_has_functions = any(isinstance(item, A.Function) for item in pool)
    if source_only and pool_has_functions:
        prior = []
        for item in stmts[:-1]:
            if (isinstance(item, A.Assign) and len(item.targets) == 1
                    and isinstance(item.targets[0], A.Name) and item.targets[0].name == pool_name):
                break
            prior.append(item)
        state_in_scope = any(isinstance(item, A.LocalAssign) and state_name in item.names for item in prior)
        for item in pool:
            if isinstance(item, A.Function):
                if state_in_scope and _captures_dispatch_state(item, state_name):
                    raise _CannotLift()
                _validate_pool_function(item, {pool_name}, len(pool))
    out, pool = _capture_pool(stmts[:-1], pool_name, state_name, pool, names, declared,
                              source_only=source_only)
    condition_names = set()
    budget = [4096]
    node_budget = [150000]

    def account(node):
        for _ in A.walk(node):
            node_budget[0] -= 1
            if node_budget[0] < 0:
                raise _CannotLift()

    for prelude_statement in out:
        account(prelude_statement)

    def trace(state, pool, seen, pool_frozen, branch_depth=0):
        if branch_depth > 64:
            raise _CannotLift()
        out = []
        for _ in range(256):
            budget[0] -= 1
            if budget[0] < 0:
                raise _CannotLift()
            if state in seen:
                raise _CannotLift()
            seen.add(state)
            raw = _choice(remap.values[0], state_name, state, set(), pool)
            block = A.Block([dispatch])
            # Descend only through statically decidable dispatch branches. Other
            # nested control flow is rejected rather than guessed.
            while len(block.stmts) == 1 and isinstance(block.stmts[0], (A.Do, A.If)):
                branch = block.stmts[0]
                if isinstance(branch, A.Do):
                    block = branch.body
                    continue
                chosen = None
                for cond, body in branch.branches:
                    v = _numeric(cond, state_name, raw, set(), pool)
                    if not isinstance(v, bool):
                        raise _CannotLift()
                    if v:
                        chosen = body
                        break
                block = chosen if chosen is not None else branch.orelse
                if block is None:
                    raise _CannotLift()
            aliases = {pool_name}
            local_names = set()
            emitted = []
            next_state = None
            ended = False
            for i, st in enumerate(block.stmts):
                if isinstance(st, A.Return):
                    if i != len(block.stmts) - 1 or next_state is not None:
                        raise _CannotLift()
                    for value in st.values:
                        _safe_expr(value, aliases, state_name, len(pool))
                        if source_only and pool_has_functions:
                            for item in A.walk(value):
                                if isinstance(item, A.Function):
                                    _validate_dispatch_function(item, aliases, state_name, len(pool))
                    lifted = _rewrite(st, aliases, pool, expand_functions=source_only)
                    account(lifted)
                    emitted.append(lifted)
                    ended = True
                    continue
                if isinstance(st, (A.Break, A.Continue)):
                    if i != len(block.stmts) - 1:
                        raise _CannotLift()
                    if isinstance(st, A.Break):
                        if next_state is not None:
                            raise _CannotLift()
                        ended = True
                    elif next_state is None:
                        raise _CannotLift()
                    continue
                if next_state is not None:
                    raise _CannotLift()
                if (isinstance(st, A.Assign) and len(st.targets) == len(st.values) == 1
                        and isinstance(st.targets[0], A.Name) and st.targets[0].name == state_name):
                    value = st.values[0]
                    try:
                        next_state = _choice(value, state_name, raw, aliases, pool)
                    except _CannotLift:
                        # Preserve, never guess, an otherwise dynamic condition.
                        if not isinstance(value, A.IfExpr) or len(value.branches) != 1:
                            raise
                        condition, true_value = value.branches[0]
                        _safe_expr(condition, aliases, state_name, len(pool))
                        if source_only and pool_has_functions:
                            for item in A.walk(condition):
                                if isinstance(item, A.Function):
                                    _validate_dispatch_function(item, aliases, state_name, len(pool))
                        yes = _choice(true_value, state_name, raw, aliases, pool)
                        no = _choice(value.orelse, state_name, raw, aliases, pool)
                        rewritten_condition = _rewrite(condition, aliases, pool)
                        try:
                            known = _known_assignments(emitted, declared | local_names)
                            evaluated = _known_value(rewritten_condition, known)
                            if not isinstance(evaluated, bool):
                                raise _CannotLift()
                            next_state = yes if evaluated else no
                        except _CannotLift:
                            next_state = ('dynamic', rewritten_condition, yes, no)
                            if any(isinstance(node, A.Function) for node in A.walk(condition)):
                                pool_frozen = True
                    continue
                if (isinstance(st, A.LocalAssign) and len(st.names) == len(st.values) == 1
                        and isinstance(st.values[0], A.Name) and st.values[0].name in aliases):
                    name = st.names[0]
                    if name in declared or name in local_names:
                        raise _CannotLift()
                    local_names.add(name)
                    aliases.add(name)
                    continue
                if isinstance(st, A.Assign) and st.targets and all(
                        isinstance(t, A.Index) and isinstance(t.obj, A.Name) and t.obj.name in aliases for t in st.targets):
                    if len(st.targets) != len(st.values):
                        raise _CannotLift()
                    if source_only and pool_has_functions and branch_depth:
                        raise _CannotLift()
                    if pool_frozen:
                        # A previously created closure may read these values later.
                        raise _CannotLift()
                    targets = [_pool_index(t, aliases, len(pool)) for t in st.targets]
                    values = [_pool_index(v, aliases, len(pool)) for v in st.values]
                    if len(set(targets)) != len(targets):
                        raise _CannotLift()
                    old = list(pool)
                    for target, source in zip(targets, values):
                        pool[target] = old[source]
                    continue
                if isinstance(st, A.LocalAssign):
                    if len(set(st.names)) != len(st.names) or any(n in declared or n in local_names for n in st.names):
                        raise _CannotLift()
                    for value in st.values:
                        _safe_expr(value, aliases, state_name, len(pool))
                    local_names.update(st.names)
                elif isinstance(st, A.Assign):
                    for target in st.targets:
                        if isinstance(target, A.Name) and (target.name in aliases or target.name == state_name):
                            raise _CannotLift()
                        # Only pure, fully-proven parallel shuffles may write
                        # the pool. Mixed writes cannot be substituted away.
                        if (isinstance(target, A.Index) and isinstance(target.obj, A.Name)
                                and target.obj.name in aliases):
                            raise _CannotLift()
                        _safe_expr(target, aliases, state_name, len(pool))
                    for value in st.values:
                        _safe_expr(value, aliases, state_name, len(pool))
                elif isinstance(st, A.CallStat):
                    _safe_expr(st.call, aliases, state_name, len(pool))
                elif isinstance(st, (A.Do, A.If, A.While, A.NumericFor, A.GenericFor, A.CompoundAssign)):
                    _validate_runtime_block(A.Block([st]), aliases, state_name, len(pool))
                else:
                    raise _CannotLift()
                if source_only and pool_has_functions:
                    for item in A.walk(st):
                        if isinstance(item, A.Function):
                            _validate_dispatch_function(item, aliases, state_name, len(pool))
                    pool_frozen = True
                lifted = _rewrite(st, aliases, pool, expand_functions=source_only)
                account(lifted)
                emitted.append(lifted)
                if any(isinstance(node, A.Function) for node in A.walk(st)):
                    pool_frozen = True
            if isinstance(next_state, tuple):
                _, condition, yes, no = next_state
                cond_name = names.fresh()
                condition_names.add(cond_name)
                out.append(A.LocalAssign([cond_name], []))
                condition_assignment = A.Assign([A.Name(cond_name)], [condition])
                account(condition_assignment)
                emitted.append(condition_assignment)
                out.append(A.Do(A.Block(emitted)))
                true_path = trace(yes, list(pool), set(seen), pool_frozen, branch_depth + 1)
                false_path = trace(no, list(pool), set(seen), pool_frozen, branch_depth + 1)
                true_path, false_path, suffix = _factor_suffix(true_path, false_path, condition_names)
                out.append(A.If([(A.Name(cond_name), A.Block(true_path))], A.Block(false_path)))
                out.extend(suffix)
                return out
            if emitted:
                out.append(A.Do(A.Block(emitted)))
            if ended:
                return out
            if next_state is None:
                raise _CannotLift()
            state = next_state
        raise _CannotLift()

    global _ALLOW_POOL_FUNCTIONS
    _ALLOW_POOL_FUNCTIONS = pool_has_functions
    recovered = trace(state, pool, set(), False)
    if source_only:
        # Pool functions are captured as local declarations before dispatch
        # tracing. Rewrite those bodies too; rewriting only emitted dispatcher
        # statements leaves their original M[index] reads behind.
        aliases = {pool_name}
        out = [_rewrite_source(statement, aliases, pool) for statement in out]
        recovered = [_rewrite_source(statement, aliases, pool)
                     for statement in recovered]
    # Keep the final pool available to closures captured from M. The original
    # generator declares M before assigning the table, so function captures
    # retain the same local binding without executing the obfuscated shuffle.
    if _ALLOW_POOL_FUNCTIONS and not source_only:
        out.append(A.Assign([A.Name(pool_name)], [A.Table(list(pool), [])]))
    out.extend(recovered)
    result = _rename_block(A.Block(out), {}, _Names(tree))
    semantic = infer_local_names(result, tree)
    return to_source(_rename_block(result, {}, _Names(tree), semantic))


def recover_dispatch_level1(tree, *, source_only=False):
    global _ALLOW_POOL_FUNCTIONS
    _ALLOW_POOL_FUNCTIONS = False
    try:
        return _unroll(tree, source_only=source_only)
    except _CannotLift:
        return None
    finally:
        _ALLOW_POOL_FUNCTIONS = False
