#!/usr/bin/env python3
"""Experimental source-structure passes for a separate Lua reading aid.

This is not original source or verified equivalent; never execute unknown input
or output. The existing partial-lift and bot output are not modified.
"""
import argparse
from bisect import bisect_left
import json
from collections import Counter
from pathlib import Path
import re
import sys

from antlr4 import InputStream
from luaparser import astnodes as N
from luaparser.parser.LuaLexer import LuaLexer
from cleanup import MAX_OUTPUT, _apply, _checked_parse, _walk_current_function, cleanup, validate_partial_lift, validate_control_flow
from exfuscator import Unsupported, _cli_budget, _range, _walk
from strip_comments import strip_comments

HEADER = ('-- READING AID ONLY; EQUIVALENCE NOT PROVEN.\n'
          '-- Not original source; guards, captures and effects can be unresolved.\n'
          '-- Safety barrier follows; do not execute unknown input or output.\n')
SAFETY_BARRIER = 'error("UNRESOLVED: runtime guards and environment have not been recovered")\n'
LIFTER_HEADER = ('-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n'
                 '-- EXF LIFTER REVISION: ')


def _prototype_functions(tree):
    for statement in tree.body.body:
        if (type(statement) is N.Assign and len(statement.targets) == 1
                and len(statement.values) == 1 and isinstance(statement.targets[0], N.Name)
                and re.fullmatch(r'prototype_\d+', statement.targets[0].id)
                and isinstance(statement.values[0], N.AnonymousFunction)):
            yield statement.targets[0].id, statement.values[0]


def fold(source, tree):
    """Fold a single-use local field read into the immediately following multiply.

    Only a local register used once, in the left operand of a numeric-literal
    multiply assigned to a local, is handled. Closures, comments between the
    statements and uncertain bindings prevent the rewrite. This does not model
    debug hooks/local introspection or establish equivalence to the input VM.
    """
    edits = []
    folded = 0
    skipped = 0
    skipped_details = []
    for _, function in _prototype_functions(tree):
        nodes = list(_walk(function))
        names = Counter(node.id for node in nodes if isinstance(node, N.Name))
        nested = any(node is not function and isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction))
                     for node in nodes)
        declarations = Counter()
        positions = {}
        for position, stmt in enumerate(function.body.body):
            if isinstance(stmt, N.LocalAssign):
                for target in stmt.targets:
                    if isinstance(target, N.Name):
                        declarations[target.id] += 1
                        positions[target.id] = position
        params = {arg.id for arg in function.args if isinstance(arg, N.Name)}
        body = function.body.body
        for index, first in enumerate(body[:-1]):
            if (type(first) is not N.Assign or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name)
                    or not re.fullmatch(r'r\d+', first.targets[0].id)
                    or not isinstance(first.values[0], N.Index)
                    or first.values[0].notation != N.IndexNotation.DOT
                    or not isinstance(first.values[0].value, N.Name)
                    or not isinstance(first.values[0].idx, N.Name)):
                continue
            temp = first.targets[0].id
            base = first.values[0].value.id
            second = body[index + 1]
            value = second.values[0] if type(second) is N.Assign and len(second.values) == 1 else None
            if (not isinstance(value, N.MultOp) or not isinstance(value.left, N.Name)
                    or value.left.id != temp or not isinstance(value.right, N.Number)):
                continue
            first_range = _range(first, source)
            value_range = _range(first.values[0], source)
            second_range = _range(second, source)
            use_range = _range(value.left, source)
            valid_dest = (len(second.targets) == 1 and isinstance(second.targets[0], N.Name)
                          and declarations[second.targets[0].id] == 1
                          and positions[second.targets[0].id] < index)
            valid_base = (base in params or (declarations[base] == 1 and positions[base] < index))
            if (nested or names[temp] != 3 or declarations[temp] != 1 or positions[temp] >= index
                    or not valid_base or not valid_dest or not all((first_range, value_range, second_range, use_range))
                    or not re.fullmatch(r'\s*', source[first_range[1]:second_range[0]])
                    or source[use_range[0]:use_range[1]] != temp):
                skipped += 1
                reason = []
                if nested: reason.append('nested closure')
                if names[temp] != 3: reason.append('temporary not single-use')
                if declarations[temp] != 1 or positions.get(temp, index) >= index: reason.append('temporary binding')
                if not valid_base: reason.append('base binding')
                if not valid_dest: reason.append('destination binding')
                if not all((first_range, value_range, second_range, use_range)): reason.append('token range')
                if first_range and second_range and not re.fullmatch(r'\s*', source[first_range[1]:second_range[0]]):
                    reason.append('intervening text')
                if use_range and source[use_range[0]:use_range[1]] != temp: reason.append('ambiguous use')
                line = source.count('\n', 0, first_range[0]) + 1 if first_range else None
                skipped_details.append({'line': line, 'reason': ', '.join(reason) or 'proof prerequisite'})
                continue
            edits.append((first_range[0], first_range[1], ''))
            edits.append((use_range[0], use_range[1], source[value_range[0]:value_range[1]]))
            folded += 1
    return _apply(source, edits), {'folded': folded, 'fold_skipped': skipped, 'fold_skipped_details': skipped_details}


def fold_final_copies(source, tree):
    """Remove adjacent dead local copies in completely straight-line functions.

    A target must have no later reference in the function, and neither local
    declarations inside control flow nor nested functions are permitted.
    Only direct assignment, length and single-value return uses are handled.
    """
    edits, folded = [], 0
    functions = [n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    for function in functions:
        nodes = list(_walk(function))
        if any(node is not function and isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction,
                                                          N.If, N.While, N.Repeat, N.Fornum, N.Forin,
                                                          N.Goto, N.Label, N.Break)) for node in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and isinstance(body[prefix], N.LocalAssign):
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declarations = Counter(target.id for stmt in body[:prefix] for target in stmt.targets
                               if isinstance(target, N.Name))
        params = Counter(arg.id for arg in function.args if isinstance(arg, N.Name))
        locals_ = {name for name in declarations if declarations[name] == 1 and not params[name]}
        locals_ |= {name for name in params if params[name] == 1 and not declarations[name]}
        suffix = Counter(n.id for stmt in body for n in _walk(stmt) if isinstance(n, N.Name))
        occupied = set()
        for index, first in enumerate(body[:-1]):
            for n in _walk(first):
                if isinstance(n, N.Name): suffix[n.id] -= 1
            if (index in occupied or index + 1 in occupied or type(first) is not N.Assign
                    or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name) or not isinstance(first.values[0], N.Name)):
                continue
            temp, base = first.targets[0].id, first.values[0].id
            if not re.fullmatch(r'r\d+', temp) or temp == base or temp not in locals_ or base not in locals_:
                continue
            second = body[index + 1]
            value = None
            if (type(second) is N.Assign and len(second.targets) == 1 and len(second.values) == 1
                    and isinstance(second.targets[0], N.Name) and second.targets[0].id in locals_):
                expression = second.values[0]
                if isinstance(expression, N.Name): value = expression
                elif isinstance(expression, N.ULengthOP) and isinstance(expression.operand, N.Name): value = expression.operand
            elif isinstance(second, N.Do) and len(second.body.body) == 1:
                ret = second.body.body[0]
                if isinstance(ret, N.Return) and len(ret.values) == 1 and isinstance(ret.values[0], N.Name):
                    value = ret.values[0]
            if value is None or value.id != temp:
                continue
            uses = [n for n in _walk(second) if isinstance(n, N.Name) and n.id == temp]
            if len(uses) != 1 or suffix[temp] != 1:
                continue
            first_range, second_range, use_range = _range(first, source), _range(second, source), _range(value, source)
            if (not all((first_range, second_range, use_range))
                    or not re.fullmatch(r'\s*', source[first_range[1]:second_range[0]])
                    or source[use_range[0]:use_range[1]] != temp):
                continue
            line_start = source.rfind('\n', 0, first_range[0]) + 1
            line_end = source.find('\n', first_range[1])
            if (line_end >= 0 and not source[line_start:first_range[0]].strip()
                    and not source[first_range[1]:line_end].strip()):
                deletion = (line_start, line_end + 1, '')
            else:
                deletion = (first_range[0], first_range[1], '')
            edits.extend([deletion, (use_range[0], use_range[1], base)])
            occupied.update((index, index + 1))
            folded += 1
    return _apply(source, edits), {'copies_folded': folded}


def funcs(source, tree):
    """Name an entry prototype only when its local binding cannot escape.

    A single top-level forward declaration, definition and final direct entry
    call must be its only textual occurrences; this deliberately refuses other
    prototypes, escaped function values, captures and uncertain dependencies.
    Child functions and capture cells are never moved or approximated here.
    """
    statements = tree.body.body
    candidates = list(_prototype_functions(tree))
    stats = {'functions_named': 0, 'functions_named_details': [], 'functions_skipped': 0, 'functions_skipped_details': []}
    edits = []

    def skip(name, function, reason):
        stats['functions_skipped'] += 1
        location = _range(function, source)
        line = source.count('\n', 0, location[0]) + 1 if location else None
        stats['functions_skipped_details'].append({'prototype': name, 'line': line, 'reason': reason})

    for name, function in candidates:
        # Only the entry is converted for now; no prototype references may be
        # silently re-bound and no other top-level gotos may cross its scope.
        if name != 'prototype_0':
            skip(name, function, 'child ordering, identity and captures not proven')
            continue
        occurrences = list(re.finditer(r'\b' + re.escape(name) + r'\b', source))
        if len(occurrences) != 3 or re.search(r'\bf1\b', source):
            skip(name, function, 'entry may escape or f1 may collide')
            continue
        declarations = [(i, stmt) for i, stmt in enumerate(statements)
                        if isinstance(stmt, N.LocalAssign) and not stmt.values
                        and any(isinstance(target, N.Name) and target.id == name for target in stmt.targets)]
        definitions = [(i, stmt) for i, stmt in enumerate(statements)
                       if type(stmt) is N.Assign and len(stmt.targets) == 1 and len(stmt.values) == 1
                       and isinstance(stmt.targets[0], N.Name) and stmt.targets[0].id == name
                       and stmt.values[0] is function]
        calls = [(i, stmt) for i, stmt in enumerate(statements)
                 if isinstance(stmt, N.Call) and isinstance(stmt.func, N.Name) and stmt.func.id == name]
        top_jumps = any(isinstance(node, (N.Goto, N.Label)) for stmt in statements
                        for node in _walk_current_function(stmt))
        if len(declarations) != 1 or len(definitions) != 1 or len(calls) != 1 or top_jumps:
            skip(name, function, 'entry declaration, call or control flow not proven')
            continue
        decl_i, declaration = declarations[0]
        def_i, definition = definitions[0]
        call_i, call = calls[0]
        decl_range, def_range, call_range = _range(declaration, source), _range(definition, source), _range(call, source)
        if not (decl_i < def_i < call_i == len(statements) - 1 and decl_range and def_range and call_range):
            skip(name, function, 'entry ordering or source ranges not proven')
            continue
        declaration_text = source[decl_range[0]:decl_range[1]]
        if not re.fullmatch(r'local\s+prototype_\d+(?:\s*,\s*prototype_\d+)*', declaration_text):
            skip(name, function, 'forward declaration layout not proven')
            continue
        declared = [target.id for target in declaration.targets if isinstance(target, N.Name)]
        remaining = [target for target in declared if target != name]
        prefix = re.match(r'prototype_0\s*=\s*function\b', source[def_range[0]:def_range[1]])
        call_start = call_range[0] - len(name)
        if (declared.count(name) != 1 or not prefix or call_start < 0
                or source[call_start:call_range[0]] != name
                or source[call_range[0]:call_range[1]] != '(...)'):
            skip(name, function, 'entry source layout not proven')
            continue
        edits.extend([
            (decl_range[0], decl_range[1], 'local ' + ', '.join(remaining) if remaining else ''),
            (def_range[0], def_range[0] + prefix.end(), 'local function f1'),
            (call_start, call_start + len(name), 'f1'),
        ])
        stats['functions_named'] += 1
        stats['functions_named_details'].append({'original': name, 'proposed': 'f1', 'kind': 'function',
                                                 'line': source.count('\n', 0, def_range[0]) + 1,
                                                 'evidence': 'single declaration, definition and final entry call'})
    return _apply(source, edits), stats


def _indent_moved_function(text, indent):
    """Indent a moved function without altering multiline strings or comments."""
    if not indent or not re.fullmatch(r'[ \t]+', indent):
        return text
    tokens = LuaLexer(InputStream(text)).getAllTokens()
    protected = [(token.start, token.stop + 1) for token in tokens
                 if token.type in (LuaLexer.NORMALSTRING, LuaLexer.CHARSTRING,
                                   LuaLexer.LONGSTRING, LuaLexer.COMMENT)]
    inserts = []
    interval = 0
    for match in re.finditer('\n', text):
        pos = match.end()
        if pos == len(text) or text[pos] in '\r\n':
            continue
        while interval < len(protected) and protected[interval][1] <= pos:
            interval += 1
        if interval == len(protected) or not (protected[interval][0] < pos < protected[interval][1]):
            inserts.append((pos, pos, indent))
    result = _apply(text, inserts)
    after = LuaLexer(InputStream(result)).getAllTokens()
    if [(t.type, t.text) for t in tokens if t.channel == 0] != [(t.type, t.text) for t in after if t.channel == 0]:
        return text
    return result


