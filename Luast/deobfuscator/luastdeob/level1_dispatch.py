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
from .printer import is_ident, to_source
from .level1_names import infer_local_names


class _CannotLift(Exception):
    pass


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
        if not isinstance(v, A.Number):
            raise _CannotLift()
        return _number(v)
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


def _safe_expr(node, aliases, state_name, size):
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
    if isinstance(node, (A.Index, A.Paren, A.UnOp, A.BinOp, A.Call, A.MethodCall)):
        for field in fields(node):
            value = getattr(node, field.name)
            if isinstance(value, A.Node):
                _safe_expr(value, aliases, state_name, size)
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, A.Node):
                        _safe_expr(item, aliases, state_name, size)
        return
    raise _CannotLift()


def _rewrite(node, aliases, pool):
    """Replace a proven pool read with its scalar or captured local value."""
    if isinstance(node, A.Index) and isinstance(node.obj, A.Name) and node.obj.name in aliases:
        return copy.deepcopy(pool[_pool_index(node, aliases, len(pool))])
    if isinstance(node, A.Node):
        node = copy.copy(node)
        for field in fields(node):
            value = getattr(node, field.name)
            if isinstance(value, A.Node):
                setattr(node, field.name, _rewrite(value, aliases, pool))
            elif isinstance(value, list):
                setattr(node, field.name, [_rewrite(x, aliases, pool) if isinstance(x, A.Node) else x for x in value])
    return node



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


def _rename_expr(node, scope):
    if isinstance(node, A.Name):
        return A.Name(scope.get(node.name, node.name), line=node.line)
    node = copy.copy(node)
    for field in fields(node):
        value = getattr(node, field.name)
        if isinstance(value, A.Node):
            setattr(node, field.name, _rename_expr(value, scope))
        elif isinstance(value, list):
            setattr(node, field.name, [_rename_expr(x, scope) if isinstance(x, A.Node) else x for x in value])
    # A local receiver read has no side effects, so x.method(x, ...) can be
    # presented as x:method(...). Do not make this rewrite for globals.
    if isinstance(node, A.Call) and isinstance(node.func, A.Index):
        obj, key = node.func.obj, node.func.key
        if (isinstance(obj, A.Name) and obj.name in scope.values()
                and isinstance(key, A.String) and node.args
                and isinstance(node.args[0], A.Name) and node.args[0].name == obj.name):
            method = key.value.decode('latin-1')
            if is_ident(method):
                return A.MethodCall(obj, method, node.args[1:], line=node.line)
    return node


def _rename_block(block, scope, names, rename_map=None):
    scope = dict(scope)
    result = []
    for st in block.stmts:
        if isinstance(st, A.LocalAssign):
            values = [_rename_expr(v, scope) for v in st.values]
            new_names = [rename_map.get(n, n) if rename_map is not None else names.fresh()
                         for n in st.names]
            scope.update(zip(st.names, new_names))
            if len(scope) > 190:
                raise _CannotLift()
            result.append(A.LocalAssign(new_names, values, line=st.line))
        elif isinstance(st, A.Assign):
            result.append(A.Assign([_rename_expr(t, scope) for t in st.targets],
                                   [_rename_expr(v, scope) for v in st.values], line=st.line))
        elif isinstance(st, A.CallStat):
            result.append(A.CallStat(_rename_expr(st.call, scope), line=st.line))
        elif isinstance(st, A.Do):
            result.append(A.Do(_rename_block(st.body, scope, names, rename_map), line=st.line))
        else:
            raise _CannotLift()
    return A.Block(result, line=block.line)


def _capture_pool(stmts, pool_name, state_name, pool, names):
    """Preserve non-literal pool expressions without constructing a table."""
    out = []
    captured = []
    for st in stmts:
        if isinstance(st, A.LocalAssign):
            keep = [i for i, n in enumerate(st.names) if n not in (pool_name, state_name)]
            if keep:
                out.append(A.LocalAssign([st.names[i] for i in keep],
                                         [st.values[i] for i in keep] if st.values else [], line=st.line))
        elif st.targets[0].name == pool_name:
            for item in pool:
                if isinstance(item, A.Number):
                    _number(item)  # fail closed on non-finite numeric literals
                    captured.append(item)
                elif isinstance(item, (A.String, A.TrueLit, A.FalseLit)):
                    captured.append(item)
                else:
                    name = names.fresh()
                    out.append(A.LocalAssign([name], [item], line=item.line))
                    captured.append(A.Name(name, line=item.line))
        elif st.targets[0].name != state_name:
            raise _CannotLift()
    return out, captured


def _unroll(tree):
    stmts = [s for s in tree.stmts if not isinstance(s, A.Comment)]
    if not stmts or not isinstance(stmts[-1], A.While):
        raise _CannotLift()
    wh = stmts[-1]
    if not isinstance(wh.cond, A.TrueLit) or len(wh.body.stmts) != 2:
        raise _CannotLift()
    remap, dispatch = wh.body.stmts
    if not (isinstance(remap, A.Assign) and len(remap.targets) == len(remap.values) == 1
            and isinstance(remap.targets[0], A.Name) and isinstance(dispatch, A.If)):
        raise _CannotLift()
    state_name = remap.targets[0].name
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
                state = _choice(val, state_name, 0, set(), [])
            elif isinstance(val, A.Table) and pool is None and not val.hash_items and name != state_name:
                if not val.array_items or len(val.array_items) > 5000:
                    raise _CannotLift()
                # Pool values may read globals/properties; preserve those reads.
                for item in val.array_items:
                    if not isinstance(item, (A.Number, A.String, A.TrueLit, A.FalseLit, A.Nil, A.Name, A.Index)):
                        raise _CannotLift()
                    for n in A.walk(item):
                        if isinstance(n, A.Name) and n.name in declared:
                            raise _CannotLift()
                        if isinstance(n, (A.Call, A.MethodCall, A.Function, A.Table)):
                            raise _CannotLift()
                pool_name, pool = name, list(val.array_items)
            else:
                raise _CannotLift()
        else:
            raise _CannotLift()
    if pool is None or state is None or state_name not in declared:
        raise _CannotLift()
    names = _Names(tree)
    out, pool = _capture_pool(stmts[:-1], pool_name, state_name, pool, names)
    seen = set()
    for _ in range(256):
        if state in seen:
            raise _CannotLift()
        seen.add(state)
        raw = _choice(remap.values[0], state_name, state, set(), pool)
        block = A.Block([dispatch])
        # Descend only through statically decidable dispatch branches. Other
        # nested control flow is rejected rather than guessed.
        while len(block.stmts) == 1 and isinstance(block.stmts[0], A.If):
            branch = block.stmts[0]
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
                next_state = _choice(st.values[0], state_name, raw, aliases, pool)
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
                    _safe_expr(target, aliases, state_name, len(pool))
                for value in st.values:
                    _safe_expr(value, aliases, state_name, len(pool))
            elif isinstance(st, A.CallStat):
                _safe_expr(st.call, aliases, state_name, len(pool))
            else:
                raise _CannotLift()
            emitted.append(_rewrite(st, aliases, pool))
        if emitted:
            out.append(A.Do(A.Block(emitted)))
        if ended:
            result = _rename_block(A.Block(out), {}, _Names(tree))
            semantic = infer_local_names(result, tree)
            return to_source(_rename_block(result, {}, _Names(tree), semantic))
        if next_state is None:
            raise _CannotLift()
        state = next_state
    raise _CannotLift()


def recover_dispatch_level1(tree):
    try:
        return _unroll(tree)
    except _CannotLift:
        return None
