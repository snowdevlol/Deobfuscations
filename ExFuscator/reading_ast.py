"""Bounded AST edits for an explicitly incomplete, non-executable reading view.

The original lift is always saved separately. Control entries and unknown
instructions are never asserted to be no-ops: omissions are recorded, and the
candidate carries an execution barrier and warnings. No Lua is executed.
"""
import copy
import hashlib
from collections import Counter

from luaparser import ast, astnodes as N
from cleanup import _apply, _checked_parse
from exfuscator import Unsupported, _range, _walk
from structure import _prototype_functions, infer_local_names

_FUNCTIONS = (N.AnonymousFunction, N.Function, N.LocalFunction, N.Method)
_LITERALS = (N.Nil, N.TrueExpr, N.FalseExpr, N.Number, N.String)


def _line(source, span):
    start = source.rfind('\n', 0, span[0]) + 1
    end = source.find('\n', span[1])
    if end < 0 or source[start:span[0]].strip():
        return None
    return start, end + 1


def _literal_assignment(stmt):
    return (type(stmt) is N.Assign and len(stmt.targets) == 1 and len(stmt.values) == 1
            and isinstance(stmt.targets[0], N.Name) and isinstance(stmt.values[0], _LITERALS))


def _stop(stmt):
    return (isinstance(stmt, N.Return) or
            (isinstance(stmt, N.Do) and len(stmt.body.body) == 1 and isinstance(stmt.body.body[0], N.Return)))


def _unknown_call(stmt):
    if (not isinstance(stmt, N.Call) or not isinstance(stmt.func, N.Name)
            or stmt.func.id not in ('UNRESOLVED_INSTRUCTION', 'UNRESOLVED_EDGE')):
        return None
    if not all(isinstance(arg, N.Number) and type(arg.n) is int and 0 <= arg.n <= 65536 for arg in stmt.args):
        return None
    if stmt.func.id == 'UNRESOLVED_INSTRUCTION' and len(stmt.args) == 2:
        return {'opcode': stmt.args[0].n, 'instruction': stmt.args[1].n}
    if stmt.func.id == 'UNRESOLVED_EDGE' and len(stmt.args) == 1:
        return {'edge_instruction': stmt.args[0].n}
    return None


def exclude_labeled_unknown_suffixes(source):
    """Omit certain detached labeled regions from *this view*, never diagnostic.

    No reachability assertion is made. Reject nested functions, any goto, and
    any suffix other than separately labelled literal/placeholder/return blocks.
    """
    tree = _checked_parse(source)
    edits, excluded = [], []
    for name, fn in _prototype_functions(tree):
        nodes = list(_walk(fn))
        if any(n is not fn and isinstance(n, _FUNCTIONS + (N.Goto,)) for n in nodes):
            continue
        body = fn.body.body
        for pos in range(1, len(body)):
            if not isinstance(body[pos], N.Label) or not _stop(body[pos - 1]):
                continue
            groups, current, safe = [], None, True
            for stmt in body[pos:]:
                if isinstance(stmt, N.Label):
                    current = {'label': stmt.id.id, 'instructions': []}
                    groups.append(current)
                elif current is None:
                    safe = False
                    break
                elif _unknown_call(stmt) is not None:
                    current['instructions'].append(_unknown_call(stmt))
                elif not (_literal_assignment(stmt) or _stop(stmt)):
                    safe = False
                    break
            if not safe or not groups or any(len(g['instructions']) != 1 for g in groups):
                continue
            first, last = _range(body[pos], source), _range(body[-1], source)
            if not first or not last:
                continue
            first_line, last_line = _line(source, first), _line(source, last)
            if not first_line or not last_line or source[last[1]:last_line[1]].strip():
                continue
            original = source[first_line[0]:last_line[1]]
            indent = source[first_line[0]:first[0]]
            comments = []
            for group in groups:
                detail = group['instructions'][0]
                info = ('opcode %d at instruction %d' % (detail['opcode'], detail['instruction'])
                        if 'opcode' in detail else 'edge at instruction %d' % detail['edge_instruction'])
                comments.append(indent + '-- UNRESOLVED region ' + group['label'] + ' (' + info +
                                '); omitted from view, see diagnostic; reachability not proven.\n')
                excluded.append({'function': name, **group, 'reason': 'separate labeled region intentionally omitted from reading view; no reachability proof',
                                 'source_range_sha256': hashlib.sha256(original.encode('utf8')).hexdigest()})
            edits.append((first_line[0], last_line[1], ''.join(comments)))
            break
    candidate = _apply(source, edits)
    _checked_parse(candidate)
    return candidate, excluded


def _root_functions(tree, source):
    functions = []
    for node in _walk(tree):
        if isinstance(node, _FUNCTIONS):
            span = _range(node, source)
            if not span: raise Unsupported('function source range unavailable')
            functions.append((span, node))
    functions.sort(key=lambda x: (x[0][0], -x[0][1]))
    roots = []
    for span, node in functions:
        if roots and span[0] >= roots[-1][0][0] and span[1] <= roots[-1][0][1]:
            continue
        if roots and span[0] < roots[-1][0][1]:
            raise Unsupported('overlapping function ranges')
        roots.append((span, node))
    return roots