def inline_captured_functions(source, tree):
    """Inline an unescaped single-cell child without approximating capture state.

    Only the final-called entry may own the closure, the child's function must
    have exactly one direct call site, and its capture table may only be read
    through slot 1's cell. The shared cell itself remains unchanged.
    """
    body = tree.body.body
    entries = [(i, n) for i, n in enumerate(body)
               if isinstance(n, N.LocalFunction) and n.name.id == 'f1']
    tokens = [t for t in LuaLexer(InputStream(source)).getAllTokens() if t.channel == 0]
    counts = Counter(t.text for t in tokens)
    if (len(entries) != 1 or counts['f1'] != 2 or not body
            or not isinstance(body[-1], N.Call) or not isinstance(body[-1].func, N.Name)
            or body[-1].func.id != 'f1'):
        return source, {'closures_inlined': 0}
    parent_index, parent = entries[0]
    declarations = [(i, n) for i, n in enumerate(body) if isinstance(n, N.LocalAssign)
                    and not n.values and n.targets and all(isinstance(x, N.Name)
                    and re.fullmatch(r'prototype_\d+', x.id) for x in n.targets)]
    if len(declarations) != 1:
        return source, {'closures_inlined': 0}
    declaration_index, declaration = declarations[0]
    decl_range = _range(declaration, source)
    if not decl_range or declaration_index >= parent_index:
        return source, {'closures_inlined': 0}
    decl_text = source[decl_range[0]:decl_range[1]]
    if not re.fullmatch(r'local\s+prototype_\d+(?:\s*,\s*prototype_\d+)*', decl_text):
        return source, {'closures_inlined': 0}
    parent_nodes = list(_walk(parent))
    parent_counts = Counter(n.id for n in parent_nodes if isinstance(n, N.Name))
    defs = {n.targets[0].id: (i, n) for i, n in enumerate(body)
            if type(n) is N.Assign and len(n.targets) == 1 and isinstance(n.targets[0], N.Name)
            and len(n.values) == 1 and isinstance(n.values[0], N.AnonymousFunction)}
    edits, removed = [], set()
    for stmt in parent.body.body:
        if type(stmt) is not N.Assign or len(stmt.values) != 1 or not isinstance(stmt.values[0], N.AnonymousFunction):
            continue
        wrapper = stmt.values[0]
        if len(wrapper.args) != 1 or not isinstance(wrapper.args[0], N.Varargs) or len(wrapper.body.body) != 1:
            continue
        ret = wrapper.body.body[0]
        if not isinstance(ret, N.Return) or len(ret.values) != 1 or not isinstance(ret.values[0], N.Call):
            continue
        call = ret.values[0]
        if (not isinstance(call.func, N.Name) or call.func.id not in defs or len(call.args) != 2
                or not isinstance(call.args[0], N.Table) or not isinstance(call.args[1], N.Dots)):
            continue
        fields = call.args[0].fields
        if (len(fields) != 1 or fields[0].key is not None or not isinstance(fields[0].value, N.Name)
                or not re.fullmatch(r'__capture_cell_r\d+', fields[0].value.id)):
            continue
        name, cell = call.func.id, fields[0].value.id
        child_index, definition = defs[name]
        if (counts[name] != 3 or parent_counts[cell] != 2 or name in removed
                or child_index <= parent_index or name not in [x.id for x in declaration.targets]
                or any(isinstance(n, (N.LocalAssign, N.LocalFunction)) for n in body[parent_index + 1:child_index])):
            continue
        # Verify a single local cell declaration in the parent before its closure.
        parent_i = parent.body.body.index(stmt)
        cell_decls = [n for n in parent.body.body[:parent_i] if isinstance(n, N.LocalAssign)
                      and len(n.targets) == 1 and isinstance(n.targets[0], N.Name)
                      and n.targets[0].id == cell and len(n.values) == 1
                      and isinstance(n.values[0], N.Table)]
        if len(cell_decls) != 1:
            continue
        child = definition.values[0]
        child_range, wrapper_range, def_range = _range(child, source), _range(wrapper, source), _range(definition, source)
        if not child_range or not wrapper_range or not def_range:
            continue
        child_text = source[child_range[0]:child_range[1]]
        signature = re.match(r'function\(\s*__captures\s*,\s*', child_text)
        if not signature or re.search(r'\b' + re.escape(cell) + r'\b', child_text):
            continue
        child_tokens = [t for t in LuaLexer(InputStream(child_text)).getAllTokens() if t.channel == 0]
        cap_tokens = [i for i, t in enumerate(child_tokens) if t.text == '__captures']
        if not cap_tokens or child_tokens[cap_tokens[0]].start >= signature.end():
            continue
        cap_edits, valid = [], True
        for token_index in cap_tokens[1:]:
            sequence = child_tokens[token_index:token_index + 7]
            if [t.text for t in sequence] != ['__captures', '[', '1', ']', '[', '1', ']']:
                valid = False
                break
            start, end = sequence[0].start, sequence[3].stop + 1
            if not re.fullmatch(r'__captures\s*\[\s*1\s*\]', child_text[start:end]):
                valid = False
                break
            cap_edits.append((start, end, cell))
        if not valid or not cap_edits:
            continue
        cap_edits.append((0, signature.end(), 'function('))
        new_child = _apply(child_text, cap_edits)
        parent_line = source[source.rfind('\n', 0, wrapper_range[0]) + 1:wrapper_range[0]]
        parent_indent = re.match(r'[ \t]*', parent_line).group(0)
        definition_line = source[source.rfind('\n', 0, def_range[0]) + 1:def_range[0]]
        if definition_line == '':
            new_child = _indent_moved_function(new_child, parent_indent)
        edits.extend([(wrapper_range[0], wrapper_range[1], new_child),
                      (def_range[0], def_range[1], '')])
        removed.add(name)
    if not removed:
        return source, {'closures_inlined': 0}
    remaining = [n.id for n in declaration.targets if n.id not in removed]
    edits.append((decl_range[0], decl_range[1], 'local ' + ', '.join(remaining) if remaining else ''))
    return _apply(source, edits), {'closures_inlined': len(removed)}


def _walk_scope_including_local_functions(root):
    """Walk the current function's scope without descending into child functions."""
    stack = [root]
    while stack:
        node = stack.pop()
        if isinstance(node, N.Node):
            if isinstance(node, N.LocalFunction):
                yield node  # This declaration changes the enclosing scope.
                continue
            if isinstance(node, (N.AnonymousFunction, N.Function)):
                continue
            yield node
            stack.extend(value for key, value in vars(node).items()
                         if not key.startswith('_') and key != 'comments')
        elif isinstance(node, (tuple, list)):
            stack.extend(node)


def simplify_goto_relays(source, tree):
    """Thread closed goto-only relays and remove unreachable relay blocks.

    Require one label scope and no local declarations after the initial prefix.
    Nested function bodies have independent label/local scopes and are analyzed
    separately; their presence alone is not a reason to reject the parent.
    """
    edits, removed, redirected = [], 0, 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        body = function.body.body
        if not _range(function, source):
            continue
        prefix = 0
        while prefix < len(body) and isinstance(body[prefix], N.LocalAssign):
            prefix += 1
        executable = body[prefix:]
        if any(isinstance(n, (N.LocalAssign, N.LocalFunction))
               for stmt in executable for n in _walk_scope_including_local_functions(stmt)):
            continue
        nodes = [n for stmt in body for n in _walk_current_function(stmt)]
        labels = [n for n in nodes if isinstance(n, N.Label)]
        top_labels = [n for n in body if isinstance(n, N.Label)]
        label_names = [n.id.id for n in labels]
        if len(labels) != len(top_labels) or len(label_names) != len(set(label_names)):
            continue
        known = set(label_names)
        gotos = [n for n in nodes if isinstance(n, N.Goto)]
        if any(node.label.id not in known for node in gotos):
            continue
        relays = {}
        for i in range(1, len(body) - 1):
            label, jump, previous = body[i], body[i + 1], body[i - 1]
            if not isinstance(label, N.Label) or not isinstance(jump, N.Goto):
                continue
            terminates = (isinstance(previous, N.Goto) or
                          (isinstance(previous, N.Do) and len(previous.body.body) == 1
                           and isinstance(previous.body.body[0], N.Return)))
            if terminates and re.fullmatch(r'pc_\d+', label.id.id):
                relays[label.id.id] = (label, jump)

        def destination(name):
            seen = set()
            while name in relays:
                if name in seen:
                    return None
                seen.add(name)
                name = relays[name][1].label.id
            return name

        eligible = {name: destination(name) for name in relays if destination(name) is not None}
        if not eligible:
            continue
        relay_gotos = {id(relays[name][1]) for name in eligible}
        function_edits, safe = [], True
        for jump in gotos:
            if jump.label.id not in eligible or id(jump) in relay_gotos:
                continue
            bounds = _range(jump, source)
            if not bounds or not re.fullmatch(r'goto\s+' + re.escape(jump.label.id), source[bounds[0]:bounds[1]]):
                safe = False
                break
            function_edits.append((*bounds, 'goto ' + eligible[jump.label.id]))
        for name in eligible:
            for node in relays[name]:
                bounds = _range(node, source)
                if not bounds:
                    safe = False
                    break
                function_edits.append((*bounds, ''))
        if safe:
            edits.extend(function_edits)
            removed += len(eligible)
            redirected += len(function_edits) - 2 * len(eligible)
    return _apply(source, edits), {'goto_relays_removed': removed, 'goto_edges_redirected': redirected}


def remove_unreferenced_labels(source, tree):
    """Remove only standalone labels with no same-function goto reference.

    Unknown markers and nested functions prevent the transformation: source
    syntax alone cannot account for hidden VM edges or cross-scope ambiguity.
    A whole-tree parse and scope validation must still succeed afterward.
    """
    edits, removed = [], 0
    functions = (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method)))
    for function in functions:
        bounds = _range(function, source)
        if not bounds or 'UNRESOLVED' in source[bounds[0]:bounds[1]]:
            continue
        nodes = list(_walk(function))
        if any(n is not function and isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method)) for n in nodes):
            continue
        goto_names = {n.label.id for n in nodes if isinstance(n, N.Goto)}
        for label in (n for n in nodes if isinstance(n, N.Label) and n.id.id not in goto_names):
            span = _range(label, source)
            if not span or source[span[0]:span[1]] != '::' + label.id.id + '::':
                continue
            start = source.rfind('\n', 0, span[0]) + 1
            end = source.find('\n', span[1])
            if end < 0 or source[start:span[0]].strip() or source[span[1]:end].strip():
                continue
            edits.append((start, end + 1, ''))
            removed += 1
    if not edits:
        return source, {'unreferenced_labels_removed': 0}
    candidate = _apply(source, edits)
    try:
        validate_control_flow(_checked_parse(candidate), 'lua54')
    except Unsupported:
        return source, {'unreferenced_labels_removed': 0}
    return candidate, {'unreferenced_labels_removed': removed}


def _dispatcher_action_text(node, source):
    """Copy an assignment or unambiguous standalone call without evaluation.

    luaparser often gives a standalone Call a range beginning at its arguments,
    not its callee. Recover only a single identifier call with an exact prefix;
    do not guess for parenthesized, indexed or multi-statement call layouts.
    """
    span = _range(node, source)
    if not span:
        raise ValueError('statement range')
    if type(node) is N.Assign:
        return source[span[0]:span[1]]
    if type(node) is N.Call and isinstance(node.func, N.Name) and not node.func.wrapped:
        line_start = source.rfind('\n', 0, span[0]) + 1
        line_end = source.find('\n', span[1])
        if line_end < 0:
            line_end = len(source)
        prefix = source[line_start:span[0]]
        if (prefix.strip() != node.func.id or source[span[1]:line_end].strip()
                or not re.fullmatch(r'[ \t]*' + re.escape(node.func.id) + r'[ \t]*', prefix)):
            raise ValueError('standalone call layout not proven')
        return source[line_start:span[1]].strip()
    if type(node) is N.Invoke and isinstance(node.source, N.Name) and isinstance(node.func, N.Name):
        line_start = source.rfind('\n', 0, span[0]) + 1
        line_end = source.find('\n', span[1])
        if line_end < 0:
            line_end = len(source)
        if source[line_start:span[0]].strip() or source[span[1]:line_end].strip():
            raise ValueError('standalone method call layout not proven')
        return source[span[0]:span[1]]
    raise ValueError('non-assignment action or call binding not proven')


def _dispatcher_assignment_comments(source, loop, bounds):
    """Associate only unambiguous single-line trailing assignment comments.

    Any other comment layout is refused: comments must not be detached from
    conditions, transitions, metadata, or strings when states are moved.
    """
    lexer = LuaLexer(InputStream(source[bounds[0]:bounds[1]]))
    tokens = lexer.getAllTokens()
    if ''.join(token.text for token in tokens) != source[bounds[0]:bounds[1]]:
        raise ValueError('dispatcher tokenization incomplete')
    comments = [token for token in tokens if token.type in (LuaLexer.COMMENT, LuaLexer.LINE_COMMENT)]
    assignments = []
    for node in _walk(loop):
        if type(node) is N.Assign:
            span = _range(node, source)
            if span:
                assignments.append((span[1], span[0], node))
    assignments.sort(key=lambda item: (item[0], item[1]))
    ends = [item[0] for item in assignments]
    attached = {}
    for token in comments:
        if token.type != LuaLexer.LINE_COMMENT:
            raise ValueError('comment layout not proven')
        start, end = bounds[0] + token.start, bounds[0] + token.stop + 1
        position = bisect_left(ends, start + 1) - 1
        if position < 0:
            raise ValueError('comment layout not proven')
        stmt_end, stmt_start, stmt = assignments[position]
        gap = source[stmt_end:start]
        line_end = source.find('\n', end)
        if line_end < 0:
            line_end = len(source)
        if (id(stmt) in attached or not re.fullmatch(r'[ \t]*', gap)
                or '\n' in source[stmt_start:stmt_end]
                or source[end:line_end].strip()):
            raise ValueError('comment layout not proven')
        attached[id(stmt)] = token.text
    return attached


