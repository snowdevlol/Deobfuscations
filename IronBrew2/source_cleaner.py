# SPDX-License-Identifier: AGPL-3.0-only
"""Narrow post-recovery AST cleanup, never a general Lua optimizer.

The conservative pass leaves dynamic environments and unknown unpack intact.
A separate bot-only pass explicitly assumes standard Lua 5.1 runtime bindings.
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


def clean_assuming_standard_runtime(tree):
    """Opt-in readability cleanup under *unverified* Lua 5.1 runtime assumptions.

    Callers must disclose that getfenv and unpack have their normal behavior.
    This is not equivalence-preserving under customized environments, replaced
    unpack, debug/stack inspection, or observable allocation/loader effects.
    Unknown shapes, aliases, mutation, captures and shadowing are retained.
    """
    from image import parse_source

    def canonical(value):
        if isinstance(value, A.Node):
            return (type(value), tuple((f.name, canonical(getattr(value, f.name)))
                                       for f in fields(value) if f.name != 'line'))
        if isinstance(value, (list, tuple)):
            return tuple(canonical(x) for x in value)
        return value

    def shadowed_or_written(name, declaration):
        for node in A.walk(tree):
            if isinstance(node, A.LocalAssign) and node is not declaration and name in node.names:
                return True
            if isinstance(node, A.Function) and name in node.params:
                return True
            if isinstance(node, A.NumericFor) and node.var == name:
                return True
            if isinstance(node, A.GenericFor) and name in node.names:
                return True
            if isinstance(node, A.Assign) and any(isinstance(t, A.Name) and t.name == name for t in node.targets):
                return True
            if isinstance(node, A.CompoundAssign) and isinstance(node.target, A.Name) and node.target.name == name:
                return True
            if isinstance(node, A.FunctionStat) and isinstance(node.target, A.Name) and node.target.name == name:
                return True
        return False

    def declarations(name):
        return [s for s in tree.stmts if isinstance(s, A.LocalAssign) and s.names == [name]]

    unpack_count = env_count = unpack_removed = env_removed = 0
    unpack_decls = declarations('_unpack')
    if len(unpack_decls) == 1:
        decl = unpack_decls[0]
        before = tree.stmts[:tree.stmts.index(decl)]
        if (len(decl.values) == 1 and isinstance(decl.values[0], A.Name) and decl.values[0].name == 'unpack'
                and not shadowed_or_written('_unpack', decl) and not shadowed_or_written('unpack', None)
                and not any(isinstance(n, A.Name) and n.name == '_unpack' for n in A.walk(before))):
            # Calls/returns where the unpack is the final expression preserve
            # Lua's arity, including nils. Never inline effectful expressions,
            # non-array fields, variable ranges or a multi-return constructor.
            for node in list(A.walk(tree.stmts[tree.stmts.index(decl)+1:])):
                if isinstance(node, (A.Call, A.MethodCall)):
                    args = node.args
                elif isinstance(node, A.Return):
                    args = node.values
                else:
                    continue
                if not args:
                    continue
                call = args[-1]
                if not (isinstance(call, A.Call) and isinstance(call.func, A.Name) and call.func.name == '_unpack'
                        and len(call.args) == 3 and isinstance(call.args[0], A.Table)):
                    continue
                array, start, stop = call.args
                if (array.hash_items or len(array.array_items) > 16
                        or not isinstance(start, A.Number) or start.value != 1
                        or not isinstance(stop, A.Number) or type(stop.value) not in (int, float)
                        or stop.value != len(array.array_items)
                        or not all(isinstance(x, (A.Name, A.Number, A.String, A.Nil, A.TrueLit, A.FalseLit))
                                   for x in array.array_items)):
                    continue
                args[-1:] = array.array_items
                unpack_count += 1
            if not any(isinstance(n, A.Name) and n.name == '_unpack'
                                        for n in A.walk(tree.stmts[tree.stmts.index(decl)+1:])):
                tree.stmts.remove(decl)
                unpack_removed = 1

    env_decls = declarations('_env')
    if len(env_decls) == 1:
        decl = env_decls[0]
        standard = parse_source(b'local _env = (getfenv or function() return _ENV end)()').stmts[0]
        before = tree.stmts[:tree.stmts.index(decl)]
        tail = tree.stmts[tree.stmts.index(decl)+1:]
        if (canonical(decl) == canonical(standard) and not shadowed_or_written('_env', decl)
                and not shadowed_or_written('getfenv', None)
                and not any(isinstance(n, A.Name) and n.name == '_env' for n in A.walk(before))
                and not any(isinstance(n, A.Function) for n in A.walk(tail))):
            indexes = [n for n in A.walk(tail) if isinstance(n, A.Index)
                       and isinstance(n.obj, A.Name) and n.obj.name == '_env']
            uses = [n for n in A.walk(tail) if isinstance(n, A.Name) and n.name == '_env']
            # No aliases, dynamic escapes or use as a standalone table.
            if {id(n.obj) for n in indexes} == {id(n) for n in uses}:
                reserved = {name for n in A.walk(tree) if isinstance(n, A.LocalAssign) for name in n.names}
                reserved.update(n.var for n in A.walk(tree) if isinstance(n, A.NumericFor))
                reserved.update(name for n in A.walk(tree) if isinstance(n, A.GenericFor) for name in n.names)
                reserved.update(name for n in A.walk(tree) if isinstance(n, A.Function) for name in n.params)
                reserved.update(n.target.name for n in A.walk(tree) if isinstance(n, A.FunctionStat)
                                and n.is_local and isinstance(n.target, A.Name))
                replacements = {}
                for index in indexes:
                    if not isinstance(index.key, A.String):
                        continue
                    try:
                        name = index.key.value.decode('ascii')
                    except UnicodeDecodeError:
                        continue
                    if (name and name not in KEYWORDS and name not in reserved
                            and (name[0].isalpha() or name[0] == '_')
                            and all(c.isalnum() or c == '_' for c in name)):
                        replacements[id(index)] = name

                def rewrite(value):
                    if id(value) in replacements:
                        return A.Name(replacements[id(value)], line=value.line)
                    if isinstance(value, A.Node):
                        for field in fields(value):
                            if field.name != 'line':
                                setattr(value, field.name, rewrite(getattr(value, field.name)))
                    elif isinstance(value, list):
                        return [rewrite(x) for x in value]
                    elif isinstance(value, tuple):
                        return tuple(rewrite(x) for x in value)
                    return value

                tree.stmts[tree.stmts.index(decl)+1:] = rewrite(tail)
                env_count = len(replacements)
                if not any(isinstance(n, A.Name) and n.name == '_env'
                                         for n in A.walk(tree.stmts[tree.stmts.index(decl)+1:])):
                    tree.stmts.remove(decl)
                    env_removed = 1
    return {'assumed_standard_unpack_calls_inlined': unpack_count,
            'assumed_standard_environment_reads_inlined': env_count,
            'assumed_standard_unpack_bindings_removed': unpack_removed,
            'assumed_standard_environment_bindings_removed': env_removed}