def portable_view(source):
    """Make a goto-free partial view, with explicit omissions and retained lift.

    Any function with a goto, or an ambiguous placeholder/label layout, becomes
    an AST-generated signature-only diagnostic stub. A non-function goto or
    label causes a whole-chunk diagnostic stub. This is not an equivalent Lua
    program; only the separate diagnostic retains the original control flow.
    """
    tree = _checked_parse(source)
    roots = _root_functions(tree, source)
    all_control = [n for n in _walk(tree) if (isinstance(n, (N.Goto, N.Label)) or
                   (isinstance(n, N.Call) and isinstance(n.func, N.Name)
                    and n.func.id in ('UNRESOLVED_INSTRUCTION', 'UNRESOLVED_EDGE')))]
    if len(roots) * len(all_control) > 500000:
        return None, [{'kind': 'whole_chunk', 'reason': 'control-scope analysis budget exceeded'}]
    outside = []
    for node in all_control:
        span = _range(node, source)
        if not span or not any(a <= span[0] and span[1] <= b for (a, b), _ in roots):
            outside.append(node)
    if outside:
        return None, [{'kind': 'whole_chunk', 'reason': 'control-flow syntax outside a supported function scope'}]
    edits, omissions = [], []
    for bounds, function in roots:
        nodes = list(_walk(function))
        labels = [n for n in nodes if isinstance(n, N.Label)]
        gotos = [n for n in nodes if isinstance(n, N.Goto)]
        placeholders = [n for n in nodes if isinstance(n, N.Call) and isinstance(n.func, N.Name)
                        and n.func.id in ('UNRESOLVED_INSTRUCTION', 'UNRESOLVED_EDGE')]
        statement_ids = {id(s) for n in nodes if isinstance(n, N.Block) for s in n.body}
        local_edits, details, ambiguous = [], [], bool(gotos)
        for label in labels:
            span = _range(label, source)
            line = _line(source, span) if span else None
            if not span or not line or source[span[1]:line[1]].strip():
                ambiguous = True
                break
            indent = source[line[0]:span[0]]
            comment = indent + '-- UNRESOLVED control entry ' + label.id.id + '; see diagnostic.\n'
            local_edits.append((line[0], line[1], comment))
            details.append({'kind': 'label', 'label': label.id.id, 'reason': 'entry not represented in portable view'})
        for call in placeholders:
            info = _unknown_call(call)
            span = _range(call, source)
            # The parser's call span begins at '(', so the callee is immediately before it.
            callee = call.func.id
            callee_start = span[0] - len(callee) if span else -1
            line = _line(source, (callee_start, span[1])) if span and callee_start >= 0 else None
            if (id(call) not in statement_ids or info is None or not span or not line
                    or callee_start < line[0] or source[callee_start:span[0]] != callee
                    or source[line[0]:callee_start].strip()
                    or (source[span[1]:line[1]].strip() and not source[span[1]:line[1]].lstrip().startswith('--'))):
                ambiguous = True
                break
            indent = source[line[0]:callee_start]
            comment = indent + '-- UNRESOLVED symbolic operation omitted; see diagnostic: ' + str(info) + '\n'
            local_edits.append((line[0], line[1], comment))
            details.append({'kind': 'symbolic_operation', **info, 'reason': 'behavior not reconstructed'})
        if ambiguous:
            stub = copy.deepcopy(function)
            stub.body.body = []
            generated = ast.to_lua_source(stub)
            first, sep, rest = generated.partition('\n')
            if not sep: raise Unsupported('cannot render function diagnostic stub')
            generated = first + '\n  -- UNRESOLVED function body omitted; see diagnostic.\n' + rest
            edits.append((bounds[0], bounds[1], generated))
            omissions.append({'kind': 'function_body', 'line': source.count('\n', 0, bounds[0]) + 1,
                              'reason': 'goto or ambiguous control/placeholder layout; entire body preserved only in diagnostic'})
        else:
            edits.extend(local_edits)
            omissions.extend(details)
    return _apply(source, edits), omissions


def _shape(node):
    if isinstance(node, N.Node):
        return (type(node).__name__, tuple((key, _shape(value)) for key, value in vars(node).items()
                if not key.startswith('_') and key != 'comments'))
    if isinstance(node, (tuple, list)):
        return tuple(_shape(value) for value in node)
    return node