def unflatten_acyclic_dispatchers(source, tree):
    """Inline finite dispatcher states with proven literal transitions.

    Only top-level dispatchers with a local integer state, a dominating literal
    initialization, no inner locals/jumps/closures/loops, an acyclic state graph
    ending in returns, and at most unambiguous trailing assignment comments are
    considered. Comments must all survive once. Statements
    remain in their original order; state writes are removed only when the
    binding cannot be observed. Unknown states, expression arity and
    irreducible or cyclic flow are never guessed.
    """
    edits, rewritten, skipped, removed_writes, joins_recovered, cfg_details = [], 0, [], 0, 0, []
    forbidden = (N.LocalAssign, N.LocalFunction, N.AnonymousFunction, N.Function,
                 N.Goto, N.Label, N.Break, N.Repeat, N.Fornum, N.Forin)
    functions = [n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    for function in functions:
        body = function.body.body
        prefix = 0
        while prefix < len(body) and isinstance(body[prefix], N.LocalAssign):
            prefix += 1
        declared = Counter(target.id for stmt in body[:prefix] for target in stmt.targets
                           if isinstance(target, N.Name))
        params = Counter(arg.id for arg in function.args if isinstance(arg, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        ambiguous_locals = (any(isinstance(stmt, N.LocalFunction) for stmt in body[prefix:])
                            or any(isinstance(n, (N.LocalAssign, N.Fornum, N.Forin))
                                   for stmt in body[prefix:] for n in _walk_current_function(stmt)))
        for index, loop in enumerate(body):
            if (not isinstance(loop, N.While) or not isinstance(loop.test, N.TrueExpr)
                    or len(loop.body.body) != 1 or not isinstance(loop.body.body[0], N.If)):
                continue
            bounds = _range(loop, source)
            line = source.count('\n', 0, bounds[0]) + 1 if bounds else None
            try:
                if ambiguous_locals:
                    raise ValueError('additional local bindings or loop variables')
                if not bounds or index == 0:
                    raise ValueError('source ranges')
                if any(isinstance(n, forbidden) or (n is not loop and isinstance(n, N.While))
                       for n in _walk(loop)):
                    raise ValueError('nested scope, closure, jump or loop')
                attached_comments = _dispatcher_assignment_comments(source, loop, bounds)
                initial = body[index - 1]
                if (type(initial) is not N.Assign or len(initial.targets) != 1 or len(initial.values) != 1
                        or not isinstance(initial.targets[0], N.Name)
                        or not isinstance(initial.values[0], N.Number)):
                    raise ValueError('initial state is not a literal assignment')
                state, initial_value = initial.targets[0].id, initial.values[0].n
                if (state not in locals_ or not isinstance(initial_value, int) or isinstance(initial_value, bool)
                        or abs(initial_value) > 2 ** 53):
                    raise ValueError('state binding or integer value not proven')
                states = {}
                branch = loop.body.body[0]
                while isinstance(branch, (N.If, N.ElseIf)):
                    test = branch.test
                    if (not isinstance(test, N.EqToOp) or not isinstance(test.left, N.Name)
                            or test.left.id != state or not isinstance(test.right, N.Number)
                            or not isinstance(test.right.n, int) or isinstance(test.right.n, bool)
                            or abs(test.right.n) > 2 ** 53 or test.right.n in states):
                        raise ValueError('state comparison not a unique literal')
                    states[test.right.n] = branch.body.body
                    if len(states) > 64:
                        raise ValueError('too many states')
                    branch = branch.orelse
                if not isinstance(branch, N.Block) or len(branch.body) != 1:
                    raise ValueError('unknown-state fallback is not a simple return')
                fallback = branch.body[0]
                if (not isinstance(fallback, N.Do) or len(fallback.body.body) != 1
                        or not isinstance(fallback.body.body[0], N.Return) or fallback.body.body[0].values):
                    raise ValueError('unknown-state fallback is not a simple return')
                state_nodes = [n for statements in states.values() for stmt in statements for n in _walk(stmt)]
                state_refs = sum(isinstance(n, N.Name) and n.id == state for n in state_nodes)
                state_writes = [n for n in state_nodes if type(n) is N.Assign and len(n.targets) == 1
                                and isinstance(n.targets[0], N.Name) and n.targets[0].id == state]
                outside = [stmt for i, stmt in enumerate(body) if i >= prefix and i not in (index - 1, index)]
                # Prefix declarations can create closures capturing the state;
                # their initializers must be checked, not just later statements.
                prefix_values = [value for stmt in body[:prefix] for value in (stmt.values or [])]
                unused_state = (state_refs == len(state_writes) and state_writes
                                and not any(id(write) in attached_comments for write in state_writes)
                                and not any(isinstance(n, N.Name) and n.id == state
                                            for stmt in outside + prefix_values for n in _walk(stmt))
                                and all(len(write.values) == 1 and (
                                    isinstance(write.values[0], N.Number) or
                                    (isinstance(write.values[0], N.Name) and write.values[0].id in locals_))
                                        for write in state_writes))
                line_start = source.rfind('\n', 0, bounds[0]) + 1
                original_indent = source[line_start:bounds[0]]
                if not re.fullmatch(r'[ \t]*', original_indent):
                    raise ValueError('dispatcher layout')
                # Some earlier lifted-state output starts the while in column
                # zero even inside a function. Restore the adjacent initial
                # assignment's indentation without changing string contents.
                indent = original_indent
                initial_span = _range(initial, source)
                if not indent and initial_span:
                    initial_start = source.rfind('\n', 0, initial_span[0]) + 1
                    initial_indent = source[initial_start:initial_span[0]]
                    if re.fullmatch(r'[ \t]+', initial_indent):
                        indent = initial_indent
                budget = [0]
                omitted = [0]
                joined = [0]
                reachable = set()
                comments_emitted = Counter()

                def source_text(node):
                    span = _range(node, source)
                    if not span:
                        raise ValueError('statement range')
                    return source[span[0]:span[1]]

                def action(stmt, depth):
                    budget[0] += 1
                    if budget[0] > 512:
                        raise ValueError('expanded dispatcher limit')
                    if (unused_state and type(stmt) is N.Assign and len(stmt.targets) == 1
                            and isinstance(stmt.targets[0], N.Name) and stmt.targets[0].id == state):
                        omitted[0] += 1
                        return None
                    pad = indent + '  ' * depth
                    text = _dispatcher_action_text(stmt, source)
                    if id(stmt) in attached_comments:
                        comments_emitted[id(stmt)] += 1
                        text += ' ' + attached_comments[id(stmt)]
                    return pad + _indent_moved_function(text, pad)

                def actions(stmts, depth):
                    return [line for stmt in stmts if (line := action(stmt, depth)) is not None]

                def next_state(stmts):
                    last = stmts[-1]
                    if (type(last) is not N.Assign or len(last.targets) != 1 or len(last.values) != 1
                            or not isinstance(last.targets[0], N.Name) or last.targets[0].id != state):
                        return None
                    value = last.values[0]
                    if isinstance(value, N.Number):
                        return value.n if isinstance(value.n, int) and not isinstance(value.n, bool) else None
                    if not isinstance(value, N.Name) or value.id not in locals_ or len(stmts) < 2:
                        return None
                    previous = stmts[-2]
                    if (type(previous) is not N.Assign or len(previous.targets) != 1 or len(previous.values) != 1
                            or not isinstance(previous.targets[0], N.Name) or previous.targets[0].id != value.id
                            or not isinstance(previous.values[0], N.Number)):
                        return None
                    number = previous.values[0].n
                    return number if isinstance(number, int) and not isinstance(number, bool) else None

                def render_state(number, seen, depth):
                    if number in seen:
                        raise ValueError('cyclic state transition')
                    if number not in states:
                        raise ValueError('transition to unknown state')
                    if depth > 64 or len(seen) > 64:
                        raise ValueError('dispatcher recursion limit')
                    reachable.add(number)
                    return render_block(states[number], seen | {number}, depth)

                def render_block(stmts, seen, depth):
                    if depth > 64:
                        raise ValueError('dispatcher nesting limit')
                    if not stmts:
                        raise ValueError('empty state or branch')
                    terminal = stmts[-1]
                    pad = indent + '  ' * depth
                    if isinstance(terminal, N.If):
                        if not isinstance(terminal.orelse, N.Block):
                            raise ValueError('conditional transition without else')
                        cond = _range(terminal.test, source)
                        term = _range(terminal, source)
                        if not cond or not term or not re.fullmatch(r'if\s+', source[term[0]:cond[0]]):
                            raise ValueError('conditional expression range')
                        lines = actions(stmts[:-1], depth)
                        lines.append(pad + 'if ' + source[cond[0]:cond[1]] + ' then')
                        yes, no = terminal.body.body, terminal.orelse.body
                        # A shared literal successor is a proven diamond join.
                        # Keep both arm effects and transition writes in place;
                        # emit the common continuation only once after the if.
                        yes_target = next_state(yes) if yes else None
                        no_target = next_state(no) if no else None
                        shared_target = yes_target if yes_target is not None and yes_target == no_target else None
                        yes_actions, no_actions = yes, no
                        join_seen = seen
                        # Also accept a diamond whose two distinct successor
                        # states each contain only actions and an unconditional
                        # transition to the same next state.
                        if (shared_target is None and yes_target is not None and no_target is not None
                                and yes_target != no_target and yes_target not in seen and no_target not in seen
                                and yes_target in states and no_target in states):
                            yes_block, no_block = states[yes_target], states[no_target]
                            allowed = (N.Assign, N.Call, N.Invoke)
                            if (yes_block and no_block and all(type(stmt) in allowed for stmt in yes_block + no_block)):
                                yes_join, no_join = next_state(yes_block), next_state(no_block)
                                if yes_join is not None and yes_join == no_join:
                                    shared_target = yes_join
                                    yes_actions, no_actions = yes + yes_block, no + no_block
                                    join_seen = seen | {yes_target, no_target}
                                    reachable.update((yes_target, no_target))
                        shared = shared_target is not None
                        lines.extend(actions(yes_actions, depth + 1) if shared else render_block(yes, seen, depth + 1))
                        lines.append(pad + 'else')
                        lines.extend(actions(no_actions, depth + 1) if shared else render_block(no, seen, depth + 1))
                        lines.append(pad + 'end')
                        if shared:
                            joined[0] += 1
                            lines.extend(render_state(shared_target, join_seen, depth))
                        return lines
                    if isinstance(terminal, N.Do) and len(terminal.body.body) == 1 and isinstance(terminal.body.body[0], N.Return):
                        lines = actions(stmts[:-1], depth)
                        lines.append(pad + _indent_moved_function(source_text(terminal), pad))
                        return lines
                    if isinstance(terminal, N.Return):
                        lines = actions(stmts[:-1], depth)
                        lines.append(pad + _indent_moved_function(source_text(terminal), pad))
                        return lines
                    target = next_state(stmts)
                    if target is None:
                        raise ValueError('state transition or return not proven')
                    lines = actions(stmts, depth)
                    lines.extend(render_state(target, seen, depth))
                    return lines

                rendered = '\n'.join(render_state(initial_value, set(), 0))
                if set(comments_emitted) != set(attached_comments) or any(count != 1 for count in comments_emitted.values()):
                    raise ValueError('comment would be dropped or duplicated')
                if not rendered.startswith(indent) or len(rendered.encode('utf8')) > 128 * 1024:
                    raise ValueError('expanded dispatcher limit')
                edits.append((bounds[0], bounds[1], rendered[len(original_indent):]))
                if unused_state:
                    initial_range = _range(initial, source)
                    if initial_range:
                        initial_line = source.rfind('\n', 0, initial_range[0]) + 1
                        initial_end = source.find('\n', initial_range[1])
                        if (initial_end >= 0 and not source[initial_line:initial_range[0]].strip()
                                and not source[initial_range[1]:initial_end].strip()):
                            edits.append((initial_line, initial_end + 1, ''))
                            omitted[0] += 1
                    removed_writes += omitted[0]
                joins_recovered += joined[0]
                cfg_details.append({'line': line, 'entry': initial_value,
                                    'reachable_overapprox': sorted(reachable),
                                    'unreachable_proven': sorted(set(states) - reachable)})
                rewritten += 1
            except ValueError as exc:
                skipped.append({'line': line, 'reason': str(exc)})
    return _apply(source, edits), {'dispatchers_unflattened': rewritten,
                                  'dispatcher_diamond_joins_recovered': joins_recovered,
                                  'dispatcher_cfg_details': cfg_details,
                                  'dispatcher_state_writes_removed': removed_writes,
                                  'dispatcher_skipped_details': skipped}


def reconstruct_cyclic_dispatchers(source, tree):
    """Rebuild one closed three-state loop without removing state writes.

    A literal initialization enters HEAD; a conditional chooses BODY or EXIT;
    BODY unconditionally writes HEAD and EXIT returns. The exact state writes,
    condition, action order, call lookup and return values are retained. No
    unresolved state is removed: every next dispatcher state is proven literal.
    Other cycles, inner scopes, dynamic transitions and ambiguous source layouts
    stay intact. As with the existing reading aid, debug hooks/introspection and
    equivalence to the original VM are not modeled.
    """
    edits, rebuilt, skipped, loops_recovered, writes_removed = [], 0, [], 0, 0
    forbidden = (N.LocalAssign, N.LocalFunction, N.AnonymousFunction, N.Function, N.Method,
                 N.Goto, N.Label, N.Break, N.Repeat, N.Fornum, N.Forin)
    functions = [n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    for function in functions:
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        ambiguous_locals = (any(isinstance(stmt, N.LocalFunction) for stmt in body[prefix:])
                            or any(isinstance(n, (N.LocalAssign, N.Fornum, N.Forin))
                                   for stmt in body[prefix:] for n in _walk_current_function(stmt)))
        for index, loop in enumerate(body):
            if (not isinstance(loop, N.While) or not isinstance(loop.test, N.TrueExpr)
                    or len(loop.body.body) != 1 or not isinstance(loop.body.body[0], N.If)):
                continue
            bounds = _range(loop, source)
            line = source.count('\n', 0, bounds[0]) + 1 if bounds else None
            try:
                if ambiguous_locals:
                    raise ValueError('additional local bindings or loop variables')
                if not bounds or index == 0 or '--' in source[bounds[0]:bounds[1]]:
                    raise ValueError('comments or source ranges')
                if any(isinstance(n, forbidden) or (n is not loop and isinstance(n, N.While)) for n in _walk(loop)):
                    raise ValueError('nested scope, closure, jump or loop')
                initial = body[index - 1]
                if (type(initial) is not N.Assign or len(initial.targets) != 1 or len(initial.values) != 1
                        or not isinstance(initial.targets[0], N.Name) or not isinstance(initial.values[0], N.Number)):
                    raise ValueError('initial state is not a literal assignment')
                state, start = initial.targets[0].id, initial.values[0].n
                if (state not in locals_ or not isinstance(start, int) or isinstance(start, bool) or abs(start) > 2 ** 53):
                    raise ValueError('state binding or integer value not proven')
                states = {}
                branch = loop.body.body[0]
                while isinstance(branch, (N.If, N.ElseIf)):
                    test = branch.test
                    if (not isinstance(test, N.EqToOp) or not isinstance(test.left, N.Name) or test.left.id != state
                            or not isinstance(test.right, N.Number) or not isinstance(test.right.n, int)
                            or isinstance(test.right.n, bool) or abs(test.right.n) > 2 ** 53
                            or test.right.n in states):
                        raise ValueError('state comparison not a unique literal')
                    states[test.right.n] = branch.body.body
                    if len(states) > 3:
                        raise ValueError('not a closed three-state loop')
                    branch = branch.orelse
                if len(states) != 3 or start not in states or not isinstance(branch, N.Block) or len(branch.body) != 1:
                    raise ValueError('not a closed three-state loop')
                fallback = branch.body[0]
                if (not isinstance(fallback, N.Do) or len(fallback.body.body) != 1
                        or not isinstance(fallback.body.body[0], N.Return) or fallback.body.body[0].values):
                    raise ValueError('unknown-state fallback is not a simple return')

                def literal_write(stmt):
                    if (type(stmt) is not N.Assign or len(stmt.targets) != 1 or len(stmt.values) != 1
                            or not isinstance(stmt.targets[0], N.Name) or stmt.targets[0].id != state
                            or not isinstance(stmt.values[0], N.Number)):
                        return None
                    number = stmt.values[0].n
                    return number if isinstance(number, int) and not isinstance(number, bool) and abs(number) <= 2 ** 53 else None

                head = states[start]
                if not head or not isinstance(head[-1], N.If) or not isinstance(head[-1].orelse, N.Block):
                    raise ValueError('head is not a complete conditional transition')
                test = head[-1]
                yes, no = test.body.body, test.orelse.body
                if len(yes) != 1 or len(no) != 1:
                    raise ValueError('conditional transition has extra effects')
                body_state, exit_state = literal_write(yes[0]), literal_write(no[0])
                if (body_state is None or exit_state is None or len({start, body_state, exit_state}) != 3
                        or body_state not in states or exit_state not in states):
                    raise ValueError('conditional targets are not closed literals')
                loop_body, exit_body = states[body_state], states[exit_state]
                if not loop_body or literal_write(loop_body[-1]) != start:
                    raise ValueError('unconditional backedge not proven')
                if not exit_body:
                    raise ValueError('exit return not proven')
                terminal = exit_body[-1]
                ret = terminal.body.body[0] if isinstance(terminal, N.Do) and len(terminal.body.body) == 1 else terminal
                if not isinstance(ret, N.Return):
                    raise ValueError('exit return not proven')
                test_span, cond_span = _range(test, source), _range(test.test, source)
                return_span = _range(terminal, source)
                if (not test_span or not cond_span or not return_span
                        or not re.fullmatch(r'if\s+', source[test_span[0]:cond_span[0]])):
                    raise ValueError('condition or return source range')
                indent = source[source.rfind('\n', 0, bounds[0]) + 1:bounds[0]]
                if not re.fullmatch(r'[ \t]*', indent):
                    raise ValueError('dispatcher layout')
                action_count = len(head) + len(loop_body) + len(exit_body) + 2
                if action_count > 256:
                    raise ValueError('expanded dispatcher limit')

                def actions(statements, depth):
                    pad = indent + '  ' * depth
                    return [pad + _indent_moved_function(_dispatcher_action_text(stmt, source), pad) for stmt in statements]

                # Compact to while <condition> only if the state cannot be
                # observed anywhere, including by a closure in a prefix value.
                prefix_values = [value for stmt in body[:prefix] for value in (stmt.values or [])]
                outside = [stmt for i, stmt in enumerate(body) if i >= prefix and i not in (index - 1, index)]
                relevant = prefix_values + outside + [test.test] + head[:-1] + loop_body[:-1] + exit_body
                state_unobserved = not any(isinstance(n, N.Name) and n.id == state
                                           for stmt in relevant for n in _walk(stmt))
                initial_span = _range(initial, source)
                initial_line = source.rfind('\n', 0, initial_span[0]) + 1 if initial_span else None
                initial_end = source.find('\n', initial_span[1]) if initial_span else -1
                removable_initial = (initial_span and initial_end >= 0
                                     and not source[initial_line:initial_span[0]].strip()
                                     and not source[initial_span[1]:initial_end].strip())
                compact = not head[:-1] and state_unobserved and removable_initial
                condition_text = source[cond_span[0]:cond_span[1]]
                if compact:
                    lines = [indent + 'while ' + condition_text + ' do']
                    lines.extend(actions(loop_body[:-1], 1))
                    lines.append(indent + 'end')
                    lines.extend(actions(exit_body[:-1], 0))
                    terminal_text = source[return_span[0]:return_span[1]]
                    if isinstance(terminal, N.Return):
                        terminal_text = 'do ' + terminal_text + ' end'
                    lines.append(indent + _indent_moved_function(terminal_text, indent))
                else:
                    lines = [indent + 'while true do']
                    lines.extend(actions(head[:-1], 1))
                    lines.append(indent + '  if ' + condition_text + ' then')
                    lines.extend(actions(yes + loop_body, 2))
                    lines.append(indent + '  else')
                    lines.extend(actions(no + exit_body[:-1], 2))
                    pad = indent + '    '
                    lines.append(pad + _indent_moved_function(source[return_span[0]:return_span[1]], pad))
                    lines.extend([indent + '  end', indent + 'end'])
                rendered = '\n'.join(lines)
                if len(rendered.encode('utf8')) > 128 * 1024:
                    raise ValueError('expanded dispatcher limit')
                edits.append((bounds[0], bounds[1], rendered[len(indent):]))
                if compact:
                    edits.append((initial_line, initial_end + 1, ''))
                    loops_recovered += 1
                    writes_removed += 4
                rebuilt += 1
            except ValueError as exc:
                skipped.append({'line': line, 'reason': str(exc)})
    return _apply(source, edits), {'cyclic_dispatchers_rebuilt': rebuilt,
                                  'cyclic_while_conditions_recovered': loops_recovered,
                                  'cyclic_state_writes_removed': writes_removed,
                                  'cyclic_dispatcher_skipped_details': skipped}


def fold_single_call_comparisons(source, tree):
    """Fold a proven one-result call and adjacent copies into an if comparison.

    The callee lookup, local argument read, call, and comparison remain in the
    same order. The call is in a comparison operand, so Lua adjusts it to one
    value just as the original single-target assignment did. No standard-global
    identity is assumed. Closures, jumps, loops, shadowing, extra uses, arity
    ambiguity and nontrivial layouts cause the whole candidate to be skipped.
    Debug/local introspection is outside this source-level model.
    """
    edits, folded, skipped = [], 0, []
    forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method, N.Goto, N.Label,
                 N.While, N.Repeat, N.Fornum, N.Forin)
    functions = [n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    for function in functions:
        nodes = list(_walk(function))
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        occupied = set()
        for index in range(prefix, len(body) - 3):
            first, second, third, branch = body[index:index + 4]
            if (any(i in occupied for i in range(index, index + 4))
                    or type(first) is not N.Assign or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name) or not isinstance(first.values[0], N.Name)
                    or not re.fullmatch(r'r\d+', first.targets[0].id)):
                continue
            temp, callee = first.targets[0].id, first.values[0].id
            if (type(second) is not N.Assign or len(second.targets) != 1 or len(second.values) != 1
                    or not isinstance(second.targets[0], N.Name) or not isinstance(second.values[0], N.Name)
                    or type(third) is not N.Assign or len(third.targets) != 1 or len(third.values) != 1
                    or not isinstance(third.targets[0], N.Name) or third.targets[0].id != temp
                    or not isinstance(third.values[0], N.Call) or not isinstance(third.values[0].func, N.Name)
                    or third.values[0].func.id != temp or len(third.values[0].args) != 1
                    or not isinstance(third.values[0].args[0], N.Name)):
                continue
            argument_temp, argument = second.targets[0].id, second.values[0].id
            call = third.values[0]
            if (not re.fullmatch(r'r\d+', argument_temp) or call.args[0].id != argument_temp
                    or not isinstance(branch, N.If) or not isinstance(branch.test, (N.EqToOp, N.NotEqToOp))
                    or not isinstance(branch.test.left, N.Name) or branch.test.left.id != temp
                    or not isinstance(branch.test.right, (N.String, N.Number, N.Nil, N.TrueExpr, N.FalseExpr))):
                continue
            ranges = [_range(stmt, source) for stmt in (first, second, third, branch, branch.test)]
            line = source.count('\n', 0, ranges[0][0]) + 1 if ranges[0] else None
            reason = None
            if (temp not in locals_ or argument_temp not in locals_ or argument not in locals_
                    or temp == argument_temp or argument in (temp, argument_temp)
                    or callee in (temp, argument_temp) or first.values[0].wrapped
                    or second.values[0].wrapped or call.func.wrapped or call.args[0].wrapped):
                reason = 'local binding or evaluation order not proven'
            elif any(isinstance(n, N.Name) and n.id in (temp, argument_temp)
                     for stmt in [branch.body, branch.orelse] + body[index + 4:] if stmt is not None for n in _walk(stmt)):
                reason = 'temporary may be observed after the comparison'
            elif not all(ranges):
                reason = 'statement ranges not proven'
            if reason:
                skipped.append({'line': line, 'reason': reason})
                continue
            a, b, c, d, cond = ranges
            first_text, second_text, third_text = (source[x[0]:x[1]] for x in (a, b, c))
            condition = source[cond[0]:cond[1]]
            if (not re.fullmatch(re.escape(temp) + r'\s*=\s*' + re.escape(callee), first_text)
                    or not re.fullmatch(re.escape(argument_temp) + r'\s*=\s*' + re.escape(argument), second_text)
                    or not re.fullmatch(re.escape(temp) + r'\s*=\s*' + re.escape(temp) + r'\s*\(\s*' + re.escape(argument_temp) + r'\s*\)', third_text)
                    or not re.match(re.escape(temp) + r'\s*(?:==|~=)', condition)
                    or '--' in condition or not re.fullmatch(r'if\s+', source[d[0]:cond[0]])
                    or not re.fullmatch(r'\s*', source[a[1]:b[0]])
                    or not re.fullmatch(r'\s*', source[b[1]:c[0]])
                    or not re.fullmatch(r'\s*', source[c[1]:d[0]])):
                skipped.append({'line': line, 'reason': 'comments, comparison or call layout not proven'})
                continue
            deletions = []
            for span in (a, b, c):
                start = source.rfind('\n', 0, span[0]) + 1
                end = source.find('\n', span[1])
                if end < 0 or source[start:span[0]].strip() or source[span[1]:end].strip():
                    deletions = []
                    break
                deletions.append((start, end + 1, ''))
            if len(deletions) != 3:
                skipped.append({'line': line, 'reason': 'standalone statement layout not proven'})
                continue
            edits.extend(deletions)
            edits.append((cond[0], cond[0] + len(temp), callee + '(' + argument + ')'))
            occupied.update(range(index, index + 4))
            folded += 1
    return _apply(source, edits), {'call_conditions_reconstructed': folded,
                                  'call_condition_skipped_details': skipped}


def fold_local_field_call_comparisons(source, tree):
    """Inline a field lookup and one-result call when both temporaries die.

    Only a simple field base and a local argument are accepted; no global
    binding is assumed. Both branches must overwrite each temporary before reading it.
    Functions with closures, jumps, loops or later local declarations are
    excluded, while labels without any jumps are harmless. The lookup comment
    is retained immediately before the comparison. Debug hooks are not modeled.
    """
    forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method, N.Goto,
                 N.While, N.Repeat, N.Fornum, N.Forin)
    edits, folded = [], 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}

        def overwritten_before_read(statements, name):
            for stmt in statements:
                if not any(isinstance(n, N.Name) and n.id == name for n in _walk(stmt)):
                    continue
                return (type(stmt) is N.Assign and len(stmt.targets) == 1
                        and isinstance(stmt.targets[0], N.Name) and stmt.targets[0].id == name
                        and not any(isinstance(n, N.Name) and n.id == name
                                    for value in stmt.values for n in _walk(value)))
            return False

        occupied = set()
        for index in range(prefix, len(body) - 3):
            first, second, third, branch = body[index:index + 4]
            if (any(i in occupied for i in range(index, index + 4))
                    or type(first) is not N.Assign or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name) or not isinstance(first.values[0], N.Index)):
                continue
            temp, field = first.targets[0].id, first.values[0]
            if (not re.fullmatch(r'r\d+', temp) or field.notation != N.IndexNotation.DOT
                    or not isinstance(field.value, N.Name) or not isinstance(field.idx, N.Name)
                    or field.wrapped or field.value.wrapped):
                continue
            if (type(second) is not N.Assign or len(second.targets) != 1 or len(second.values) != 1
                    or not isinstance(second.targets[0], N.Name) or not isinstance(second.values[0], N.Name)
                    or type(third) is not N.Assign or len(third.targets) != 1 or len(third.values) != 1
                    or not isinstance(third.targets[0], N.Name) or third.targets[0].id != temp
                    or not isinstance(third.values[0], N.Call) or not isinstance(third.values[0].func, N.Name)
                    or third.values[0].func.id != temp or len(third.values[0].args) != 1
                    or not isinstance(third.values[0].args[0], N.Name)):
                continue
            argument_temp, argument, base = second.targets[0].id, second.values[0].id, field.value.id
            call = third.values[0]
            if (not re.fullmatch(r'r\d+', argument_temp) or call.args[0].id != argument_temp
                    or second.values[0].wrapped or call.func.wrapped or call.args[0].wrapped
                    or temp == argument_temp or argument in (temp, argument_temp) or base in (temp, argument_temp)
                    or any(name not in locals_ for name in (temp, argument_temp, argument))
                    or not isinstance(branch, N.If) or not isinstance(branch.orelse, N.Block)
                    or not isinstance(branch.test, (N.EqToOp, N.NotEqToOp))
                    or not isinstance(branch.test.left, N.Name) or branch.test.left.id != temp
                    or not isinstance(branch.test.right, (N.String, N.Number, N.Nil, N.TrueExpr, N.FalseExpr))):
                continue
            if not all(overwritten_before_read(arm.body, name)
                       for arm in (branch.body, branch.orelse) for name in (temp, argument_temp)):
                continue
            ranges = [_range(x, source) for x in (first, field, second, third, branch, branch.test)]
            if not all(ranges):
                continue
            a, field_span, b, c, d, cond = ranges
            field_text = source[field_span[0]:field_span[1]]
            if (not re.fullmatch(re.escape(base) + r'\s*\.\s*' + re.escape(field.idx.id), field_text)
                    or not re.fullmatch(re.escape(temp) + r'\s*=\s*' + re.escape(field_text), source[a[0]:a[1]])
                    or not re.fullmatch(re.escape(argument_temp) + r'\s*=\s*' + re.escape(argument), source[b[0]:b[1]])
                    or not re.fullmatch(re.escape(temp) + r'\s*=\s*' + re.escape(temp) + r'\s*\(\s*' + re.escape(argument_temp) + r'\s*\)', source[c[0]:c[1]])
                    or not re.match(re.escape(temp) + r'\s*(?:==|~=)', source[cond[0]:cond[1]])
                    or not re.fullmatch(r'if\s+', source[d[0]:cond[0]])
                    or not re.fullmatch(r'\s*', source[b[1]:c[0]])
                    or not re.fullmatch(r'\s*', source[c[1]:d[0]])):
                continue
            starts_ends = []
            for span in (a, b, c):
                start = source.rfind('\n', 0, span[0]) + 1
                end = source.find('\n', span[1])
                if end < 0 or source[start:span[0]].strip():
                    starts_ends = []
                    break
                starts_ends.append((start, end))
            if len(starts_ends) != 3:
                continue
            comment = source[a[1]:starts_ends[0][1]]
            if (not re.fullmatch(r'[ \t]*(?:--[^\r\n]*)?', comment)
                    or comment.lstrip().startswith('--[')
                    or source[b[1]:starts_ends[1][1]].strip() or source[c[1]:starts_ends[2][1]].strip()
                    or not re.fullmatch(r'[ \t\r\n]*', source[starts_ends[0][1] + 1:b[0]])):
                continue
            comment_line = (source[starts_ends[0][0]:a[0]] + comment.strip() + '\n') if comment.strip() else ''
            edits.extend([(starts_ends[0][0], starts_ends[0][1] + 1, comment_line),
                          (starts_ends[1][0], starts_ends[1][1] + 1, ''),
                          (starts_ends[2][0], starts_ends[2][1] + 1, ''),
                          (cond[0], cond[0] + len(temp), field_text + '(' + argument + ')')])
            occupied.update(range(index, index + 4))
            folded += 1
    return _apply(source, edits), {'field_call_conditions_reconstructed': folded}


