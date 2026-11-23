# SPDX-License-Identifier: AGPL-3.0-only
"""Narrow post-recovery AST cleanup, never a general Lua optimizer.

Calls, dynamic environments and unknown unpack implementations remain intact.
Only a nonescaping literal table of immutable local bindings may be eliminated.
Debugger observation and allocation failure are outside the candidate contract.
"""
from dataclasses import fields

from image import A
from luastdeob.lexer import KEYWORDS


def inline_literal_environment(tree):
    """Replace reads of one provably nonescaping table with its local values.

    Each field must be `key = key`, with a single unmodified top-level local
    `key` already in scope. Table writes, computed keys, aliases, escaping the
    table, shadowing and unknown bindings all cause a conservative no-op.
    This is NOT an assertion that `_env` equals the runtime global environment.
    """
    declarations = [(i, s) for i, s in enumerate(tree.stmts)
                    if isinstance(s, A.LocalAssign) and s.names == ['_env']]
    if len(declarations) != 1:
        return 0
    pos, declaration = declarations[0]
    if len(declaration.values) != 1 or not isinstance(declaration.values[0], A.Table):
        return 0
    table = declaration.values[0]
    if table.array_items or not table.hash_items or len(table.hash_items) > 64:
        return 0
    keys = set()
    for key, value in table.hash_items:
        if not isinstance(key, A.String) or not isinstance(value, A.Name):
            return 0
        try:
            name = key.value.decode('ascii')
        except UnicodeDecodeError:
            return 0
        if (not name or name in KEYWORDS or not (name[0].isalpha() or name[0] == '_')
                or not all(c.isalnum() or c == '_' for c in name)
                or name != value.name or name == '_env' or name in keys):
            return 0
        keys.add(name)
    # Each value has exactly one top-level lexical declaration before the table.
    bindings = {}
    for name in keys:
        found = [s for s in tree.stmts[:pos] if isinstance(s, A.LocalAssign) and name in s.names]
        if len(found) != 1 or found[0].names.count(name) != 1:
            return 0
        bindings[name] = found[0]
    for node in A.walk(tree):
        if isinstance(node, A.LocalAssign):
            if node is not declaration and '_env' in node.names:
                return 0
            if any(name in node.names and node is not binding for name, binding in bindings.items()):
                return 0
        elif isinstance(node, A.Assign):
            if any(isinstance(target, A.Name) and target.name in keys | {'_env'} for target in node.targets):
                return 0
            if any(any(isinstance(n, A.Name) and n.name == '_env' for n in A.walk(target)) for target in node.targets):
                return 0
        elif isinstance(node, A.Function):
            if set(node.params) & (keys | {'_env'}):
                return 0
        elif isinstance(node, A.FunctionStat):
            if any(isinstance(n, A.Name) and n.name in keys | {'_env'} for n in A.walk(node.target)):
                return 0
        elif isinstance(node, A.NumericFor):
            if node.var in keys | {'_env'}:
                return 0
        elif isinstance(node, A.GenericFor):
            if set(node.names) & (keys | {'_env'}):
                return 0
        elif isinstance(node, A.CompoundAssign):
            if any(isinstance(n, A.Name) and n.name in keys | {'_env'} for n in A.walk(node.target)):
                return 0
    tail = tree.stmts[pos+1:]
    indexes = [n for n in A.walk(tail) if isinstance(n, A.Index)
               and isinstance(n.obj, A.Name) and n.obj.name == '_env']
    uses = [n for n in A.walk(tail) if isinstance(n, A.Name) and n.name == '_env']
    if not indexes or {id(n.obj) for n in indexes} != {id(n) for n in uses}:
        return 0
    substitutions = {}
    for node in indexes:
        if not isinstance(node.key, A.String):
            return 0
        try:
            name = node.key.value.decode('ascii')
        except UnicodeDecodeError:
            return 0
        if name not in keys:
            return 0
        substitutions[id(node)] = name

    def rewrite(value):
        if id(value) in substitutions:
            return A.Name(substitutions[id(value)], line=value.line)
        if isinstance(value, A.Node):
            for field in fields(value):
                if field.name != 'line':
                    setattr(value, field.name, rewrite(getattr(value, field.name)))
        elif isinstance(value, list):
            return [rewrite(item) for item in value]
        elif isinstance(value, tuple):
            return tuple(rewrite(item) for item in value)
        return value

    tree.stmts[pos+1:] = rewrite(tail)
    del tree.stmts[pos]
    return len(indexes)


def remove_trailing_empty_return(tree):
    """An implicit Lua 5.1 chunk return produces the same zero results."""
    if tree.stmts and isinstance(tree.stmts[-1], A.Return) and not tree.stmts[-1].values:
        tree.stmts.pop()
        return 1
    return 0