def remove_adjacent_gotos(source):
    """Prove a goto is a no-op only when its destination is the next statement.

    The label remains a destination for any other edges. Both statements must
    share a lexical block, and comments or ambiguous token ranges prevent edits.
    """
    tree = _checked_parse(source)
    edits, plans, evidence = [], [], []
    for block in (node for node in _walk(tree) if isinstance(node, N.Block)):
        original = block.body
        removed = set()
        for i in range(len(original) - 1):
            jump, label = original[i:i + 2]
            if not isinstance(jump, N.Goto) or not isinstance(label, N.Label) or jump.label.id != label.id.id:
                continue
            a, b = _range(jump, source), _range(label, source)
            line = _line(source, a) if a else None
            if not a or not b or not line or source[a[1]:b[0]].strip() or source[a[1]:line[1]].strip():
                continue
            edits.append((line[0], line[1], ''))
            removed.add(i)
            evidence.append({'kind': 'adjacent_goto', 'target': label.id.id,
                             'line': source.count('\n', 0, a[0]) + 1,
                             'evidence': 'same lexical block; target label is immediately next; label retained',
                             'confidence': 'HIGH in Lua source model'})
        if removed:
            plans.append((block, original, removed))
    output = _apply(source, edits)
    if edits:
        try:
            for block, original, removed in plans:
                block.body = [stmt for i, stmt in enumerate(original) if i not in removed]
            if _shape(tree) != _shape(_checked_parse(output)):
                raise Unsupported('goto AST transformation did not round-trip')
        finally:
            for block, original, _ in plans:
                block.body = original
    return output, evidence


def simplify_literal_prefix(source):
    """Rewrite one very narrow three-store/copy idiom in an AST-checked view."""
    tree = _checked_parse(source)
    edits, plans, evidence = [], [], []
    for name, fn in _prototype_functions(tree):
        nodes = list(_walk(fn))
        if any(n is not fn and isinstance(n, _FUNCTIONS + (N.Goto, N.Label)) for n in nodes):
            continue
        body = fn.body.body
        prefix = 0
        while prefix < len(body) and type(body[prefix]) is N.LocalAssign:
            prefix += 1
        if any(isinstance(n, N.LocalAssign) for stmt in body[prefix:] for n in _walk(stmt)):
            continue
        decl = Counter(t.id for s in body[:prefix] for t in s.targets if isinstance(t, N.Name))
        uninit = {t.id for s in body[:prefix] if not s.values for t in s.targets if isinstance(t, N.Name)}
        params = {a.id for a in fn.args if isinstance(a, N.Name)}
        for i in range(prefix, len(body) - 3):
            a, b, c, d = body[i:i + 4]
            if not (_literal_assignment(a) and isinstance(a.values[0], N.Nil) and _literal_assignment(b)
                    and isinstance(b.values[0], N.String) and type(c) is N.Assign and len(c.targets) == 1
                    and len(c.values) == 1 and isinstance(c.targets[0], N.Name) and isinstance(c.values[0], N.Name)
                    and not c.values[0].wrapped and _literal_assignment(d)):
                continue
            dest, temp = a.targets[0].id, b.targets[0].id
            if (dest == temp or c.targets[0].id != dest or c.values[0].id != temp or d.targets[0].id != temp
                    or any(x not in uninit or decl[x] != 1 or x in params for x in (dest, temp))):
                continue
            spans = [_range(x, source) for x in (a, b, c, d)]
            lines = [_line(source, span) if span else None for span in spans]
            if not all(spans) or not all(lines):
                continue
            if any(source[spans[j][1]:lines[j][1]].strip() for j in range(4)):
                continue
            if any(source[spans[j][1]:spans[j + 1][0]].strip() for j in range(3)):
                continue
            replacement = N.Assign(targets=[N.Name(dest)], values=[copy.deepcopy(b.values[0])])
            text = ast.to_lua_source(replacement)
            parsed = _checked_parse(text).body.body[0]
            oldlit, newlit = _range(b.values[0], source), _range(parsed.values[0], text)
            if not oldlit or not newlit or source[slice(*oldlit)] != text[slice(*newlit)] or '\n' in text:
                continue
            edits.extend([(lines[0][0], lines[0][1], ''), (lines[1][0], lines[1][1], ''),
                          (spans[2][0], spans[2][1], text)])
            plans.append((fn.body, body, i, parsed))
            evidence.append({'original': [dest, temp], 'kind': 'literal_copy', 'line': source.count('\n', 0, spans[0][0]) + 1,
                             'evidence': 'uninitialized locals, adjacent nil/literal/copy/overwrite; no intervening effects',
                             'confidence': 'HIGH in candidate model', 'reason': 'temporary immediately overwritten; debug introspection excluded'})
            break
    output = _apply(source, edits)
    if edits:
        try:
            for block, body, i, parsed in plans:
                block.body = body[:i] + [parsed] + body[i + 3:]
            if _shape(tree) != _shape(_checked_parse(output)):
                raise Unsupported('AST transformation did not round-trip')
        finally:
            for block, body, _, _ in plans:
                block.body = body
    return output, evidence


def infer_names(source):
    output, stats = infer_local_names(source, _checked_parse(source))
    details = [dict(item, confidence='LOW', reason='descriptive inference; original identifier unknown')
               for item in stats['inferred_locals_details']]
    return output, details