def fold_parameter_copies(source, tree):
    """Remove an immutable local copy of a parameter in a closed lexical scope.

    Reject closures, inner declarations, labels, jumps, table constructors and
    loop variables. The register must be uninitialized, assigned exactly once
    directly from a never-written parameter, and never read before that top-level
    assignment. This is lexical substitution, not recovery of an original name.
    """
    edits, folded = [], 0
    tokens = [t for t in LuaLexer(InputStream(source)).getAllTokens() if t.channel == 0]
    starts = [t.start for t in tokens]
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        bounds = _range(function, source)
        if not bounds:
            continue
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.Table)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        params = Counter(p.id for p in function.args if isinstance(p, N.Name))
        declarations = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        assignments = {}
        for node in nodes:
            if type(node) is N.Assign:
                for target in node.targets:
                    if isinstance(target, N.Name):
                        assignments.setdefault(target.id, []).append(node)
        function_tokens = tokens[bisect_left(starts, bounds[0]):bisect_left(starts, bounds[1])]
        for declaration in body[:prefix]:
            decl = _range(declaration, source)
            names_ = [t.id for t in declaration.targets if isinstance(t, N.Name)]
            if (not decl or declaration.values or len(names_) != len(declaration.targets)
                    or not re.fullmatch(r'local\s+[A-Za-z_][A-Za-z0-9_]*(?:\s*,\s*[A-Za-z_][A-Za-z0-9_]*)*', source[decl[0]:decl[1]])):
                continue
            removed = []
            local_edits = []
            for name in names_:
                writes = assignments.get(name, [])
                if (not re.fullmatch(r'r\d+', name) or declarations[name] != 1 or params[name]
                        or len(writes) != 1):
                    continue
                assignment = writes[0]
                if (assignment not in body or len(assignment.targets) != 1 or len(assignment.values) != 1
                        or not isinstance(assignment.values[0], N.Name)):
                    continue
                arg = assignment.values[0].id
                if params[arg] != 1 or declarations[arg] or assignments.get(arg):
                    continue
                span = _range(assignment, source)
                if not span:
                    continue
                line_start = source.rfind('\n', 0, span[0]) + 1
                line_end = source.find('\n', span[1])
                if (line_end < 0 or source[line_start:span[0]].strip() or source[span[1]:line_end].strip()):
                    continue
                positions = [i for i, token in enumerate(function_tokens) if token.type == LuaLexer.NAME and token.text == name]
                if (len(positions) != sum(isinstance(n, N.Name) and n.id == name for n in nodes)
                        or any(i and function_tokens[i - 1].text in ('.', ':', '::') for i in positions)):
                    continue
                relevant = [function_tokens[i] for i in positions
                            if not (decl[0] <= function_tokens[i].start < decl[1])
                            and not (span[0] <= function_tokens[i].start < span[1])]
                if any(token.start < span[1] for token in relevant):
                    continue
                local_edits.append((line_start, line_end + 1, ''))
                local_edits.extend((token.start, token.stop + 1, arg) for token in relevant)
                removed.append(name)
            if removed:
                keep = [name for name in names_ if name not in removed]
                if keep:
                    edits.append((decl[0], decl[1], 'local ' + ', '.join(keep)))
                else:
                    start = source.rfind('\n', 0, decl[0]) + 1
                    end = source.find('\n', decl[1])
                    if end < 0 or source[start:decl[0]].strip() or source[decl[1]:end].strip():
                        continue
                    edits.append((start, end + 1, ''))
                edits.extend(local_edits)
                folded += len(removed)
    return _apply(source, edits), {'parameter_copies_folded': folded}


