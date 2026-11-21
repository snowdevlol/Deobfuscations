#!/usr/bin/env python3
"""Bounded, non-executing semantic observations for Lua reading aids.

Observations describe syntax and conservative local bindings, not verified
runtime behavior. This module never rewrites source or resolves the environment.
Unsupported/dynamic control flow and unresolved closure bindings stay unresolved.
"""
from bisect import bisect_left
from collections import Counter, defaultdict
import re

from luaparser import astnodes as N
from exfuscator import MAX_NODES, Unsupported, _range, _walk

FUNCTIONS = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method)
MAX_RECORDS = 512
MAX_FUNCTIONS = 2048
MAX_CANDIDATE_CHECKS = 8192
_NAME = re.compile(r'[A-Za-z_][A-Za-z0-9_]{0,80}\Z')


def _line(node, source, newlines):
    span = _range(node, source)
    return bisect_left(newlines, span[0]) + 1 if span else None


def _path(node):
    parts = []
    while isinstance(node, N.Index) and node.notation == N.IndexNotation.DOT and isinstance(node.idx, N.Name):
        parts.append(node.idx.id)
        node = node.value
    if not isinstance(node, N.Name):
        return None
    parts.append(node.id)
    parts.reverse()
    return '.'.join(parts) if len(parts) <= 4 and all(_NAME.fullmatch(x) for x in parts) else None


def _scopes(tree):
    """Walk once, associating each AST node with its nearest function."""
    scopes, parents, functions = defaultdict(list), {}, []
    stack = [(tree, None)]
    count = 0
    while stack:
        value, owner = stack.pop()
        if isinstance(value, N.Node):
            count += 1
            if count > MAX_NODES:
                raise Unsupported('semantic AST node limit')
            if isinstance(value, FUNCTIONS):
                parents[id(value)] = owner
                if isinstance(value, N.LocalFunction):
                    scopes[owner].append(value)
                functions.append(value)
                if len(functions) > MAX_FUNCTIONS:
                    raise Unsupported('semantic function limit')
                owner = id(value)
            scopes[owner].append(value)
            for key, child in reversed(list(vars(value).items())):
                if not key.startswith('_') and key != 'comments':
                    stack.append((child, owner))
        elif isinstance(value, (tuple, list)):
            stack.extend((child, owner) for child in reversed(value))
    return scopes, parents, functions


def _params(function):
    names = [arg.id for arg in function.args if isinstance(arg, N.Name)]
    return (['self'] if isinstance(function, N.Method) else []) + names


def _declared(scope):
    declared = Counter()
    for node in scope:
        if isinstance(node, N.LocalAssign):
            declared.update(x.id for x in node.targets if isinstance(x, N.Name))
        elif isinstance(node, N.LocalFunction) and isinstance(node.name, N.Name):
            declared[node.name.id] += 1
        elif isinstance(node, N.Fornum) and isinstance(node.target, N.Name):
            declared[node.target.id] += 1
        elif isinstance(node, N.Forin):
            declared.update(x.id for x in node.targets if isinstance(x, N.Name))
    return declared


def _nonvariable_names(scope):
    result = set()
    for node in scope:
        if isinstance(node, N.Index) and node.notation == N.IndexNotation.DOT and isinstance(node.idx, N.Name):
            result.add(id(node.idx))
        elif isinstance(node, N.Field) and not node.between_brackets and isinstance(node.key, N.Name):
            result.add(id(node.key))
        elif isinstance(node, (N.Goto, N.Label)):
            name = node.label if isinstance(node, N.Goto) else node.id
            if isinstance(name, N.Name):
                result.add(id(name))
        elif isinstance(node, N.Invoke) and isinstance(node.func, N.Name):
            result.add(id(node.func))
        elif isinstance(node, N.Method):
            result.update(id(n) for n in _walk(node.source) if isinstance(n, N.Name))
            if isinstance(node.name, N.Name):
                result.add(id(node.name))
    return result


def _function_names(scopes, functions, source, newlines):
    names = {}
    for scope in scopes.values():
        for node in scope:
            if type(node) in (N.Assign, N.LocalAssign) and len(node.targets) == len(node.values) == 1:
                if isinstance(node.targets[0], N.Name) and isinstance(node.values[0], N.AnonymousFunction):
                    names[id(node.values[0])] = node.targets[0].id
            elif isinstance(node, (N.LocalFunction, N.Function)) and isinstance(node.name, N.Name):
                names[id(node)] = node.name.id
            elif isinstance(node, N.Method) and isinstance(node.name, N.Name):
                base = _path(node.source)
                if base:
                    names[id(node)] = base + ':' + node.name.id
    for function in functions:
        names.setdefault(id(function), '<anonymous@%s>' % (_line(function, source, newlines) or '?'))
    return names


