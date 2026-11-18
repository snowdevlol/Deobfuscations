"""Conservative static recovery for Luast 1.1.3 Level 1 table shuffles.

This module only folds literal tables, aliases, parallel table assignments, and
calls whose callee/arguments resolve to constants. It never invokes a Lua value.
Any statement outside that narrow subset makes the whole lift fail closed.
"""
from __future__ import annotations

from . import ast_nodes as A
from .consteval import ConstEvaluator
from .printer import to_source
from .values import Builtin, NIL, UNKNOWN, is_number, is_string, norm_num


class _StaticTable:
    __slots__ = ("items",)

    def __init__(self, items):
        self.items = list(items)


def _literal_eval(node, env):
    """Evaluate only side-effect-free literals, builtin names, and table reads."""
    if isinstance(node, A.Paren):
        return _literal_eval(node.inner, env)
    if isinstance(node, A.Table):
        if node.hash_items:
            return UNKNOWN
        values = [_literal_eval(item, env) for item in node.array_items]
        if any(value is UNKNOWN for value in values):
            return UNKNOWN
        return _StaticTable(values)
    if isinstance(node, A.Index):
        obj = _literal_eval(node.obj, env)
        key = _literal_eval(node.key, env)
        if isinstance(obj, _StaticTable) and is_number(key) and int(key) == key:
            index = int(key)
            if 1 <= index <= len(obj.items):
                return obj.items[index - 1]
            return UNKNOWN
        if isinstance(obj, Builtin) and is_string(key):
            field = key.decode("latin-1")
            if field and field.isidentifier():
                return Builtin(f"{obj.name}.{field}")
        return UNKNOWN
    ev = ConstEvaluator(lookup=lambda name: env.get(name, UNKNOWN))
    return ev.eval(node)


def _expression(value):
    """Turn a proven scalar/builtin value back into syntax, never evaluate it."""
    if isinstance(value, Builtin):
        parts = value.name.split(".")
        out = A.Name(parts[0])
        for part in parts[1:]:
            out = A.Index(out, A.String(part.encode("latin-1")), dot=True)
        return out
    if is_string(value):
        return A.String(value)
    if is_number(value):
        return A.Number(norm_num(value), raw=str(norm_num(value)))
    if value is True:
        return A.TrueLit()
    if value is False:
        return A.FalseLit()
    if value is NIL:
        return A.Nil()
    return None


def _table_target(target, env):
    if not isinstance(target, A.Index):
        return None
    obj = _literal_eval(target.obj, env)
    key = _literal_eval(target.key, env)
    if not isinstance(obj, _StaticTable) or not is_number(key) or int(key) != key:
        return None
    index = int(key)
    if index < 1 or index > len(obj.items):
        return None
    return obj, index - 1


def recover_level1(tree: A.Block) -> str | None:
    """Recover a complete script only when every top-level statement is safe."""
    env = {}
    output = []

    for statement in tree.stmts:
        if isinstance(statement, A.Comment):
            continue

        if isinstance(statement, A.LocalAssign):
            if not statement.values:
                for name in statement.names:
                    env[name] = UNKNOWN
                continue
            if len(statement.names) != len(statement.values):
                return None
            values = [_literal_eval(expr, env) for expr in statement.values]
            if any(value is UNKNOWN for value in values):
                return None
            env.update(zip(statement.names, values))
            continue

        if isinstance(statement, A.Assign):
            values = [_literal_eval(expr, env) for expr in statement.values]
            if any(value is UNKNOWN for value in values):
                return None
            if len(values) != len(statement.targets):
                return None

            # Evaluate every lvalue and RHS before mutating anything, as Lua
            # parallel assignment reads all RHS values from the old table state.
            targets = []
            for target in statement.targets:
                if isinstance(target, A.Name) and target.name in env:
                    targets.append(("name", target.name))
                    continue
                indexed = _table_target(target, env)
                if indexed is None:
                    return None
                targets.append(("index", indexed))

            for (kind, target), value in zip(targets, values):
                if kind == "name":
                    env[target] = value
                else:
                    table, index = target
                    table.items[index] = value
            continue

        if isinstance(statement, A.CallStat) and isinstance(statement.call, A.Call):
            call = statement.call
            callee = _literal_eval(call.func, env)
            args = [_literal_eval(arg, env) for arg in call.args]
            if not isinstance(callee, Builtin) or any(arg is UNKNOWN for arg in args):
                return None
            exprs = [_expression(arg) for arg in args]
            if any(expr is None for expr in exprs):
                return None
            callee_expr = _expression(callee)
            if callee_expr is None:
                return None
            output.append(A.CallStat(A.Call(callee_expr, exprs, line=statement.line),
                                     line=statement.line))
            continue

        # No loops, branches, function bodies, arbitrary calls, or writes to
        # globals are guessed at by this Level 1 evaluator.
        return None

    if not output:
        return None
    return to_source(A.Block(output))