def fold_adjacent_field_bases(source, tree):
    """Inline adjacent local copies used as a dot-field base when dead afterwards.

    No intervening evaluation is reordered: the base is a local and the field
    lookup stays in the next statement. Only top-level adjacent assignments
    in functions without nested scopes, closures, tables or jumps are handled.
    A later overwrite must itself be unconditional and not read the old value.
    """
    edits, folded = [], 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.Table, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        occupied = set()
        for index in range(prefix, len(body) - 1):
            first, second = body[index:index + 2]
            if (index in occupied or index + 1 in occupied or type(first) is not N.Assign
                    or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name) or not isinstance(first.values[0], N.Name)):
                continue
            temp, base = first.targets[0].id, first.values[0].id
            if not re.fullmatch(r'r\d+', temp) or temp == base or temp not in locals_ or base not in locals_:
                continue
            if (type(second) is not N.Assign or len(second.targets) != 1 or len(second.values) != 1
                    or not isinstance(second.targets[0], N.Name) or second.targets[0].id not in locals_):
                continue
            value = second.values[0]
            if (not isinstance(value, N.Index) or value.notation != N.IndexNotation.DOT
                    or not isinstance(value.value, N.Name) or value.value.id != temp
                    or not isinstance(value.idx, N.Name)):
                continue
            if sum(isinstance(n, N.Name) and n.id == temp for n in _walk(second)) != 1:
                continue
            safe = True
            for statement in body[index + 2:]:
                if (type(statement) is N.Assign and len(statement.targets) == 1 and len(statement.values) == 1
                        and isinstance(statement.targets[0], N.Name) and statement.targets[0].id == temp):
                    if any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement.values[0])):
                        safe = False
                    break
                if any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement)):
                    safe = False
                    break
            if not safe:
                continue
            first_span, second_span, value_span = _range(first, source), _range(second, source), _range(value, source)
            if not all((first_span, second_span, value_span)):
                continue
            expression = source[value_span[0]:value_span[1]]
            if (not re.fullmatch(re.escape(temp) + r'\s*\.\s*' + re.escape(value.idx.id), expression)
                    or not re.fullmatch(r'\s*', source[first_span[1]:second_span[0]])):
                continue
            line_start = source.rfind('\n', 0, first_span[0]) + 1
            line_end = source.find('\n', first_span[1])
            if line_end < 0 or source[line_start:first_span[0]].strip() or source[first_span[1]:line_end].strip():
                continue
            edits.extend([(line_start, line_end + 1, ''),
                          (value_span[0], value_span[1], base + expression[len(temp):])])
            occupied.update((index, index + 1))
            folded += 1
    return _apply(source, edits), {'field_bases_folded': folded}


def fold_adjacent_field_multiply(source, tree):
    """Inline an adjacent dot-field lookup into a multiply by a literal.

    The lookup remains the first operation in the next assignment. Locals and
    liveness are checked conservatively; closures, jumps and shadowing are
    refused. Debug-hook/local introspection is outside this source-level model.
    """
    edits, folded = [], 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.Table, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        occupied = set()
        for index in range(prefix, len(body) - 1):
            first, second = body[index:index + 2]
            if (index in occupied or index + 1 in occupied or type(first) is not N.Assign
                    or len(first.targets) != 1 or len(first.values) != 1
                    or not isinstance(first.targets[0], N.Name)):
                continue
            temp, field = first.targets[0].id, first.values[0]
            if (not re.fullmatch(r'r\d+', temp) or temp not in locals_
                    or not isinstance(field, N.Index) or field.notation != N.IndexNotation.DOT
                    or not isinstance(field.value, N.Name) or field.value.id not in locals_
                    or not isinstance(field.idx, N.Name)):
                continue
            if (type(second) is not N.Assign or len(second.targets) != 1 or len(second.values) != 1
                    or not isinstance(second.targets[0], N.Name) or second.targets[0].id not in locals_):
                continue
            value = second.values[0]
            if (not isinstance(value, N.MultOp) or not isinstance(value.left, N.Name) or value.left.id != temp
                    or not isinstance(value.right, N.Number)
                    or sum(isinstance(n, N.Name) and n.id == temp for n in _walk(second)) != 1):
                continue
            safe = True
            for statement in body[index + 2:]:
                if (type(statement) is N.Assign and len(statement.targets) == 1 and len(statement.values) == 1
                        and isinstance(statement.targets[0], N.Name) and statement.targets[0].id == temp):
                    if any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement.values[0])):
                        safe = False
                    break
                if any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement)):
                    safe = False
                    break
            if not safe:
                continue
            first_span, second_span = _range(first, source), _range(second, source)
            field_span, value_span = _range(field, source), _range(value, source)
            if not all((first_span, second_span, field_span, value_span)):
                continue
            expression = source[value_span[0]:value_span[1]]
            field_text = source[field_span[0]:field_span[1]]
            if (not re.fullmatch(re.escape(temp) + r'\s*\*\s*(?:\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)', expression)
                    or not re.fullmatch(re.escape(field.value.id) + r'\s*\.\s*' + re.escape(field.idx.id), field_text)
                    or not re.fullmatch(r'\s*', source[first_span[1]:second_span[0]])):
                continue
            line_start = source.rfind('\n', 0, first_span[0]) + 1
            line_end = source.find('\n', first_span[1])
            if line_end < 0 or source[line_start:first_span[0]].strip() or source[first_span[1]:line_end].strip():
                continue
            edits.extend([(line_start, line_end + 1, ''),
                          (value_span[0], value_span[1], field_text + expression[len(temp):])])
            occupied.update((index, index + 1))
            folded += 1
    return _apply(source, edits), {'field_multiplies_folded': folded}


def remove_overwritten_literals(source, tree, *, allow_terminal=False):
    """Remove local literal stores overwritten on a straight-line path.

    When allow_terminal is set, an unconditional return that does not read the
    local also kills the store. The write must have no observable evaluation and
    no intervening read, control-flow boundary or side effect. Nested closures,
    loops, jumps, shadowing and table constructors are refused for the function.
    Debug/local introspection is outside this source-level model.
    """
    edits, removed = [], 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.Table, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        for block in (n for n in nodes if isinstance(n, N.Block)):
            statements = block.body
            for index, statement in enumerate(statements[:-1]):
                if (type(statement) is not N.Assign or len(statement.targets) != 1 or len(statement.values) != 1
                        or not isinstance(statement.targets[0], N.Name)
                        or not isinstance(statement.values[0], (N.Number, N.Nil, N.TrueExpr, N.FalseExpr))):
                    continue
                name = statement.targets[0].id
                if name not in locals_ or not re.fullmatch(r'r\d+', name):
                    continue
                overwritten = False
                for later in statements[index + 1:]:
                    ret = later.body.body[0] if (isinstance(later, N.Do) and len(later.body.body) == 1) else later
                    if allow_terminal and isinstance(ret, N.Return):
                        overwritten = not any(isinstance(n, N.Name) and n.id == name for n in _walk(ret))
                        break
                    if (type(later) is not N.Assign or len(later.targets) != 1 or len(later.values) != 1
                            or not isinstance(later.targets[0], N.Name) or later.targets[0].id not in locals_
                            or not isinstance(later.values[0], (N.Name, N.Number, N.Nil, N.TrueExpr, N.FalseExpr))):
                        break
                    reads = [n.id for n in _walk(later.values[0]) if isinstance(n, N.Name)]
                    if name in reads:
                        break
                    if later.targets[0].id == name:
                        overwritten = True
                        break
                if not overwritten:
                    continue
                span = _range(statement, source)
                if not span:
                    continue
                start = source.rfind('\n', 0, span[0]) + 1
                end = source.find('\n', span[1])
                if end >= 0 and not source[start:span[0]].strip() and not source[span[1]:end].strip():
                    edits.append((start, end + 1, ''))
                    removed += 1
    return _apply(source, edits), {'overwritten_literals_removed': removed}