def _wrapper_target(function):
    """Recognize only the generated direct vararg-forwarding spelling."""
    if not isinstance(function, N.AnonymousFunction) or len(function.args) != 1 or not isinstance(function.args[0], N.Varargs):
        return None
    body = function.body.body
    if len(body) != 1 or not isinstance(body[0], N.Return) or len(body[0].values) != 1:
        return None
    call = body[0].values[0]
    if (not isinstance(call, N.Call) or not isinstance(call.func, N.Name)
            or not re.fullmatch(r'prototype_\d+', call.func.id)
            or len(call.args) != 1 or not isinstance(call.args[0], N.Dots)):
        return None
    return call.func.id


def analyze(source, tree, rename_details=()):
    """Return bounded semantic *candidates*, without changing or executing Lua."""
    scopes, parents, functions = _scopes(tree)
    newlines = [match.start() for match in re.finditer('\n', source)]
    names = _function_names(scopes, functions, source, newlines)
    by_id = {id(f): f for f in functions}
    proposals, calls, callbacks, captures, variables, patterns, function_info, warnings = [], [], [], [], [], [], [], []
    bindings = {key: _declared(nodes) for key, nodes in scopes.items()}

    # Any local/parameter/assignment to a library root anywhere in the file is
    # treated as potential shadowing or replacement, even in unrelated scopes.
    ambiguous_roots = set()
    def root_name(node):
        while isinstance(node, N.Index):
            node = node.value
        return node.id if isinstance(node, N.Name) else None
    for key, nodes in scopes.items():
        ambiguous_roots.update(bindings[key])
        function = by_id.get(key)
        if function:
            ambiguous_roots.update(_params(function))
        for node in nodes:
            targets = (node.targets if type(node) is N.Assign else [node.name] if isinstance(node, N.Function)
                       else [node.source] if isinstance(node, N.Method) else [])
            for target in targets:
                root = root_name(target)
                if root in ('table', 'string', 'math', 'ipairs', 'pairs', 'select', 'tostring', 'tonumber',
                            'type', 'pcall', 'assert', 'error', 'print', '_ENV'):
                    ambiguous_roots.add(root)
    library = {'table.sort', 'table.insert', 'table.concat', 'string.format', 'string.rep',
               'string.gsub', 'string.gmatch', 'math.floor', 'ipairs', 'pairs', 'select', 'tostring',
               'tonumber', 'type', 'pcall', 'assert', 'error', 'print', 'string', 'table', 'math'}
    if '_ENV' in ambiguous_roots:
        ambiguous_roots.update(path.split('.')[0] for path in library)
    def add(bucket, item):
        if len(bucket) < MAX_RECORDS:
            bucket.append(item)
        elif 'record limit reached' not in warnings:
            warnings.append('record limit reached')

    for detail in rename_details:
        add(proposals, {'original': detail['original'], 'proposed': detail['proposed'], 'kind': detail.get('kind', 'local'),
                        'confidence': 'LOW', 'line': detail['line'], 'evidence': [detail['evidence']],
                        'reason': 'generated descriptive label, not an original identifier', 'applied': True,
                        'line_basis': 'pass input, before subsequent edits'})

    for key, nodes in scopes.items():
        owner = names.get(key, '<chunk>')
        assignments, wrappers, invocations = [], [], []
        for node in nodes:
            if isinstance(node, N.Call):
                path = _path(node.func)
                if path in library:
                    add(calls, {'function': owner, 'callee': path, 'line': _line(node, source, newlines),
                                'kind': 'direct_syntax', 'confidence': 'LOW' if path.split('.')[0] in ambiguous_roots else 'MEDIUM',
                                'evidence': ['call syntax only; runtime binding and reachability unverified']})
                if path and path not in library and isinstance(node.func, N.Name):
                    add(calls, {'function': owner, 'callee': path, 'line': _line(node, source, newlines),
                                'kind': 'name_call_syntax', 'confidence': 'LOW',
                                'evidence': ['syntactic call only; lexical binding, dynamic value and reachability unverified']})
                if path == 'table.sort' and len(node.args) >= 2:
                    callback = node.args[1]
                    if isinstance(callback, N.AnonymousFunction):
                        target = names[id(callback)]
                        confidence = 'LOW' if 'table' in ambiguous_roots else 'MEDIUM'
                        evidence = ['anonymous function is the second syntactic argument of table.sort',
                                    'table.sort binding and execution are not verified']
                        add(callbacks, {'caller': owner, 'callback': target, 'callee': 'table.sort',
                                        'line': _line(node, source, newlines), 'confidence': confidence, 'evidence': evidence})
                        add(proposals, {'original': target, 'proposed': 'compare_items', 'kind': 'function',
                                        'confidence': confidence, 'line': _line(callback, source, newlines), 'evidence': evidence,
                                        'reason': 'possible sort comparator; not an original name', 'applied': False})
                    elif isinstance(callback, N.Name):
                        add(callbacks, {'caller': owner, 'callback': callback.id, 'callee': 'table.sort',
                                        'line': _line(node, source, newlines), 'confidence': 'LOW',
                                        'evidence': ['second argument is a name; binding and runtime call are unverified']})
                if isinstance(node.func, N.Name) and len(node.args) >= 2 and isinstance(node.args[1], N.Name):
                    invocations.append(node)
            elif isinstance(node, N.Invoke) and isinstance(node.func, N.Name):
                if node.func.id in ('gsub', 'gmatch', 'format', 'insert', 'concat', 'sort'):
                    add(calls, {'function': owner, 'callee': ':' + node.func.id, 'line': _line(node, source, newlines),
                                'kind': 'method_syntax', 'confidence': 'LOW',
                                'evidence': ['receiver type and runtime method binding are unverified']})
            if type(node) is N.Assign and len(node.targets) == len(node.values) == 1 and isinstance(node.targets[0], N.Name):
                path = _path(node.values[0])
                if path in library:
                    add(calls, {'function': owner, 'callee': path, 'line': _line(node, source, newlines),
                                'kind': 'lookup_syntax', 'confidence': 'LOW',
                                'evidence': ['syntactic lookup, not proof of invocation or runtime binding']})
                if path == 'table.sort':
                    assignments.append((node.targets[0].id, node))
                if isinstance(node.values[0], N.AnonymousFunction):
                    target = _wrapper_target(node.values[0])
                    if target:
                        wrappers.append((node.targets[0].id, target, node))
        # Candidate only: no CFG/reaching-definitions proof is claimed across
        # jumps or reassignments. This can never drive a source rewrite.
        sort_registers = defaultdict(list)
        for register, lookup in assignments:
            if len(sort_registers[register]) < 20:
                sort_registers[register].append(_line(lookup, source, newlines))
        wrappers_by_register = defaultdict(list)
        for register, target, wrapper in wrappers:
            if len(wrappers_by_register[register]) < MAX_RECORDS:
                wrappers_by_register[register].append((target, wrapper))
        groups, checks = {}, 0
        for invocation in invocations:
            register, callback_reg = invocation.func.id, invocation.args[1].id
            if register not in sort_registers:
                continue
            for target, wrapper in wrappers_by_register.get(callback_reg, ()):
                checks += 1
                if checks > MAX_CANDIDATE_CHECKS:
                    if 'callback candidate search limit reached' not in warnings:
                        warnings.append('callback candidate search limit reached')
                    break
                group = (register, callback_reg, target, id(wrapper))
                if group not in groups and len(groups) >= MAX_RECORDS:
                    if 'callback record limit reached' not in warnings:
                        warnings.append('callback record limit reached')
                    break
                entry = groups.setdefault(group, (wrapper, []))
                line = _line(invocation, source, newlines)
                if line is not None and len(entry[1]) < 20 and line not in entry[1]:
                    entry[1].append(line)
            if checks > MAX_CANDIDATE_CHECKS:
                break
        for (register, callback_reg, target, _), (wrapper, call_lines) in groups.items():
            lookup_lines = [line for line in sort_registers[register] if line is not None]
            wrapper_line = _line(wrapper, source, newlines)
            evidence = ['same-function sort lookup, forwarding wrapper and call-shaped use',
                        'control flow, register definitions, closure identity and runtime binding are unverified']
            add(callbacks, {'caller': owner, 'callback': target, 'callee': 'table.sort',
                            'line': wrapper_line, 'lookup_lines': sorted(lookup_lines),
                            'candidate_call_lines': sorted(call_lines), 'confidence': 'LOW', 'evidence': evidence})
            add(proposals, {'original': target, 'proposed': 'compare_items', 'kind': 'function',
                            'confidence': 'LOW', 'line': wrapper_line, 'evidence': evidence,
                            'reason': 'possible comparator relationship, not an original name', 'applied': False})
            add(patterns, {'function': owner, 'pattern': 'possible_sort_callback', 'confidence': 'LOW',
                           'line': wrapper_line, 'evidence': evidence})
            if re.fullmatch(r'(?:prototype_\d+|r\d+|f\d+)', owner):
                add(proposals, {'original': owner, 'proposed': 'sort_items', 'kind': 'function',
                                'confidence': 'LOW', 'line': wrapper_line, 'evidence': evidence,
                                'reason': 'possible sorting-related helper; not an original name', 'applied': False})

    for function in functions:
        key = id(function)
        returns = [node for node in scopes[key] if isinstance(node, N.Return)]
        add(function_info, {'name': names[key], 'line': _line(function, source, newlines),
                            'parent': names.get(parents[key], '<chunk>'),
                            'parameters': (['self'] if isinstance(function, N.Method) else []) +
                                          [a.id if isinstance(a, N.Name) else '...' if isinstance(a, N.Varargs) else '<unknown>'
                                           for a in function.args],
                            'syntactic_return_sites': len(returns),
                            'return_arities': sorted({len(node.values) for node in returns}),
                            'evidence': ['syntax only; variable return arity, reachability and original function identity may differ']})

    # Lexical captures: only direct anonymous-function assignments or returns
    # and parent bindings declared in top-level parent statements before the
    # child expression. Inner declarations anywhere suppress ambiguous names.
    for child in functions:
        parent_id = parents[id(child)]
        parent = by_id.get(parent_id)
        if not parent or not isinstance(child, N.AnonymousFunction):
            continue
        child_span = _range(child, source)
        if not child_span:
            continue
        direct = any((type(stmt) in (N.Assign, N.LocalAssign) or isinstance(stmt, N.Return))
                     and any(value is child for value in stmt.values) for stmt in parent.body.body)
        if not direct:
            continue
        parent_params = Counter(_params(parent))
        before = Counter()
        for statement in parent.body.body:
            span = _range(statement, source)
            if span and span[1] <= child_span[0] and type(statement) is N.LocalAssign:
                before.update(t.id for t in statement.targets if isinstance(t, N.Name))
        parent_decls = bindings[parent_id]
        child_scope = scopes[id(child)]
        child_decls = bindings[id(child)]
        child_params = set(_params(child))
        nonvars = _nonvariable_names(child_scope)
        refs = {n.id for n in child_scope if isinstance(n, N.Name) and id(n) not in nonvars}
        writes = {target.id for n in child_scope if type(n) is N.Assign for target in n.targets if isinstance(target, N.Name)}
        indexed_writes = set()
        for node in child_scope:
            if type(node) is N.Assign:
                for target in node.targets:
                    if isinstance(target, N.Index):
                        base = target.value
                        while isinstance(base, N.Index):
                            base = base.value
                        if isinstance(base, N.Name):
                            indexed_writes.add(base.id)
        for name in sorted(refs):
            if (not _NAME.fullmatch(name) or name.startswith('UNRESOLVED') or name in child_decls or name in child_params):
                continue
            proven_parent = ((parent_params[name] == 1 and parent_decls[name] == 0)
                             or (before[name] == 1 and parent_decls[name] == 1 and parent_params[name] == 0))
            if proven_parent:
                add(captures, {'parent': names[parent_id], 'child': names[id(child)], 'name': name,
                               'line': _line(child, source, newlines), 'written_in_child': name in writes,
                               'indexed_write_syntax': name in indexed_writes,
                               'confidence': 'HIGH', 'evidence': ['direct lexical child references a unique earlier parent binding',
                                                                  'does not establish original VM capture identity or runtime reachability']})
                updates = [n for n in child_scope if type(n) is N.Assign and len(n.targets) == len(n.values) == 1
                           and isinstance(n.targets[0], N.Name) and n.targets[0].id == name
                           and isinstance(n.values[0], N.AddOp)
                           and any(isinstance(part, N.Name) and part.id == name
                                   for part in (n.values[0].left, n.values[0].right))]
                if updates:
                    evidence = ['direct child captures parent local and assigns an addition involving that local',
                                'syntax only; control flow, arithmetic types and original VM captures are unverified']
                    add(patterns, {'function': names[parent_id], 'pattern': 'possible_accumulator_closure',
                                   'confidence': 'LOW', 'line': _line(child, source, newlines), 'evidence': evidence})
                    if re.fullmatch(r'(?:prototype_\d+|r\d+|f\d+)', names[parent_id]):
                        add(proposals, {'original': names[parent_id], 'proposed': 'make_accumulator', 'kind': 'function',
                                        'confidence': 'LOW', 'line': _line(child, source, newlines), 'evidence': evidence,
                                        'reason': 'possible accumulator factory; not an original name', 'applied': False})

    for function in functions:
        key = id(function)
        methods = {n.func.id for n in scopes[key] if isinstance(n, N.Invoke) and isinstance(n.func, N.Name)}
        methods.update(n.idx.id for n in scopes[key] if isinstance(n, N.Index)
                       and n.notation == N.IndexNotation.DOT and isinstance(n.idx, N.Name))
        if {'gsub', 'gmatch'} <= methods:
            evidence = ['same function contains gsub and gmatch method/field syntax',
                        'receiver type, execution, pattern semantics and runtime methods are unverified']
            add(patterns, {'function': names[key], 'pattern': 'possible_string_processing', 'confidence': 'LOW',
                           'line': _line(function, source, newlines), 'evidence': evidence})
            if re.fullmatch(r'(?:prototype_\d+|r\d+|f\d+)', names[key]):
                add(proposals, {'original': names[key], 'proposed': 'process_text', 'kind': 'function',
                                'confidence': 'LOW', 'line': _line(function, source, newlines), 'evidence': evidence,
                                'reason': 'possible string processing helper; not an original name', 'applied': False})

    # Only unique prefix locals and unique parameters: shadowed bindings are
    # excluded. Value forms describe AST syntax, not a runtime type guarantee.
    for function in functions:
        key = id(function)
        nodes = scopes[key]
        declared = bindings[key]
        params = Counter(_params(function))
        prefix = []
        for stmt in function.body.body:
            if type(stmt) is not N.LocalAssign:
                break
            prefix.append(stmt)
        prefix_counts = Counter(t.id for stmt in prefix for t in stmt.targets if isinstance(t, N.Name))
        eligible = {name for name in prefix_counts if prefix_counts[name] == declared[name] == 1 and not params[name]}
        eligible |= {name for name in params if params[name] == 1 and not declared[name]}
        nonvars = _nonvariable_names(nodes)
        names_seen = Counter(n.id for n in nodes if isinstance(n, N.Name) and id(n) not in nonvars)
        writes = Counter()
        forms = defaultdict(set)
        for node in nodes:
            if type(node) in (N.Assign, N.LocalAssign) and (node.values or type(node) is N.Assign):
                for index, target in enumerate(node.targets):
                    if isinstance(target, N.Name) and target.id in eligible:
                        writes[target.id] += 1
                        if len(node.targets) == len(node.values) == 1:
                            forms[target.id].add(type(node.values[0]).__name__)
                        else:
                            forms[target.id].add('multi_assignment_or_arity_unknown')
        for name in sorted(eligible):
            if not re.fullmatch(r'(?:r\d+|arg\d+|[A-Za-z_][A-Za-z0-9_]*_value)', name):
                continue
            declared_occurrences = 1
            reads = max(0, names_seen[name] - declared_occurrences - writes[name])
            add(variables, {'function': names[key], 'name': name, 'reads_approx': reads, 'writes': writes[name],
                            'value_forms': sorted(forms[name]), 'confidence': 'LOW',
                            'evidence': ['unique parameter or prefix local; syntactic counts, not CFG liveness or runtime types']})
    if 'UNRESOLVED' in source:
        warnings.append('UNRESOLVED markers may remain (textual check); no original closure identity or equivalence established')
    return {'version': 1, 'analysis': 'static_only', 'source_modified': False,
            'limitations': ['Names are inferred, not original; reachability, environment, calls and equivalence are not proven.',
                            'Lua syntax only; this parser does not support full Luau.',
                            'Capture observations describe this reading aid, not proof of original VM upvalue semantics.'],
            'functions': function_info, 'proposals': proposals, 'calls': calls, 'callbacks': callbacks,
            'captures': captures, 'patterns': patterns, 'variables': variables, 'warnings': warnings}