def loops2(source, tree):
    """Recover one narrow, closed label/conditional/backedge as a while loop.

    Only a simple name condition is accepted. No other edge may target either
    boundary and the body must contain no local declarations, closures, loops,
    labels, jumps, breaks or returns. This intentionally leaves richer CFGs.
    """
    edits = []
    rebuilt = 0
    skipped = []
    functions = [node for node in _walk(tree)
                 if isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    for function in functions:
        body = function.body.body
        function_range = _range(function, source)
        if not function_range:
            continue
        function_text = source[function_range[0]:function_range[1]]
        for index, label in enumerate(body):
            if not isinstance(label, N.Label) or not re.fullmatch(r'pc_\d+', label.id.id):
                continue
            line_range = _range(label, source)
            line = source.count('\n', 0, line_range[0]) + 1 if line_range else None
            if index + 1 >= len(body):
                continue
            test = body[index + 1]
            if (not isinstance(test, N.If) or test.orelse is not None
                    or not isinstance(test.test, N.ULNotOp)
                    or not isinstance(test.test.operand, N.Name)
                    or len(test.body.body) != 1 or not isinstance(test.body.body[0], N.Goto)):
                continue
            exit_name = test.body.body[0].label.id
            closing = None
            for j in range(index + 2, len(body) - 1):
                if (isinstance(body[j], N.Goto) and body[j].label.id == label.id.id
                        and isinstance(body[j + 1], N.Label) and body[j + 1].id.id == exit_name):
                    closing = j
                    break
            if closing is None or exit_name == label.id.id:
                skipped.append({'line': line, 'reason': 'closed backedge and exit not proven'})
                continue
            segment = body[index + 2:closing]
            forbidden = (N.LocalAssign, N.LocalFunction, N.AnonymousFunction, N.Function,
                         N.Goto, N.Label, N.Break, N.Return, N.While, N.Repeat, N.Fornum, N.Forin)
            if (not segment or any(isinstance(node, forbidden) for stmt in segment for node in _walk(stmt))
                    or len(re.findall(r'\b' + re.escape(label.id.id) + r'\b', function_text)) != 2
                    or len(re.findall(r'\b' + re.escape(exit_name) + r'\b', function_text)) != 2):
                skipped.append({'line': line, 'reason': 'body scope, control flow or incoming edges not proven'})
                continue
            ranges = [_range(item, source) for item in (label, test, test.test.operand, body[closing], body[closing + 1])]
            if not all(ranges):
                skipped.append({'line': line, 'reason': 'source ranges not proven'})
                continue
            lr, tr, condition, back, end = ranges
            raw = source[lr[0]:end[1]]
            if '--' in raw or not re.fullmatch(r'\s*', source[lr[1]:tr[0]]):
                skipped.append({'line': line, 'reason': 'intervening comments or tokens'})
                continue
            indentation = source[source.rfind('\n', 0, lr[0]) + 1:lr[0]]
            if not re.fullmatch(r'[ \t]*', indentation):
                skipped.append({'line': line, 'reason': 'label layout not proven'})
                continue
            body_text = source[tr[1]:back[0]]
            replacement = 'while ' + source[condition[0]:condition[1]] + ' do' + body_text + 'end'
            edits.append((lr[0], end[1], replacement))
            rebuilt += 1
            break
    return _apply(source, edits), {'loops2_rebuilt': rebuilt, 'loops2_skipped_details': skipped}


def simplify_boolean_returns(source, tree):
    """Return a comparison directly instead of assigning and returning booleans.

    Both branches must assign opposite literal booleans to the same unshadowed
    local and immediately return it. Conditions are restricted to Lua comparison
    operators, which themselves produce booleans. Reject closures and jumps so
    the omitted local assignments cannot be observed. Debug/local introspection
    is outside this reading-aid model.
    """
    edits, simplified = [], 0
    comparisons = (N.EqToOp, N.NotEqToOp, N.LessThanOp, N.LessOrEqThanOp,
                   N.GreaterThanOp, N.GreaterOrEqThanOp)
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}

        def branch_result(block):
            if not isinstance(block, N.Block) or len(block.body) != 2:
                return None
            assign, ret = block.body
            if (type(assign) is not N.Assign or len(assign.targets) != 1 or len(assign.values) != 1
                    or not isinstance(assign.targets[0], N.Name)
                    or not isinstance(assign.values[0], (N.TrueExpr, N.FalseExpr))):
                return None
            if isinstance(ret, N.Do) and len(ret.body.body) == 1:
                ret = ret.body.body[0]
            if (not isinstance(ret, N.Return) or len(ret.values) != 1
                    or not isinstance(ret.values[0], N.Name) or ret.values[0].id != assign.targets[0].id):
                return None
            return assign.targets[0].id, isinstance(assign.values[0], N.TrueExpr)

        for node in nodes:
            if not isinstance(node, N.If) or not isinstance(node.test, comparisons):
                continue
            left, right = branch_result(node.body), branch_result(node.orelse)
            if not left or not right or left[0] != right[0] or left[0] not in locals_ or left[1] == right[1]:
                continue
            span, condition = _range(node, source), _range(node.test, source)
            if not span or not condition or '--' in source[span[0]:span[1]]:
                continue
            expr = source[condition[0]:condition[1]]
            if not left[1]:
                expr = 'not (' + expr + ')'
            edits.append((span[0], span[1], 'do return ' + expr + ' end'))
            simplified += 1
    return _apply(source, edits), {'boolean_returns_simplified': simplified}


def fold_return_comparison_copies(source, tree):
    """Fold two adjacent local copies immediately returned as a comparison.

    Only distinct local bindings with no cross-dependencies are handled. The
    return terminates the function, and closures, shadowing, loops and jumps
    are refused. Lua debug/local introspection is not modeled.
    """
    edits, folded = [], 0
    comparisons = (N.EqToOp, N.NotEqToOp, N.LessThanOp, N.LessOrEqThanOp,
                   N.GreaterThanOp, N.GreaterOrEqThanOp)
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}
        for block in (n for n in nodes if isinstance(n, N.Block)):
            statements = block.body
            for index in range(len(statements) - 2):
                first, second, terminal = statements[index:index + 3]
                if any(type(stmt) is not N.Assign or len(stmt.targets) != 1 or len(stmt.values) != 1
                       or not isinstance(stmt.targets[0], N.Name) or not isinstance(stmt.values[0], N.Name)
                       for stmt in (first, second)):
                    continue
                temp1, base1 = first.targets[0].id, first.values[0].id
                temp2, base2 = second.targets[0].id, second.values[0].id
                if ({temp1, temp2, base1, base2} - locals_ or temp1 == temp2
                        or temp1 in (base1, base2) or temp2 in (base1, base2)
                        or not re.fullmatch(r'r\d+', temp1) or not re.fullmatch(r'r\d+', temp2)):
                    continue
                ret = terminal.body.body[0] if (isinstance(terminal, N.Do) and len(terminal.body.body) == 1) else terminal
                if (not isinstance(ret, N.Return) or len(ret.values) != 1 or not isinstance(ret.values[0], comparisons)
                        or not isinstance(ret.values[0].left, N.Name) or ret.values[0].left.id != temp1
                        or not isinstance(ret.values[0].right, N.Name) or ret.values[0].right.id != temp2):
                    continue
                first_span, second_span, terminal_span, cond_span = (_range(n, source) for n in (first, second, terminal, ret.values[0]))
                if not all((first_span, second_span, terminal_span, cond_span)):
                    continue
                expr = source[cond_span[0]:cond_span[1]]
                match = re.fullmatch(re.escape(temp1) + r'(\s*(?:==|~=|<=|>=|<|>)\s*)' + re.escape(temp2), expr)
                terminal_text = source[terminal_span[0]:terminal_span[1]]
                expected = ((r'do\s+return\s+' + re.escape(expr) + r'\s+end') if isinstance(terminal, N.Do)
                            else (r'return\s+' + re.escape(expr)))
                if (not match or not re.fullmatch(expected, terminal_text)
                        or not re.fullmatch(r'\s*', source[first_span[1]:second_span[0]])
                        or not re.fullmatch(r'\s*', source[second_span[1]:terminal_span[0]])):
                    continue
                statement = 'return ' + base1 + match.group(1) + base2
                if isinstance(terminal, N.Do):
                    statement = 'do ' + statement + ' end'
                edits.append((first_span[0], terminal_span[1], statement))
                folded += 1
    return _apply(source, edits), {'return_comparison_copies_folded': folded}


def fold_if_comparison_copies(source, tree):
    """Fold two copies into an if comparison only when both branches return.

    Each copied register must be unread in each branch until an unconditional
    overwrite or return. The function may not contain closures, shadowing,
    loops or jumps; debug/local introspection is not modeled.
    """
    edits, folded = [], 0
    comparisons = (N.EqToOp, N.NotEqToOp, N.LessThanOp, N.LessOrEqThanOp,
                   N.GreaterThanOp, N.GreaterOrEqThanOp)
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.While, N.Repeat)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declared = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        params = Counter(a.id for a in function.args if isinstance(a, N.Name))
        locals_ = {name for name, count in declared.items() if count == 1 and not params[name]}
        locals_ |= {name for name, count in params.items() if count == 1 and not declared[name]}

        def branch_safe(branch, temp):
            if not isinstance(branch, N.Block) or not branch.body:
                return False
            terminal = branch.body[-1]
            if isinstance(terminal, N.Do) and len(terminal.body.body) == 1:
                terminal = terminal.body.body[0]
            if not isinstance(terminal, N.Return):
                return False
            for statement in branch.body:
                if (type(statement) is N.Assign and len(statement.targets) == 1 and len(statement.values) == 1
                        and isinstance(statement.targets[0], N.Name) and statement.targets[0].id == temp):
                    return not any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement.values[0]))
                if any(isinstance(n, N.Name) and n.id == temp for n in _walk(statement)):
                    return False
            return True

        for block in (n for n in nodes if isinstance(n, N.Block)):
            statements = block.body
            for index in range(len(statements) - 2):
                first, second, test = statements[index:index + 3]
                if any(type(stmt) is not N.Assign or len(stmt.targets) != 1 or len(stmt.values) != 1
                       or not isinstance(stmt.targets[0], N.Name) or not isinstance(stmt.values[0], N.Name)
                       for stmt in (first, second)):
                    continue
                temp1, base1 = first.targets[0].id, first.values[0].id
                temp2, base2 = second.targets[0].id, second.values[0].id
                if ({temp1, temp2, base1, base2} - locals_ or temp1 == temp2
                        or temp1 in (base1, base2) or temp2 in (base1, base2)
                        or not re.fullmatch(r'r\d+', temp1) or not re.fullmatch(r'r\d+', temp2)):
                    continue
                if (not isinstance(test, N.If) or not isinstance(test.test, comparisons)
                        or not isinstance(test.test.left, N.Name) or test.test.left.id != temp1
                        or not isinstance(test.test.right, N.Name) or test.test.right.id != temp2
                        or not all(branch_safe(branch, temp) for branch in (test.body, test.orelse) for temp in (temp1, temp2))):
                    continue
                first_span, second_span, test_span, cond_span = (_range(n, source) for n in (first, second, test, test.test))
                if not all((first_span, second_span, test_span, cond_span)):
                    continue
                expr = source[cond_span[0]:cond_span[1]]
                match = re.fullmatch(re.escape(temp1) + r'(\s*(?:==|~=|<=|>=|<|>)\s*)' + re.escape(temp2), expr)
                if (not match or not re.fullmatch(r'\s*', source[first_span[1]:second_span[0]])
                        or not re.fullmatch(r'\s*', source[second_span[1]:test_span[0]])
                        or not re.fullmatch(r'if\s+', source[test_span[0]:cond_span[0]])):
                    continue
                edits.extend([(first_span[0], test_span[0], ''),
                              (cond_span[0], cond_span[1], base1 + match.group(1) + base2)])
                folded += 1
    return _apply(source, edits), {'if_comparison_copies_folded': folded}


def names(source, tree):
    """Clean proven terminal returns; general naming is not yet implemented."""
    edits, skipped = [], []
    unwrapped = 0
    dead_returns = 0
    for function in (node for node in _walk(tree)
                     if isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        if not function.body.body:
            continue
        body = function.body.body
        last = body[-1]
        empty_return = (isinstance(last, N.Return) and not last.values) or (
            isinstance(last, N.Do) and len(last.body.body) == 1
            and isinstance(last.body.body[0], N.Return) and not last.body.body[0].values)
        if empty_return and len(body) >= 2:
            previous = body[-2]
            prev_range, last_range = _range(previous, source), _range(last, source)
            unconditional = (isinstance(previous, N.Do) and len(previous.body.body) == 1
                             and isinstance(previous.body.body[0], N.Return))
            if unconditional and prev_range and last_range:
                line_start = source.rfind('\n', 0, last_range[0]) + 1
                line_end = source.find('\n', last_range[1])
                if (line_end >= 0 and not source[line_start:last_range[0]].strip()
                        and not source[last_range[1]:line_end].strip()
                        and re.fullmatch(r'\s*', source[prev_range[1]:last_range[0]])):
                    edits.append((line_start, line_end + 1, ''))
                    dead_returns += 1
                    last = previous
        if not isinstance(last, N.Do) or len(last.body.body) != 1 or not isinstance(last.body.body[0], N.Return):
            continue
        block, ret = _range(last, source), _range(last.body.body[0], source)
        line = source.count('\n', 0, block[0]) + 1 if block else None
        if not block or not ret:
            skipped.append({'line': line, 'reason': 'return source ranges not proven'})
            continue
        if (not re.fullmatch(r'do\s+', source[block[0]:ret[0]])
                or not re.fullmatch(r'\s+end', source[ret[1]:block[1]])
                or '--' in source[block[0]:block[1]]
                or any(isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction))
                       for node in _walk(last.body.body[0]))):
            skipped.append({'line': line, 'reason': 'comments, nesting or return layout not proven'})
            continue
        edits.append((block[0], block[1], source[ret[0]:ret[1]]))
        unwrapped += 1
    return _apply(source, edits), {'names_returns_unwrapped': unwrapped,
                                  'names_dead_returns_removed': dead_returns, 'names_skipped_details': skipped}


def remove_unused_register_locals(source, tree):
    """Remove uninitialized local registers that have no other code-token use.

    Treat all matching identifiers, including field names and labels, as uses;
    this over-approximates references. Skip functions with nested closures and
    complex local declarations. Debug/local introspection is not modeled.
    """
    tokens = [t for t in LuaLexer(InputStream(source)).getAllTokens() if t.channel == 0]
    starts = [t.start for t in tokens]
    edits, removed = [], 0
    for function in (n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))):
        span = _range(function, source)
        if not span:
            continue
        nodes = list(_walk(function))
        if any(n is not function and isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction)) for n in nodes):
            continue
        counts = Counter(t.text for t in tokens[bisect_left(starts, span[0]):bisect_left(starts, span[1])]
                         if t.type == LuaLexer.NAME)
        for declaration in function.body.body:
            if type(declaration) is not N.LocalAssign:
                break
            bounds = _range(declaration, source)
            names_ = [target.id for target in declaration.targets if isinstance(target, N.Name)]
            if (not bounds or declaration.values or len(names_) != len(declaration.targets)
                    or not re.fullmatch(r'local\s+[A-Za-z_][A-Za-z0-9_]*(?:\s*,\s*[A-Za-z_][A-Za-z0-9_]*)*', source[bounds[0]:bounds[1]])):
                continue
            keep = [name for name in names_ if not (re.fullmatch(r'r\d+', name) and counts[name] == 1)]
            if len(keep) == len(names_):
                continue
            if keep:
                edits.append((bounds[0], bounds[1], 'local ' + ', '.join(keep)))
            else:
                line_start = source.rfind('\n', 0, bounds[0]) + 1
                line_end = source.find('\n', bounds[1])
                if line_end < 0 or source[line_start:bounds[0]].strip() or source[bounds[1]:line_end].strip():
                    continue
                edits.append((line_start, line_end + 1, ''))
            removed += len(names_) - len(keep)
    return _apply(source, edits), {'unused_register_locals_removed': removed}


def infer_local_names(source, tree):
    """Give narrowly scoped, single-write registers descriptive *inferred* names.

    This is lexical renaming only, not original-name recovery. Reject nested
    functions, later local declarations, jumps, tables and loop bindings rather
    than guessing shadowing, labels, field keys or closure capture. Only an
    uninitialized prefix local assigned once at top level from a parameter or
    dot field or string literal is eligible. No code, table key, comment or string is evaluated.
    """
    edits, renamed, details = [], 0, []
    functions = [n for n in _walk(tree) if isinstance(n, (N.AnonymousFunction, N.Function, N.LocalFunction))]
    tokens = [t for t in LuaLexer(InputStream(source)).getAllTokens() if t.channel == 0]
    token_starts = [t.start for t in tokens]
    for function in functions:
        bounds = _range(function, source)
        if not bounds:
            continue
        nodes = list(_walk(function))
        forbidden = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Goto, N.Label,
                     N.Fornum, N.Forin, N.Table)
        if any(n is not function and isinstance(n, forbidden) for n in nodes):
            continue
        body = function.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        declarations = Counter(t.id for stmt in body[:prefix] for t in stmt.targets if isinstance(t, N.Name))
        uninitialized = {t.id for stmt in body[:prefix] if not stmt.values
                         for t in stmt.targets if isinstance(t, N.Name)}
        params = {p.id for p in function.args if isinstance(p, N.Name)}
        function_tokens = tokens[bisect_left(token_starts, bounds[0]):bisect_left(token_starts, bounds[1])]
        reserved = {t.text for t in function_tokens if t.type == LuaLexer.NAME}
        assignments = {}
        for n in nodes:
            if type(n) is N.Assign:
                for target in n.targets:
                    if isinstance(target, N.Name):
                        assignments.setdefault(target.id, []).append(n)
        for name in sorted(uninitialized):
            if (not re.fullmatch(r'r\d+', name) or declarations[name] != 1 or name in params
                    or len(assignments.get(name, [])) != 1):
                continue
            assignment = assignments[name][0]
            if (assignment not in body or len(assignment.targets) != 1 or len(assignment.values) != 1):
                continue
            value = assignment.values[0]
            if isinstance(value, N.Name) and value.id in params:
                hint = value.id + '_value'
            elif isinstance(value, N.String):
                hint = 'text_value'
            elif (isinstance(value, N.Index) and value.notation == N.IndexNotation.DOT
                  and isinstance(value.idx, N.Name) and re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,30}', value.idx.id)):
                hint = value.idx.id + '_value'
            else:
                continue
            if hint in reserved or hint.startswith('UNRESOLVED'):
                continue
            positions = [i for i, t in enumerate(function_tokens) if t.type == LuaLexer.NAME and t.text == name]
            if (not positions or any(i and function_tokens[i - 1].text in ('.', ':', '::') for i in positions)):
                continue
            # Count every syntactic name, including declaration and assignment.
            # A mismatch indicates a token with a role we did not understand.
            if len(positions) != sum(isinstance(n, N.Name) and n.id == name for n in nodes):
                continue
            for i in positions:
                token = function_tokens[i]
                edits.append((token.start, token.stop + 1, hint))
            reserved.add(hint)
            renamed += 1
            assignment_span = _range(assignment, source)
            evidence = ('single assignment from parameter ' + value.id if isinstance(value, N.Name)
                        else 'single assignment from a string literal' if isinstance(value, N.String)
                        else 'single assignment from dot field ' + value.idx.id)
            details.append({'original': name, 'proposed': hint, 'kind': 'local',
                            'line': source.count('\n', 0, assignment_span[0]) + 1 if assignment_span else None,
                            'evidence': evidence})
    return _apply(source, edits), {'inferred_locals': renamed, 'inferred_locals_details': details}


def remove_unused_scaffolding(source, tree):
    """Drop only unreferenced, nil-only lifter placeholders and unused empty stats.

    Restrict this to exact standalone top-level declarations and retain any
    identifier that appears anywhere else as a code token. Comments and string
    contents are never rewritten. This runs after all metadata-dependent passes.
    """
    tokens = [token for token in LuaLexer(InputStream(source)).getAllTokens() if token.channel == 0]
    counts = Counter(token.text for token in tokens)
    edits, removed = [], 0
    for stmt in tree.body.body:
        if not isinstance(stmt, N.LocalAssign) or not stmt.targets:
            continue
        bounds = _range(stmt, source)
        if not bounds:
            continue
        start, end = bounds
        line_start = source.rfind('\n', 0, start) + 1
        line_end = source.find('\n', end)
        if line_end < 0 or source[line_start:start].strip() or source[end:line_end].strip():
            continue
        text = source[start:end]
        targets = [target.id for target in stmt.targets if isinstance(target, N.Name)]
        if targets == ['log', 'stats'] and text == 'local log, stats = {}, {hits = 0, misses = 0}':
            if counts['log'] == 1 and counts['stats'] == 1:
                edits.append((line_start, line_end + 1, ''))
                removed += 2
            continue
        if (len(targets) != len(stmt.targets) or len(stmt.values or []) != len(targets)
                or not all(isinstance(value, N.Nil) for value in stmt.values)
                or not all(re.fullmatch(r'UNRESOLVED_[A-Z_]+', name) for name in targets)
                or not re.fullmatch(r'local\s+UNRESOLVED_[A-Z_]+(?:\s*,\s*UNRESOLVED_[A-Z_]+)*'
                                    r'\s*=\s*nil(?:\s*,\s*nil)*', text)):
            continue
        keep = [name for name in targets if counts[name] != 1]
        removed += len(targets) - len(keep)
        if len(keep) == len(targets):
            continue
        if keep:
            edits.append((start, end, 'local ' + ', '.join(keep) + ' = ' + ', '.join('nil' for _ in keep)))
        else:
            edits.append((line_start, line_end + 1, ''))
    return _apply(source, edits), {'unused_scaffolding_removed': removed}


def _reading_header(source):
    if source.startswith(LIFTER_HEADER):
        lines = source.splitlines(keepends=True)
        if (len(lines) >= 4 and re.fullmatch(r'-- EXF LIFTER REVISION: \d+\r?\n', lines[1])
                and lines[2].startswith('-- UNRESOLVED: wrapper guards, environment,')
                and lines[3].startswith('-- This is a reading candidate only.')):
            source = ''.join(lines[4:])
    return HEADER + SAFETY_BARRIER + source


def _remove_lifter_barrier(source, tree):
    """Remove only the exact first top-level lifter guard, never arbitrary text."""
    marker = 'error("UNRESOLVED: runtime guards and environment have not been recovered")'
    if not source.startswith('-- EXPERIMENTAL PARTIAL LIFT.') or not tree.body.body:
        return source
    call = tree.body.body[0]
    if not isinstance(call, N.Call) or not isinstance(call.func, N.Name) or call.func.id != 'error':
        return source
    pos = _range(call, source)
    if not pos:
        return source
    start = pos[0] - len('error')
    if start < 0 or source[start:pos[1]] != marker:
        return source
    line_start = source.rfind('\n', 0, start) + 1
    if source[line_start:start].strip():
        return source
    end = source.find('\n', pos[1])
    if end < 0:
        end = len(source)
    elif source[pos[1]:end].strip():
        return source
    else:
        end += 1
    return source[:line_start] + source[end:]


def structure_cleaned(cleaned, *, no_fold=False, no_funcs=False, no_loops2=False, no_names=False,
                      no_strip_comments=True, target='lua52'):
    """Structure an already-cleaned candidate without rerunning cleanup."""
    tree = _checked_parse(cleaned)
    validate_control_flow(tree, 'lua54')
    cleaned = _remove_lifter_barrier(cleaned, tree)
    tree = _checked_parse(cleaned)
    stats = {'folded': 0, 'copies_folded': 0, 'parameter_copies_folded': 0, 'field_bases_folded': 0,
             'call_conditions_reconstructed': 0, 'field_call_conditions_reconstructed': 0, 'call_condition_skipped_details': [],
             'field_multiplies_folded': 0, 'overwritten_literals_removed': 0, 'fold_skipped': 0, 'fold_skipped_details': [],
             'functions_named': 0, 'functions_named_details': [], 'functions_skipped': 0, 'functions_skipped_details': [], 'closures_inlined': 0,
             'loops2_rebuilt': 0, 'loops2_skipped_details': [], 'goto_relays_removed': 0, 'goto_edges_redirected': 0,
             'dispatchers_unflattened': 0, 'dispatcher_diamond_joins_recovered': 0, 'dispatcher_cfg_details': [],
             'dispatcher_state_writes_removed': 0, 'dispatcher_skipped_details': [],
             'cyclic_dispatchers_rebuilt': 0, 'cyclic_while_conditions_recovered': 0,
             'cyclic_state_writes_removed': 0, 'cyclic_dispatcher_skipped_details': [],
             'boolean_returns_simplified': 0, 'return_comparison_copies_folded': 0, 'if_comparison_copies_folded': 0, 'post_return_literal_stores_removed': 0,
             'names_returns_unwrapped': 0, 'names_dead_returns_removed': 0, 'names_skipped_details': [],
             'unused_scaffolding_removed': 0, 'unused_register_locals_removed': 0, 'inferred_locals': 0,
             'inferred_locals_details': [], 'comments_removed': 0}
    if not no_fold:
        cleaned, fold_stats = fold(cleaned, tree)
        stats.update(fold_stats)
        tree = _checked_parse(cleaned)
    if not no_funcs:
        cleaned, func_stats = funcs(cleaned, tree)
        stats.update(func_stats)
        tree = _checked_parse(cleaned)
        cleaned, closure_stats = inline_captured_functions(cleaned, tree)
        stats.update(closure_stats)
        tree = _checked_parse(cleaned)
    if not no_fold:
        cleaned, copy_stats = fold_final_copies(cleaned, tree)
        stats.update(copy_stats)
        tree = _checked_parse(cleaned)
    if not no_loops2:
        cleaned, relay_stats = simplify_goto_relays(cleaned, tree)
        stats.update(relay_stats)
        tree = _checked_parse(cleaned)
        cleaned, cyclic_stats = reconstruct_cyclic_dispatchers(cleaned, tree)
        stats.update(cyclic_stats)
        tree = _checked_parse(cleaned)
        cleaned, dispatcher_stats = unflatten_acyclic_dispatchers(cleaned, tree)
        stats.update(dispatcher_stats)
        tree = _checked_parse(cleaned)
        cleaned, loop_stats = loops2(cleaned, tree)
        stats.update(loop_stats)
        tree = _checked_parse(cleaned)
    if not no_fold:
        cleaned, call_condition_stats = fold_single_call_comparisons(cleaned, tree)
        stats.update(call_condition_stats)
        tree = _checked_parse(cleaned)
        cleaned, field_call_stats = fold_local_field_call_comparisons(cleaned, tree)
        stats.update(field_call_stats)
        tree = _checked_parse(cleaned)
        cleaned, parameter_stats = fold_parameter_copies(cleaned, tree)
        stats.update(parameter_stats)
        tree = _checked_parse(cleaned)
        cleaned, field_base_stats = fold_adjacent_field_bases(cleaned, tree)
        stats.update(field_base_stats)
        tree = _checked_parse(cleaned)
        cleaned, field_mult_stats = fold_adjacent_field_multiply(cleaned, tree)
        stats.update(field_mult_stats)
        tree = _checked_parse(cleaned)
        cleaned, literal_stats = remove_overwritten_literals(cleaned, tree)
        stats.update(literal_stats)
        tree = _checked_parse(cleaned)
    if not no_names:
        cleaned, boolean_stats = simplify_boolean_returns(cleaned, tree)
        stats.update(boolean_stats)
        tree = _checked_parse(cleaned)
        if not no_fold:
            cleaned, return_copy_stats = fold_return_comparison_copies(cleaned, tree)
            stats.update(return_copy_stats)
            tree = _checked_parse(cleaned)
            cleaned, terminal_stats = remove_overwritten_literals(cleaned, tree, allow_terminal=True)
            stats['post_return_literal_stores_removed'] = terminal_stats['overwritten_literals_removed']
            tree = _checked_parse(cleaned)
            cleaned, if_copy_stats = fold_if_comparison_copies(cleaned, tree)
            stats.update(if_copy_stats)
            tree = _checked_parse(cleaned)
        cleaned, name_stats = names(cleaned, tree)
        stats.update(name_stats)
        tree = _checked_parse(cleaned)
        cleaned, scaffolding_stats = remove_unused_scaffolding(cleaned, tree)
        stats.update(scaffolding_stats)
        tree = _checked_parse(cleaned)
        cleaned, register_local_stats = remove_unused_register_locals(cleaned, tree)
        stats.update(register_local_stats)
        tree = _checked_parse(cleaned)
        cleaned, inferred_stats = infer_local_names(cleaned, tree)
        stats.update(inferred_stats)
        _checked_parse(cleaned)
    if not no_loops2:
        cleaned, label_stats = remove_unreferenced_labels(cleaned, _checked_parse(cleaned))
        stats.update(label_stats)
    result = _reading_header(cleaned)
    if not no_strip_comments:
        # The lifter's comments carry information needed by earlier passes;
        # remove only after they have run, keeping uncertainty annotations.
        try:
            body, count = strip_comments(result[len(HEADER):], keep_contains=('UNRESOLVED',), return_count=True)
        except ValueError as exc:
            raise Unsupported('cannot safely tokenize comments') from exc
        result = HEADER + body
        stats['comments_removed'] = count
        _checked_parse(result)
    if len(result.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('output size limit')
    validate_control_flow(_checked_parse(result), target)
    return result, stats


def structure(source, *, no_fold=False, no_funcs=False, no_loops2=False, no_names=False,
              no_strip_comments=True, target='lua52'):
    """Run cleanup and conservative structure passes, without executing input."""
    validate_partial_lift(source)
    cleaned, cleanup_report = cleanup(source, quarantine={'barrier', 'decoy', 'resolve', 'upvalues', 'entry', 'deadcode'})
    result, stats = structure_cleaned(cleaned, no_fold=no_fold, no_funcs=no_funcs,
                                      no_loops2=no_loops2, no_names=no_names,
                                      no_strip_comments=no_strip_comments, target=target)
    return result, stats, cleanup_report


def environment_hints(source, tree):
    """List syntactic external lookup candidates; never resolve or execute them.

    Local names anywhere in the tree are excluded as an over-approximation of
    shadowing. The resulting paths are hints, not proof of a global binding,
    reachability, call target or runtime value. Only line numbers are reported.
    """
    nodes = list(_walk(tree))
    bound = set()
    for node in nodes:
        if isinstance(node, N.LocalAssign):
            bound.update(t.id for t in node.targets if isinstance(t, N.Name))
        elif isinstance(node, (N.AnonymousFunction, N.Function, N.LocalFunction)):
            bound.update(a.id for a in node.args if isinstance(a, N.Name))
            if isinstance(node, N.LocalFunction) and isinstance(node.name, N.Name):
                bound.add(node.name.id)
        elif isinstance(node, N.Fornum) and isinstance(node.target, N.Name):
            bound.add(node.target.id)
        elif isinstance(node, N.Forin):
            bound.update(t.id for t in node.targets if isinstance(t, N.Name))

    def path(value):
        parts = []
        while isinstance(value, N.Index) and value.notation == N.IndexNotation.DOT and isinstance(value.idx, N.Name):
            parts.append(value.idx.id)
            value = value.value
        if not isinstance(value, N.Name) or value.id in bound:
            return None
        parts.append(value.id)
        parts.reverse()
        if (len(parts) > 4 or any(not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,48}', part) for part in parts)
                or re.fullmatch(r'(?:r\d+|arg\d+|prototype_\d+|UNRESOLVED.*)', parts[0])):
            return None
        return '.'.join(parts)

    found = {}
    newline_positions = [match.start() for match in re.finditer('\n', source)]
    for node in nodes:
        values = node.values if type(node) is N.Assign else [node.func] if isinstance(node, N.Call) else []
        for value in values:
            candidate = path(value)
            bounds = _range(node, source)
            if candidate and bounds:
                found.setdefault(candidate, set()).add(bisect_left(newline_positions, bounds[0]) + 1)
    lines = ['Environment hints (static syntax only; not resolved or executed; values unknown):']
    for candidate in sorted(found)[:100]:
        positions = sorted(found[candidate])
        lines.append(f"  {candidate}: lines={','.join(map(str, positions[:20]))}"
                     + (' (more omitted)' if len(positions) > 20 else ''))
    if len(found) > 100:
        lines.append('  Additional candidate paths omitted.')
    if not found:
        lines.append('  none')
    return '\n'.join(lines)


def report_text(source, stats):
    """Report remaining syntax by exact output line, without copying source."""
    categories = {
        'register': (re.compile(r'\br\d+\b'), 'local binding or descriptive name not proven'),
        'goto': (re.compile(r'\bgoto\s+[A-Za-z_][A-Za-z_0-9]*'), 'control-flow shape or edges not proven'),
        'label': (re.compile(r'::[A-Za-z_][A-Za-z_0-9]*::'), 'control-flow shape or edges not proven'),
        'pc': (re.compile(r'\bpc_\d+\b'), 'control-flow shape or edges not proven'),
        'pack': (re.compile(r'\b(?:table\.(?:pack|unpack)|UNRESOLVED_(?:PACK|UNPACK))\b'), 'call arity is not proven'),
        'captures': (re.compile(r'\b(?:__captures|__capture_cell_r\d+|UNRESOLVED_CLOSURE|UNRESOLVED_UPVALUES)\b'), 'capture identity and lifetime are not proven'),
        'environment': (re.compile(r'UNRESOLVED_(?:ENV|GETGLOBAL)\b|UNRESOLVED (?:environment lookup|global resolver|global-write policy)'), 'environment lookup or write not verified'),
        'runtime guards': (re.compile(r'UNRESOLVED: runtime guards and environment have not been recovered'), 'safety barrier; not recovered program logic'),
        'unsupported operations': (re.compile(r'UNRESOLVED: (?:DECOY_\d+|[A-Z][A-Z0-9_]+) at instruction'), 'opcode or operands not recovered; not proven decoys'),
        'upvalues': (re.compile(r'UNRESOLVED_UPVALUES\b|UNRESOLVED captured binding'), 'upvalue identity or lifetime not proven'),
        'control-flow edges': (re.compile(r'UNRESOLVED: unverified control-flow edge|\bgoto\s+[A-Za-z_][A-Za-z_0-9]*'), 'decoded or dynamic edge not verified against the VM'),
        'closures': (re.compile(r'UNRESOLVED_CLOSURE\b|UNRESOLVED (?:captured bindings and closure identity|closure identity)'), 'closure identity and captures not proven'),
        'unresolved': (re.compile(r'\bUNRESOLVED(?:_[A-Za-z_0-9]+|:)'), 'original environment, effects or bindings not proven'),
        'prototype': (re.compile(r'\bprototype_\d+\b'), 'function identity, ordering or capture safety is not proven'),
    }
    lines = [f"Structure: folded={stats['folded']}; copies_folded={stats['copies_folded']}; parameter_copies_folded={stats['parameter_copies_folded']}; "
             f"field_bases_folded={stats['field_bases_folded']}; field_multiplies_folded={stats['field_multiplies_folded']}; "
             f"call_conditions_reconstructed={stats['call_conditions_reconstructed']}; field_call_conditions_reconstructed={stats['field_call_conditions_reconstructed']}; "
             f"call_condition_skipped={len(stats['call_condition_skipped_details'])}; "
             f"overwritten_literals_removed={stats['overwritten_literals_removed']}; fold_skipped={stats['fold_skipped']}; "
             f"functions_named={stats['functions_named']}; functions_skipped={stats['functions_skipped']}; closures_inlined={stats['closures_inlined']}; "
             f"goto_relays_removed={stats['goto_relays_removed']}; goto_edges_redirected={stats['goto_edges_redirected']}; "
             f"dispatchers_unflattened={stats['dispatchers_unflattened']}; dispatcher_diamond_joins_recovered={stats['dispatcher_diamond_joins_recovered']}; "
             f"state_writes_removed={stats['dispatcher_state_writes_removed']}; "
             f"cyclic_dispatchers_rebuilt={stats['cyclic_dispatchers_rebuilt']}; cyclic_while_conditions_recovered={stats['cyclic_while_conditions_recovered']}; "
             f"cyclic_state_writes_removed={stats['cyclic_state_writes_removed']}; cyclic_dispatcher_skipped={len(stats['cyclic_dispatcher_skipped_details'])}; "
             f"dispatcher_skipped={len(stats['dispatcher_skipped_details'])}; "
             f"loops2_rebuilt={stats['loops2_rebuilt']}; loops2_skipped={len(stats['loops2_skipped_details'])}; "
             f"unreferenced_labels_removed={stats.get('unreferenced_labels_removed', 0)}; "
             f"boolean_returns_simplified={stats['boolean_returns_simplified']}; return_comparison_copies_folded={stats['return_comparison_copies_folded']}; "
             f"if_comparison_copies_folded={stats['if_comparison_copies_folded']}; "
             f"post_return_literal_stores_removed={stats['post_return_literal_stores_removed']}; "
             f"names_returns_unwrapped={stats['names_returns_unwrapped']}; names_dead_returns_removed={stats['names_dead_returns_removed']}; "
             f"unused_scaffolding_removed={stats['unused_scaffolding_removed']}; unused_register_locals_removed={stats['unused_register_locals_removed']}; "
             f"inferred_locals={stats['inferred_locals']}; names_skipped={len(stats['names_skipped_details'])}; "
             f"comments_removed={stats['comments_removed']}; verification=not run"]
    lines.append('Remaining lines are conservative textual matches; comments and strings may be included.')
    for detail in stats['functions_named_details'] + stats['inferred_locals_details']:
        lines.append(f"Inferred name: {detail['original']} -> {detail['proposed']}; kind={detail['kind']}; "
                     f"confidence=LOW; pass-input line={detail['line']}; evidence={detail['evidence']}; original name unknown")
    for detail in stats['call_condition_skipped_details']:
        lines.append(f"Skipped call condition: pass-input line={detail['line']}; reason={detail['reason']}")
    for detail in stats['fold_skipped_details']:
        lines.append(f"Skipped fold: cleanup line={detail['line']}; reason={detail['reason']}")
    for detail in stats['functions_skipped_details']:
        lines.append(f"Skipped {detail['prototype']}: pass-input line={detail['line']}; reason={detail['reason']}")
    for detail in stats['dispatcher_cfg_details']:
        lines.append(f"Dispatcher CFG: pass-input line={detail['line']}; entry={detail['entry']}; "
                     f"reachable_overapprox={detail['reachable_overapprox']}; "
                     f"unreachable_in_accepted_model={detail['unreachable_proven']}")
    for detail in stats['cyclic_dispatcher_skipped_details']:
        lines.append(f"Skipped cyclic dispatcher: pass-input line={detail['line']}; reason={detail['reason']}")
    for detail in stats['dispatcher_skipped_details']:
        lines.append(f"Skipped dispatcher: pass-input line={detail['line']}; reason={detail['reason']}")
    for detail in stats['loops2_skipped_details']:
        lines.append(f"Skipped loop: pass-input line={detail['line']}; reason={detail['reason']}")
    for detail in stats['names_skipped_details']:
        lines.append(f"Skipped return: pass-input line={detail['line']}; reason={detail['reason']}")
    for name, (pattern, reason) in categories.items():
        found = [str(i) for i, line in enumerate(source.splitlines(), 1) if pattern.search(line)]
        lines.append(f"Remaining {name}: lines={','.join(found) if found else 'none'}; reason={reason}")
    return '\n'.join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Create a separate, unverified source-like reading aid; never runs Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, help='new .readable.lua output (default: input basename + .readable.lua)')
    parser.add_argument('--target', choices=('lua51', 'lua52', 'lua53', 'lua54', 'luau'), default='lua52',
                        help='compatibility subset; targets without goto fail closed if structure remains unresolved')
    parser.add_argument('--no-fold', action='store_true', help='disable conservative temporary folding')
    parser.add_argument('--no-funcs', action='store_true', help='disable conservative function naming')
    parser.add_argument('--no-loops2', action='store_true', help='disable conservative loop recovery')
    parser.add_argument('--no-names', action='store_true', help='disable conservative return simplification, cleanup and inferred local names')
    comments = parser.add_mutually_exclusive_group()
    comments.add_argument('--no-strip-comments', dest='no_strip_comments', action='store_true', default=True,
                          help='retain available comments (default)')
    comments.add_argument('--strip-comments', dest='no_strip_comments', action='store_false',
                          help='remove non-UNRESOLVED comments after analysis')
    parser.add_argument('--already-cleaned', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('--report', action='store_true', help='report transformations and remaining structures')
    parser.add_argument('--env-report', action='store_true', help='report unverified environment lookup candidates without executing Lua')
    parser.add_argument('--semantic-report', action='store_true', help='emit bounded static semantic candidates as JSON on stderr')
    args = parser.parse_args(argv)
    extension = '.readable.luau' if args.target == 'luau' else '.readable.lua'
    output = args.output or args.input.with_suffix(extension)
    try:
        if not output.name.endswith(extension) or output.resolve() == args.input.resolve():
            raise Unsupported(f'output must be a different {extension} file')
        if args.input.stat().st_size > MAX_OUTPUT:
            raise Unsupported('input size limit')
        with _cli_budget():
            source = args.input.read_text(encoding='utf8')
            options = dict(no_fold=args.no_fold, no_funcs=args.no_funcs, no_loops2=args.no_loops2,
                           no_names=args.no_names, no_strip_comments=args.no_strip_comments, target=args.target)
            if args.already_cleaned:
                result, stats = structure_cleaned(source, **options)
            else:
                result, stats, _ = structure(source, **options)
            env_report = environment_hints(result, _checked_parse(result)) if args.env_report else None
            semantic_report = None
            if args.semantic_report:
                from semantic import analyze
                semantic_report = analyze(result, _checked_parse(result),
                                          stats['functions_named_details'] + stats['inferred_locals_details'])
            with output.open('x', encoding='utf8', newline='\n') as stream:
                stream.write(result)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Structure failed: {exc}\n')
    if args.report:
        print(report_text(result, stats), file=sys.stderr)
    if env_report is not None:
        print(env_report, file=sys.stderr)
    if semantic_report is not None:
        print(json.dumps(semantic_report, ensure_ascii=True, indent=2), file=sys.stderr)
    print(f'Reading aid written: {output.name}; equivalence not proven.')


if __name__ == '__main__':
    main()
