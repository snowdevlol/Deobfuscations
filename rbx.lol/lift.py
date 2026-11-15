import re
from structure import *

LUA_KW = {'and','break','do','else','elseif','end','false','for','function','goto','if','in','local','nil','not','or','repeat','return','then','true','until','while','continue'}
IDENT = re.compile(r'^[A-Za-z_][A-Za-z_0-9]*$')

# Diagnostic log: reasons why a loop-recovery pass kept the while form instead
# of a for loop. Cleared by decompile_source and printed with --verbose.
REJECT_LOG = []

def _log_reject(reason):
    if len(REJECT_LOG) < 400:
        REJECT_LOG.append(reason)

class Func:
    def __init__(s, gi): s.gi = gi; s.params = []; s.vararg = False; s.body = []; s.upvars = []; s.error = None; s.vars = []; s.parent = None

# ---------------------------------------------------------------- AST helpers
def ast_map_exprs(body, f):
    """Return new body with every expression replaced by f(expr)."""
    out = []
    for n in body:
        k = n[0]
        if k == 's': out.append(('s', map_stmt(n[1], f)))
        elif k == 'if': out.append(('if', f(n[1]), ast_map_exprs(n[2], f), ast_map_exprs(n[3], f) if n[3] is not None else None))
        elif k == 'while': out.append(('while', f(n[1]), ast_map_exprs(n[2], f)))
        elif k == 'forin': out.append(('forin', n[1], f(n[2]), ast_map_exprs(n[3], f)))
        elif k == 'fornum': out.append(('fornum', n[1], f(n[2]), f(n[3]), f(n[4]), ast_map_exprs(n[5], f)))
        elif k == 'repeat': out.append(('repeat', ast_map_exprs(n[1], f), f(n[2])))
        elif k == 'return': out.append(('return', [f(e) for e in n[1]]))
        elif k == 'local': out.append(('local', n[1], [f(e) for e in n[2]] if n[2] is not None else None))
        else: out.append(n)
    return out

def node_exprs(n):
    k = n[0]
    if k == 's':
        st = n[1]
        ex = list(stmt_exprs(st))
        if st[0] == 'asg': ex += [t for t in st[1] if t[0] == 'var']
        return ex
    if k in ('if', 'while'): return [n[1]]
    if k == 'forin': return [n[2]]
    if k == 'fornum': return [n[2], n[3], n[4]]
    if k == 'repeat': return [n[2]]
    if k == 'return': return list(n[1])
    if k == 'local': return [('var', v) for v in n[1]] + (list(n[2]) if n[2] else [])
    return []

def sub_lists(n):
    k = n[0]
    if k == 'if': return [n[2]] + ([n[3]] if n[3] is not None else [])
    if k == 'while': return [n[2]]
    if k == 'forin': return [n[3]]
    if k == 'fornum': return [n[5]]
    if k == 'repeat': return [n[1]]
    return []

# ---------------------------------------------------------------- cleanup passes
def is_var(e, v=None): return e[0] == 'var' and (v is None or e[1] is v)

def pass_andor(body):
    out = []; i = 0
    body = [rec_andor(n) for n in body]
    while i < len(body):
        n = body[i]
        if i + 1 < len(body) and n[0] == 's' and n[1][0] == 'asg' and len(n[1][1]) == 1 and n[1][1][0][0] == 'var':
            v = n[1][1][0][1]; nx = body[i + 1]
            if nx[0] == 'if' and nx[3] is None and len(nx[2]) == 1 and nx[2][0][0] == 's' and nx[2][0][1][0] == 'asg' \
               and nx[2][0][1][1] == [('var', v)] and v.key[0] == 'r':
                c = nx[1]; B = nx[2][0][1][2]
                if c == ('var', v) and v not in vars_in(B) or c == ('var', v):
                    out.append(('s', ('asg', n[1][1], ('bin', 'and', n[1][2], B)))); i += 2; continue
                if c == ('un', 'not', ('var', v)):
                    out.append(('s', ('asg', n[1][1], ('bin', 'or', n[1][2], B)))); i += 2; continue
        out.append(n); i += 1
    return out
def rec_andor(n):
    k = n[0]
    if k == 'if': return ('if', n[1], pass_andor(n[2]), pass_andor(n[3]) if n[3] is not None else None)
    if k == 'while': return ('while', n[1], pass_andor(n[2]))
    if k == 'repeat': return ('repeat', pass_andor(n[1]), n[2])
    if k == 'fornum': return ('fornum', n[1], n[2], n[3], n[4], pass_andor(n[5]))
    return n

def contains_continue(body):
    for n in body:
        if n[0] == 'continue': return True
        if n[0] == 'if' and (contains_continue(n[2]) or (n[3] is not None and contains_continue(n[3]))): return True
    return False

def pass_loops(body):
    out = []
    for n in body:
        k = n[0]
        if k == 'if': n = ('if', n[1], pass_loops(n[2]), pass_loops(n[3]) if n[3] is not None else None)
        elif k == 'while':
            b = pass_loops(n[2]); cond = n[1]
            if cond == ('k', True):
                if b and b[0][0] == 'if' and b[0][3] is None and b[0][2] == [('break',)]:
                    cond = neg(b[0][1]); b = b[1:]
                    n = ('while', cond, b)
                elif b and b[-1][0] == 'if' and b[-1][3] is None and b[-1][2] == [('break',)] and not contains_continue(b[:-1]):
                    n = ('repeat', b[:-1], neg(b[-1][1]))
                else: n = ('while', cond, b)
            else: n = ('while', cond, b)
        elif k == 'repeat': n = ('repeat', pass_loops(n[1]), n[2])
        elif k == 'fornum': n = ('fornum', n[1], n[2], n[3], n[4], pass_loops(n[5]))
        out.append(n)
    return out

def pass_ifs(body):
    out = []
    for n in body:
        k = n[0]
        if k == 'if':
            c, t, e = n[1], pass_ifs(n[2]), pass_ifs(n[3]) if n[3] is not None else None
            if not t and e: c, t, e = neg(c), e, None
            if e is not None and not e: e = None
            if not t and e is None:
                # keep condition side effects only if it has calls
                if has_call(c): out.append(('s', ('expr', c)))
                continue
            # merge nested if without else
            while e is None and len(t) == 1 and t[0][0] == 'if' and t[0][3] is None:
                c = ('bin', 'and', c, t[0][1]); t = t[0][2]
            # simplify double negation
            if c[0] == 'un' and c[1] == 'not' and c[2][0] == 'un' and c[2][1] == 'not': c = c[2][2]
            if c[0] == 'un' and c[1] == 'not' and c[2][0] == 'cmp' and c[2][1] in ('==', '~='):
                c = ('cmp', '~=' if c[2][1] == '==' else '==', c[2][2], c[2][3])
            n = ('if', c, t, e)
        elif k == 'while': n = ('while', n[1], pass_ifs(n[2]))
        elif k == 'repeat': n = ('repeat', pass_ifs(n[1]), n[2])
        elif k == 'fornum': n = ('fornum', n[1], n[2], n[3], n[4], pass_ifs(n[5]))
        out.append(n)
    # drop unreachable
    res = []
    for n in out:
        res.append(n)
        if n[0] in ('return', 'break', 'continue', 'goto'): break
    return res


def pass_generic_for(body):
    """Recover only the canonical pairs/ipairs loop emitted by the VM.

    The check requires the iterator setup, state/control arguments, nil exit,
    and break edge to agree. Unknown while loops are returned byte-for-byte.
    Rejections after a pairs/ipairs setup is confirmed are recorded in
    REJECT_LOG so --verbose output explains why a loop was not recovered.
    """
    out = []
    i = 0
    def assignment(node):
        if node[0] == 'local' and node[2] and len(node[2]) == 1:
            return [('var', v) for v in node[1]], node[2][0]
        if node[0] == 's' and node[1][0] == 'asg':
            return node[1][1], node[1][2]
        return None, None
    while i < len(body):
        n = body[i]
        if n[0] in ('if', 'while', 'repeat', 'forin'):
            if n[0] == 'if': n = ('if', n[1], pass_generic_for(n[2]), pass_generic_for(n[3]) if n[3] is not None else None)
            elif n[0] == 'while': n = ('while', n[1], pass_generic_for(n[2]))
            elif n[0] == 'repeat': n = ('repeat', pass_generic_for(n[1]), n[2])
            else: n = ('forin', n[1], n[2], pass_generic_for(n[3]))
        targets, source = assignment(n)
        if i + 1 >= len(body) or targets is None:
            out.append(n); i += 1; continue
        if source[0] != 'call' or source[1] not in (('g', 'pairs'), ('g', 'ipairs')) or len(targets) < 2:
            out.append(n); i += 1; continue
        if not all(t[0] == 'var' for t in targets[:2]):
            _log_reject('generic-for: iterator/state targets are not plain locals')
            out.append(n); i += 1; continue
        iterator, state = targets[0][1], targets[1][1]
        control = targets[2][1] if len(targets) >= 3 and targets[2][0] == 'var' else None
        loop = body[i + 1]
        if loop[0] != 'while' or loop[1] != ('k', True) or not loop[2]:
            _log_reject('generic-for: statement after the pairs setup is not a plain while-true loop')
            out.append(n); i += 1; continue
        loop_body = loop[2]
        prefix = 1 if loop_body and loop_body[0][0] == 'local' and loop_body[0][1] == [iterator, state] else 0
        if prefix: loop_body = loop_body[1:]
        step_targets, call = assignment(loop_body[0]) if loop_body else (None, None)
        if step_targets is None:
            _log_reject('generic-for: first loop statement is not an iterator call assignment')
            out.append(n); i += 1; continue
        if call[0] != 'call' or call[1] != ('var', iterator) or len(step_targets) < 2:
            _log_reject('generic-for: iterator call target or result count mismatch')
            out.append(n); i += 1; continue
        args = call[2]
        if not args or args[0] != ('var', state):
            _log_reject('generic-for: iterator call state argument mismatch')
            out.append(n); i += 1; continue
        if control is not None and len(args) < 2 or control is None and len(args) >= 2 and args[1] != ('k', None):
            _log_reject('generic-for: control/state argument shape mismatch')
            out.append(n); i += 1; continue
        if control is not None and len(args) >= 2 and args[1] != ('var', control):
            _log_reject('generic-for: control variable is not the second call argument')
            out.append(n); i += 1; continue
        key, value = step_targets[0], step_targets[1]
        if key[0] != 'var' or value[0] != 'var' or len(loop_body) < 2:
            _log_reject('generic-for: key/value targets are not plain locals')
            out.append(n); i += 1; continue
        stop = loop_body[1]
        if stop[0] != 'if' or stop[3] is not None or len(stop[2]) != 1 or stop[2][0] != ('break',):
            _log_reject('generic-for: nil-exit check missing or malformed')
            out.append(n); i += 1; continue
        cond = stop[1]
        valid_stop = (cond == ('cmp', '==', ('var', key[1]), ('k', None)) or
                      cond == ('cmp', '==', ('k', None), ('var', key[1])))
        if not valid_stop:
            _log_reject('generic-for: nil-exit condition does not compare the key with nil')
            out.append(n); i += 1; continue
        out.append(('forin', [key[1], value[1]], source, loop_body[2:]))
        i += 2
    return out

# ---------------------------------------------------------------- numeric for recovery
_CMP_FLIP = {'<': '>=', '<=': '>', '>': '<=', '>=': '<'}

def _fornum_recurse(n):
    k = n[0]
    if k == 'if': return ('if', n[1], pass_fornum(n[2]), pass_fornum(n[3]) if n[3] is not None else None)
    if k == 'while': return ('while', n[1], pass_fornum(n[2]))
    if k == 'repeat': return ('repeat', pass_fornum(n[1]), n[2])
    if k == 'forin': return ('forin', n[1], n[2], pass_fornum(n[3]))
    if k == 'fornum': return ('fornum', n[1], n[2], n[3], n[4], pass_fornum(n[5]))
    return n

def _norm_loop_guard(c):
    """Normalize a loop guard to ('cmp', op, a, b); unwrap `not (a > b)` style guards."""
    if c[0] == 'un' and c[1] == 'not' and c[2][0] == 'cmp':
        flipped = _CMP_FLIP.get(c[2][1])
        if flipped is None: return None
        c = ('cmp', flipped, c[2][2], c[2][3])
    return c if c[0] == 'cmp' else None

def _const_step(e):
    """Return a nonzero numeric constant from ('k', v), else None."""
    if e[0] != 'k': return None
    v = e[1]
    if v is True or v is False or not isinstance(v, (int, float)): return None
    if v == 0: return None
    return v

def _writes_to_var(nodes, v):
    for n in nodes:
        if n[0] == 's' and n[1][0] == 'asg':
            if any(t[0] == 'var' and t[1] is v for t in n[1][1]): return True
        for sl in sub_lists(n):
            if _writes_to_var(sl, v): return True
    return False

def _nested_funcs(nodes, acc):
    for n in nodes:
        for e in node_exprs(n):
            def f(x):
                if x[0] == 'func': acc.append(x[1])
                return None
            walk_expr(e, f)
        for sl in sub_lists(n): _nested_funcs(sl, acc)
    return acc

def _body_uses_var(nodes, v):
    for n in nodes:
        for e in node_exprs(n):
            if any(u is v for u in vars_in(e)): return True
        for sl in sub_lists(n):
            if _body_uses_var(sl, v): return True
    return False

def _match_fornum(body, i, init):
    """Try to match, at body[i:i+2], the canonical counter-driven while form:

        local v = <pure start>
        while <guard on v> do
            BODY
            v = v + <const step>   -- final statement
        end

    Returns ((node, next_index), None) on a match, or (None, reason) when any
    element is not provable: a fresh `local` initialiser (an assignment to an
    outer variable is rejected because `for` scopes its variable to the loop), a
    pure loop-invariant limit, a constant nonzero step whose direction matches
    the guard operator, no other write to the counter, no `continue` (it would
    skip the increment), and no closure capturing the counter (a `for` gives
    each iteration a fresh variable; the while form shares one cell).
    """
    if init[0] != 'local' or len(init[1]) != 1 or not init[2] or len(init[2]) != 1:
        return None, None
    v, start = init[1][0], init[2][0]
    if i + 1 >= len(body): return None, None
    loop = _fornum_recurse(body[i + 1])
    if loop[0] != 'while': return None, None
    guard = _norm_loop_guard(loop[1])
    wbody = loop[2]
    if guard is None or not wbody: return None, None
    a, b = guard[2], guard[3]
    op = guard[1]
    if not (a[0] == 'var' and a[1] is v):
        if b[0] == 'var' and b[1] is v:
            a, b = b, a; op = _CMP_FLIP.get(op)
            if op is None: return None, None
        else:
            return None, None
    limit = b
    inc = wbody[-1]
    if inc[0] != 's' or inc[1][0] != 'asg' or inc[1][1] != [('var', v)]:
        return None, 'numeric-for: final loop statement is not a counter assignment'
    inc_e = inc[1][2]
    step = None
    if inc_e[0] == 'bin' and inc_e[1] in ('+', '-') and inc_e[2][0] == 'var' and inc_e[2][1] is v:
        step = _const_step(inc_e[3])
        if step is not None and inc_e[1] == '-': step = -step
    elif inc_e[0] == 'bin' and inc_e[1] == '+' and inc_e[3][0] == 'var' and inc_e[3][1] is v:
        step = _const_step(inc_e[2])
    if step is None:
        return None, 'numeric-for: counter increment is not by a constant'
    if step > 0 and op != '<=' or step < 0 and op != '>=':
        return None, 'numeric-for: guard direction does not match the step sign'
    # start/limit are evaluated once by for; require them pure and counter-free
    if has_impure(start) or has_impure(limit):
        return None, 'numeric-for: start/limit expression is not pure (for evaluates it once)'
    if v in vars_in(start) or v in vars_in(limit):
        return None, 'numeric-for: start/limit depends on the counter itself'
    # the counter must not be written anywhere except the final increment
    if _writes_to_var(wbody[:-1], v):
        return None, 'numeric-for: counter is written inside the loop body'
    # continue would skip the increment: different semantics in a for loop
    if contains_continue(wbody[:-1]):
        return None, 'numeric-for: loop body contains continue (would skip the increment)'
    # a captured counter would share one cell in the while form but get a fresh
    # binding per iteration in a for loop
    if any(_body_uses_var(f.body, v) for f in _nested_funcs(wbody[:-1], [])):
        return None, 'numeric-for: a closure captures the counter variable'
    # the while form leaves the final counter value visible after the loop; a
    # for-scoped variable does not, so any later use forbids the transform
    if _body_uses_var(body[i + 2:], v):
        return None, 'numeric-for: counter is used after the loop'
    return ('fornum', v, start, limit, ('k', step), wbody[:-1]), i + 2, None

def pass_fornum(body):
    """Recover numeric `for v = start, limit, step` loops from the lifted while form.

    Applied only when the instruction-level evidence listed in _match_fornum is
    complete; otherwise the loop is kept exactly as recovered and the reason is
    recorded in REJECT_LOG for --verbose output.
    """
    out = []; i = 0
    while i < len(body):
        n = _fornum_recurse(body[i])
        m = _match_fornum(body, i, n)
        if m[0] is not None:
            out.append(m[0]); i = m[1]; continue
        if m[2]:
            _log_reject(m[2])
        out.append(n); i += 1
    return out

def simplify_cond(e):
    def f(x):
        if x[0] == 'un' and x[1] == 'not':
            y = x[2]
            if y[0] == 'un' and y[1] == 'not': return y[2]
            if y[0] == 'cmp' and y[1] in ('==', '~='): return ('cmp', '~=' if y[1] == '==' else '==', y[2], y[3])
            if y[0] == 'bin' and y[1] in ('and', 'or'):
                return None
    return walk_expr_post_gen(e, f)

def walk_expr_post_gen(e, f):
    t = e[0]
    if t == 'idx': e = (t, walk_expr_post_gen(e[1], f), walk_expr_post_gen(e[2], f))
    elif t in ('bin', 'cmp'): e = (t, e[1], walk_expr_post_gen(e[2], f), walk_expr_post_gen(e[3], f))
    elif t == 'un': e = (t, e[1], walk_expr_post_gen(e[2], f))
    elif t == 'len': e = (t, walk_expr_post_gen(e[1], f))
    elif t == 'call': e = (t, walk_expr_post_gen(e[1], f), [walk_expr_post_gen(a, f) for a in e[2]])
    elif t == 'mcall': e = (t, walk_expr_post_gen(e[1], f), e[2], [walk_expr_post_gen(a, f) for a in e[3]])
    elif t == 'tkv': e = (t, [(walk_expr_post_gen(k, f), walk_expr_post_gen(v, f)) for k, v in e[1]])
    r = f(e)
    return r if r is not None else e

def pass_strip_trailing_return(body):
    if body and body[-1] == ('return', []): return body[:-1]
    return body

# ---------------------------------------------------------------- prelude (anti-tamper) removal
def pass_strip_prelude(body):
    """Strip only clear anti-tamper patterns. Never touch real print(...) with useful args."""
    out = []; i = 0
    def is_select_len(e):
        return e[0] == 'call' and e[1] == ('g', 'select') and len(e[2]) == 2 and e[2][0] == ('k', '#') and e[2][1] == ('vararg',)
    def is_junk_print(call):
        # Only strip print with zero args, or a single constant string that looks like anti-debug
        if call[0] != 'call' or call[1] != ('g', 'print'):
            return False
        args = call[2] if len(call) > 2 else []
        if len(args) == 0:
            return True
        if len(args) == 1 and args[0][0] == 'k' and isinstance(args[0][1], str):
            s = args[0][1].lower()
            # common anti-tamper / debugger messages
            junk_markers = ('tamper', 'debug', 'hook', 'detect', 'protect', 'rbx.lol', 'vm', 'invalid', 'corrupt')
            return any(m in s for m in junk_markers)
        return False
    while i < len(body):
        n = body[i]
        if n[0] == 's' and n[1][0] == 'asg' and len(n[1][1]) == 1 and n[1][1][0][0] == 'var' and is_select_len(n[1][2]):
            v = n[1][1][0][1]
            if i + 1 < len(body) and body[i + 1][0] == 'if' and body[i + 1][3] is None and v in vars_in(body[i + 1][1]):
                t = body[i + 1][2]
                if len(t) == 1 and t[0][0] == 's' and t[0][1][0] == 'expr' and is_junk_print(t[0][1][1]):
                    i += 2; continue
        # also strip standalone junk prints (no surrounding select pattern)
        if n[0] == 's' and n[1][0] == 'expr' and is_junk_print(n[1][1]):
            i += 1; continue
        out.append(n); i += 1
    return out

# ---------------------------------------------------------------- declarations
def collect_occ(body, path, occ, loopflags):
    lid = id(body)
    for idx, n in enumerate(body):
        p = path + [(lid, idx, loopflags)]
        reads_first = True
        for e in node_exprs(n):
            for v in vars_in(e):
                occ.setdefault(v, []).append((p, n))
        for sl in sub_lists(n):
            collect_occ(sl, p, occ, loopflags or n[0] in ('while', 'repeat'))
        # target-only occurrences of asg
        if n[0] == 's' and n[1][0] == 'asg':
            pass

def lca_insert(paths):
    """Return (list_id, insertion index, loopdepth_info) for the LCA of occurrence paths."""
    first = paths[0]
    level = 0
    while True:
        cands = [p[level] if len(p) > level else None for p in paths]
        if any(c is None for c in cands): break
        lids = {c[0] for c in cands}; idxs = {c[1] for c in cands}
        if len(lids) > 1: break
        if len(idxs) > 1:
            return level, min(idxs)
        # same stmt: go deeper only if every path goes deeper
        if all(len(p) > level + 1 for p in paths): level += 1; continue
        return level, cands[0][1]
    return max(level - 1, 0), paths[0][level - 1][1] if level > 0 else 0

def is_pure_def(n, v):
    return n[0] == 's' and n[1][0] == 'asg' and v in [t[1] for t in n[1][1] if t[0] == 'var'] and not any(v in vars_in(e) for e in [n[1][2]])

def pass_declare(func):
    body = func.body
    # Preserve explicit declarations (used by the CFG dispatcher fallback) and
    # avoid inserting a second, narrower-scope local for the same Var.
    explicit = set()
    def find_explicit(b):
        for n in b:
            if n[0] == 'local': explicit.update(n[1])
            if n[0] == 'fornum': explicit.add(n[1])
            for sl in sub_lists(n): find_explicit(sl)
    find_explicit(body)
    skip = set(func.params) | set(func.upvars) | explicit
    occ = {}
    collect_occ(body, [], occ, False)
    # parent list lookup for hoisting out of loops
    lists = {}
    def index_lists(b, parent_info):
        lists[id(b)] = (b, parent_info)
        for idx, n in enumerate(b):
            for sl in sub_lists(n):
                index_lists(sl, (id(b), idx, n[0] in ('while', 'repeat')))
    index_lists(body, None)
    inserts = {}  # list id -> {idx: [vars]}
    for v, ocs in occ.items():
        if v in skip: continue
        paths = [p for p, n in ocs]
        level, idx = lca_insert(paths)
        # which list?
        lid = paths[0][level][0] if len(paths[0]) > level else paths[0][-1][0]
        # first occurrence must be a pure def, otherwise declare before first use anyway (as nil)
        # hoist out of loops if declared inside a loop body but first occurrence is not a pure def
        first_n = ocs[0][1]
        pure = is_pure_def(first_n, v) and level == len(paths[0]) - 1 and paths[0][level][1] == idx
        if not pure:
            # climb out of loop bodies
            cur = lid
            while True:
                b, info = lists[cur]
                if info is None: break
                pid, pidx, isloop = info
                if isloop: lid, idx = pid, pidx; cur = pid; continue
                cur = pid
                break
        inserts.setdefault(lid, {}).setdefault(idx, []).append(v)
    # apply
    for lid, d in inserts.items():
        lst = lists[lid][0]
        for idx in sorted(d, reverse=True):
            vs = d[idx]
            n = lst[idx]
            merged = False
            if n[0] == 's' and n[1][0] == 'asg':
                tg = n[1][1]; tv = [t[1] for t in tg if t[0] == 'var']
                if len(tg) == len(tv) and all(x in vs for x in tv) and not any(x in vars_in(n[1][2]) for x in tv):
                    lst[idx] = ('local', tv, [n[1][2]]); merged = True
                    vs = [x for x in vs if x not in tv]
            if vs:
                lst.insert(idx, ('local', list(vs), None))
        # merge local x + x = e
        i = 0
        while i < len(lst) - 1:
            a, b2 = lst[i], lst[i + 1]
            if a[0] == 'local' and a[2] is None and len(a[1]) == 1 and b2[0] == 's' and b2[1][0] == 'asg' and b2[1][1] == [('var', a[1][0])] \
               and a[1][0] not in vars_in(b2[1][2]) or (a[0] == 'local' and a[2] is None and len(a[1]) == 1 and b2[0] == 's' and b2[1][0] == 'asg'
                    and b2[1][1] == [('var', a[1][0])] and b2[1][2][0] == 'func'):
                lst[i:i+2] = [('local', a[1], [b2[1][2]])]
            else: i += 1

# ---------------------------------------------------------------- naming
GLOBAL_CLASH = {'workspace', 'game', 'script', 'math', 'string', 'table', 'os', 'task', 'print', 'tostring', 'tonumber', 'type', 'pairs', 'ipairs',
                'select', 'next', 'error', 'pcall', 'require', 'wait', 'spawn', 'delay', 'warn', 'typeof', 'Instance', 'Vector3', 'CFrame', 'workspace',
                'shared', 'plugin', 'settings', 'time', 'tick', 'unpack', 'rawget', 'rawset', 'assert', 'coroutine', 'utf8', 'debug', 'bit32', 'Enum'}

def lower_first(s):
    s = re.sub(r'[^A-Za-z0-9_]', '', s)
    if not s: return None
    i = 0
    while i < len(s) - 1 and s[i].isupper() and s[i + 1].isupper(): i += 1   # URLHandler -> urlHandler
    r = (s[:i + 1].lower() if i else s[0].lower()) + s[i + 1:]
    if r[0].isdigit(): r = '_' + r
    return r

EVENT_PARAMS = {'PlayerAdded': ['player'], 'PlayerRemoving': ['player'], 'CharacterAdded': ['character'], 'CharacterRemoving': ['character'],
                'Touched': ['hit'], 'TouchEnded': ['hit'], 'InputBegan': ['input', 'gameProcessed'], 'InputEnded': ['input', 'gameProcessed'],
                'InputChanged': ['input', 'gameProcessed'], 'Heartbeat': ['deltaTime'], 'RenderStepped': ['deltaTime'], 'Stepped': ['time', 'deltaTime'],
                'ChildAdded': ['child'], 'ChildRemoved': ['child'], 'DescendantAdded': ['descendant'], 'OnClientEvent': [], 'OnServerEvent': ['player'],
                'Died': [], 'Changed': ['value'], 'MouseButton1Click': [], 'Activated': [], 'Chatted': ['message']}

def hint_from_expr(e):
    t = e[0]
    if t == 'mcall':
        name, args = e[2], e[3]
        if name == 'GetService' and args and args[0][0] == 'k' and isinstance(args[0][1], str):
            n = lower_first(args[0][1])
            if n in GLOBAL_CLASH: n += 'Service'
            return n
        if name in ('WaitForChild', 'FindFirstChild', 'FindFirstChildOfClass', 'FindFirstChildWhichIsA', 'FindFirstAncestor', 'FindFirstAncestorOfClass') \
           and args and args[0][0] == 'k' and isinstance(args[0][1], str):
            return lower_first(args[0][1])
        if name == 'Clone': return 'clone'
        if name in ('GetChildren', 'GetDescendants', 'GetPlayers'): return 'items' if name != 'GetPlayers' else 'playerList'
        if name == 'Connect' or name == 'connect': return 'connection'
    if t == 'call':
        f = e[1]; args = e[2]
        if f[0] == 'idx' and f[1] == ('g', 'Instance') and f[2] == ('k', 'new') and args and args[0][0] == 'k' and isinstance(args[0][1], str): return lower_first(args[0][1])
        if f == ('g', 'require'): return 'module'
        if f[0] == 'idx' and f[1] == ('g', 'Vector3'): return 'vector'
        if f[0] == 'idx' and f[1] == ('g', 'CFrame'): return 'cframe'
        if f[0] == 'idx' and f[1] == ('g', 'Color3'): return 'color'
        if f[0] == 'idx' and f[1] == ('g', 'UDim2'): return 'size'
        if f == ('g', 'tostring'): return 'text'
        if f == ('g', 'tonumber'): return 'number'
        if f == ('g', 'Instance'): return None
    if t == 'idx' and e[2][0] == 'k' and isinstance(e[2][1], str) and IDENT.match(e[2][1]) and len(e[2][1]) > 2:
        n = lower_first(e[2][1])
        if n in ('new',): return None
        return n
    if t == 'func': return 'callback'
    if t in ('tkv', 'newtable'): return 'tbl'
    if t == 'k':
        if isinstance(e[1], bool): return 'flag'
        if isinstance(e[1], (int, float)): return 'num'
        if isinstance(e[1], str): return 'str'
    if t == 'bin' and e[1] == '..': return 'text'
    if t == 'cmp': return 'isMatch'
    if t == 'len': return 'count'
    if t == 'un' and e[1] == 'not': return 'flag'
    if t == 'g' and e[1] not in GLOBAL_CLASH: return None
    return None

def collect_usage_hints(func):
    """Collect stable property/method clues for variables across nested closures."""
    usage = {}
    seen_funcs = set()

    def inspect_body(body):
        for node in body:
            def inspect(e):
                if e[0] == 'idx' and e[1][0] == 'var' and e[2][0] == 'k' and isinstance(e[2][1], str):
                    usage.setdefault(e[1][1], {'properties': set(), 'methods': set()})['properties'].add(e[2][1])
                elif e[0] == 'mcall' and e[1][0] == 'var':
                    usage.setdefault(e[1][1], {'properties': set(), 'methods': set()})['methods'].add(e[2])
                elif e[0] == 'func' and id(e[1]) not in seen_funcs:
                    seen_funcs.add(id(e[1]))
                    inspect_body(e[1].body)
                return None
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                inspect_body(sub)

    seen_funcs.add(id(func))
    inspect_body(func.body)
    return usage

def hint_from_usage(v, usage):
    clues = usage.get(v)
    if not clues: return None
    props, methods = clues['properties'], clues['methods']
    if props & {'UserId', 'DisplayName', 'PlayerGui', 'Backpack', 'Team', 'TeamColor', 'Character', 'CharacterAdded'}:
        return 'player'
    if props & {'HumanoidRootPart', 'Humanoid', 'WalkSpeed', 'JumpPower', 'Health', 'MaxHealth'}:
        return 'humanoid' if props & {'WalkSpeed', 'JumpPower', 'Health', 'MaxHealth'} else 'character'
    if props & {'Anchored', 'CanCollide', 'CFrame', 'Position', 'Material', 'AssemblyLinearVelocity'}:
        return 'part'
    if props & {'Text', 'PlaceholderText', 'TextEditable'}:
        return 'textBox'
    if props & {'BackgroundColor3', 'Visible', 'AbsoluteSize', 'AbsolutePosition'}:
        return 'guiObject'
    if props & {'Multi', 'Mode', 'Key', 'CurrentValue', 'Type'}:
        return 'option'
    if 'Value' in props:
        return 'option'
    if methods & {'FireServer', 'FireClient', 'FireAllClients', 'InvokeServer', 'InvokeClient'}:
        return 'remote'
    if methods & {'AddRightGroupbox', 'AddLeftGroupbox'}:
        return 'groupbox'
    if methods & {'Connect', 'Once', 'Wait'}:
        return 'signal'
    if methods & {'FindFirstChild', 'WaitForChild', 'GetChildren', 'GetDescendants', 'Destroy', 'Clone'}:
        return 'instance'
    if props & {'Name', 'Parent'}:
        return 'instance'
    return None

def collect_globals(func, acc):
    def f(e):
        if e[0] == 'g': acc.add(e[1])
        if e[0] == 'func': collect_globals(e[1], acc)
    def walk(b):
        for n in b:
            for e in node_exprs(n): walk_expr(e, f)
            for sl in sub_lists(n): walk(sl)
    walk(func.body)

def first_defs(func):
    """Map Var -> defining expression for vars with a single plain assignment/local."""
    defs = {}; cnt = {}
    def walk(b):
        for n in b:
            if n[0] == 'local' and n[2]:
                for i, v in enumerate(n[1]):
                    cnt[v] = cnt.get(v, 0) + 1
                    if len(n[1]) == 1: defs.setdefault(v, n[2][0])
            elif n[0] == 's' and n[1][0] == 'asg':
                for t in n[1][1]:
                    if t[0] == 'var':
                        cnt[t[1]] = cnt.get(t[1], 0) + 1
                        if len(n[1][1]) == 1: defs.setdefault(t[1], n[1][2])
            for sl in sub_lists(n): walk(sl)
    walk(func.body)
    return defs, cnt

class Namer:
    def __init__(s, taken_globals): s.globals = taken_globals; s.confidence = {}; s.report = []
    def unique(s, base, taken):
        if base in LUA_KW or not IDENT.match(base): base = 'v'
        n = base; i = 2
        while n in taken or n in s.globals or n in LUA_KW:
            n = '%s%d' % (base, i); i += 1
        taken.add(n); return n
    def name_func(s, func, taken, param_names=None, parent_hint=None):
        taken = set(taken)
        from semantic import analyze_scope
        semantic = analyze_scope(func)
        defs, cnt = first_defs(func)
        usage = collect_usage_hints(func)
        # params
        for i, p in enumerate(func.params):
            hint = param_names[i] if param_names and i < len(param_names) else None
            usage_hint = hint_from_usage(p, usage) if hint is None else None
            chosen = hint or usage_hint or 'argument'
            p.name = s.unique(chosen, taken)
            if hint or usage_hint:
                s.report.append((p, p.name, 100 if hint else 78,
                                 ('callback parameter contract',) if hint else ('parameter property/method usage',)))
        # vars in order of first appearance
        order = []
        seen = set(func.params) | set(func.upvars)
        def walk(b):
            for n in b:
                for e in node_exprs(n):
                    for v in vars_in(e):
                        if v not in seen: seen.add(v); order.append(v)
                if n[0] == 's' and n[1][0] == 'asg':
                    for t in n[1][1]:
                        if t[0] == 'var' and t[1] not in seen: seen.add(t[1]); order.append(t[1])
                for sl in sub_lists(n): walk(sl)
        walk(func.body)
        for v in order:
            if v.name: continue
            hint = None
            confidence = 0.0; reasons = ()
            evidence = semantic['variables'].get(v)
            if evidence:
                hint, confidence = evidence
                s.confidence[v] = confidence
                reasons = ('scope semantic evidence',)
            elif v in defs and cnt.get(v, 0) == 1: hint = hint_from_expr(defs[v])
            elif v in defs and cnt.get(v, 0) > 1: hint = hint_from_expr(defs[v])
            if hint is None:
                hint = hint_from_usage(v, usage)
                if hint:
                    confidence = 0.78; reasons = ('property/method usage',)
            if hint is None:
                v.name = s.unique('variable', taken)
            else: v.name = s.unique(hint, taken)
            if hint:
                if not reasons: reasons = ('stable defining expression',)
                s.report.append((v, v.name, round(confidence * 100), reasons))
        # children
        def kids(b):
            for n in b:
                for e in node_exprs(n):
                    walk_expr(e, lambda x: visit_func(x))
                for sl in sub_lists(n): kids(sl)
        def visit_func(x):
            if x[0] == 'func': pending.append(x[1])
        pending = []
        kids(func.body)
        # event-callback parameter naming
        hints = {}
        def evwalk(b):
            for n in b:
                for e in node_exprs(n):
                    def f(x):
                        if x[0] == 'mcall' and x[2] in ('Connect', 'connect', 'Once', 'once') and x[1][0] == 'idx' and x[1][2][0] == 'k':
                            for a in x[3]:
                                if a[0] == 'func': hints[id(a[1])] = EVENT_PARAMS.get(x[1][2][1])
                    walk_expr(e, f)
                for sl in sub_lists(n): evwalk(sl)
        evwalk(func.body)
        for ch in pending:
            s.name_func(ch, taken, hints.get(id(ch)) or semantic['parameters'].get(id(ch)))

# ---------------------------------------------------------------- printing
PREC = {'or': 1, 'and': 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '~=': 3, '==': 3, '..': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '//': 7, '^': 10}

def fmt_num(v):
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, int): return str(v)
    if v != v: return '(0/0)'
    if v in (float('inf'), float('-inf')): return 'math.huge' if v > 0 else '-math.huge'
    if v.is_integer() and abs(v) < 1e15: return str(int(v))
    r = repr(v)
    return r

def fmt_str(s):
    if any(ord(c) > 126 for c in s):
        try:
            u = s.encode('latin-1').decode('utf-8')
            s = u
        except (UnicodeDecodeError, UnicodeEncodeError): pass
    out = ['"']
    for ch in s:
        o = ord(ch)
        if ch == '"': out.append('\\"')
        elif ch == '\\': out.append('\\\\')
        elif ch == '\n': out.append('\\n')
        elif ch == '\r': out.append('\\r')
        elif ch == '\t': out.append('\\t')
        elif o < 32 or o == 127: out.append('\\%03d' % o)
        elif o > 126 and o < 256 and not any(ord(c) > 255 for c in s):
            out.append('\\%03d' % o)
        else: out.append(ch)
    out.append('"')
    return ''.join(out)

class Printer:
    def __init__(s, indent='    '): s.ind = indent
    def expr(s, e, ctx, prec=0):
        t = e[0]
        if t == 'k':
            v = e[1]
            if v is None: return 'nil'
            if isinstance(v, str): return fmt_str(v)
            return fmt_num(v)
        if t == 'var': return e[1].name or '?v'
        if t == 'up': return (ctx.upvars[e[1]].name if e[1] < len(ctx.upvars) else 'up%d' % e[1])
        if t == 'g':
            n = e[1]
            if isinstance(n, str) and IDENT.match(n) and n not in LUA_KW: return n
            return '_G[%s]' % fmt_str(str(n))
        if t == 'vararg': return '...'
        if t == 'vsel': return '(...)' if e[1] == 1 else 'select(%d, ...)' % e[1]
        if t == 'newtable': return '{}'
        if t == 'tkv':
            items = []; arr = 1
            for k, v in e[1]:
                if k[0] == 'k' and isinstance(k[1], int) and not isinstance(k[1], bool) and k[1] == arr: items.append(s.expr(v, ctx)); arr += 1
                elif k[0] == 'k' and isinstance(k[1], str) and IDENT.match(k[1]) and k[1] not in LUA_KW: items.append('%s = %s' % (k[1], s.expr(v, ctx)))
                else: items.append('[%s] = %s' % (s.expr(k, ctx), s.expr(v, ctx)))
            if len(items) <= 3 and sum(len(x) for x in items) < 60 and not any('\n' in x for x in items): return '{' + ', '.join(items) + '}'
            return '{' + ', '.join(items) + '}' if not any('\n' in x for x in items) and sum(len(x) for x in items) < 100 else '{\n' + ',\n'.join(s.ind * (ctx.depth + 1) + x for x in items) + '\n' + s.ind * ctx.depth + '}'
        if t == 'idx':
            o = s.prefix(e[1], ctx); k = e[2]
            if k[0] == 'k' and isinstance(k[1], str) and IDENT.match(k[1]) and k[1] not in LUA_KW: return '%s.%s' % (o, k[1])
            return '%s[%s]' % (o, s.expr(k, ctx))
        if t == 'call': return '%s(%s)' % (s.prefix(e[1], ctx), ', '.join(s.expr(a, ctx) for a in e[2]))
        if t == 'mcall':
            m = e[2]
            if IDENT.match(m) and m not in LUA_KW: return '%s:%s(%s)' % (s.prefix(e[1], ctx), m, ', '.join(s.expr(a, ctx) for a in e[3]))
            return '%s[%s](%s)' % (s.prefix(e[1], ctx), fmt_str(m), ', '.join([s.expr(e[1], ctx)] + [s.expr(a, ctx) for a in e[3]]))
        if t == 'func': return s.func(e[1], ctx)
        if t == 'len': return '#' + s.expr(e[1], ctx, 8)
        if t == 'un':
            if e[1] == 'not':
                r = 'not ' + s.expr(e[2], ctx, 8)
            else: r = '-' + s.expr(e[2], ctx, 8)
            return '(%s)' % r if prec > 8 else r
        if t == 'cmp' or t == 'bin':
            op = e[1]; p = PREC[op]
            right_assoc = op in ('..', '^')
            a = s.expr(e[2], ctx, p + (1 if right_assoc else 0) if True else p)
            b = s.expr(e[3], ctx, p + (0 if right_assoc else 1))
            # comparison chaining needs parens on both sides
            r = '%s %s %s' % (a, op, b)
            return '(%s)' % r if p < prec or (p == prec and False) else r
        if t == 'unres_closure': return 'function(...) end'
        if t == 'multiexp': return s.expr(e[2], ctx)
        if t == 'param': return 'p%d' % (e[1] + 1)
        return 'nil'
    def prefix(s, e, ctx):
        r = s.expr(e, ctx, 11)
        if e[0] in ('var', 'up', 'g', 'idx', 'call', 'mcall'): return r
        # expr() already parenthesises when required at high precedence; do not
        # wrap a second time (avoid ((a - b)).Magnitude style output)
        if r.startswith('(') and r.endswith(')'): return r
        return '(%s)' % r
    def func(s, f, ctx):
        params = [p.name for p in f.params] + (['...'] if f.vararg else [])
        sub = Ctx(f, ctx.depth + 1)
        body = s.block(f.body, sub)
        # never emit decompiler comments — header only is allowed in final file
        if not body.strip(): return 'function(%s) end' % ', '.join(params)
        return 'function(%s)\n%s%s' % (', '.join(params), body, s.ind * ctx.depth + 'end')
    def block(s, body, ctx):
        out = []
        for n in body:
            line = s.node(n, ctx)
            if line:  # skip silent nodes (gotos / unknowns) so no blank noise
                out.append(line)
        return ''.join(out)
    def line(s, ctx, text): return s.ind * ctx.depth + text + '\n'
    def node(s, n, ctx):
        k = n[0]; I = s.ind * ctx.depth
        if k == 's':
            st = n[1]
            if st[0] == 'asg':
                tg = ', '.join(s.target(t, ctx) for t in st[1])
                return s.line(ctx, '%s = %s' % (tg, s.expr(st[2], ctx)))
            if st[0] == 'expr':
                e = st[1]
                if e[0] in ('call', 'mcall'):
                    txt = s.expr(e, ctx)
                    return s.line(ctx, (';' if txt.startswith('(') else '') + txt)
                return s.line(ctx, 'local _ = %s' % s.expr(e, ctx))
            if st[0] == 'setidx':
                return s.line(ctx, '%s = %s' % (s.expr(('idx', st[1], st[2]), ctx), s.expr(st[3], ctx)))
            if st[0] == 'setup':
                return s.line(ctx, '%s = %s' % (ctx.upvars[st[1]].name if st[1] < len(ctx.upvars) else 'up%d' % st[1], s.expr(st[2], ctx)))
            if st[0] == 'setg': return s.line(ctx, '%s = %s' % (s.expr(('g', st[1]), ctx), s.expr(st[2], ctx)))
        if k == 'local':
            names = ', '.join(v.name for v in n[1])
            if n[2] is None: return s.line(ctx, 'local ' + names)
            if len(n[1]) == 1 and n[2][0][0] == 'func' and n[1][0] in n[2][0][1].upvars:
                f = n[2][0][1]; params = [p.name for p in f.params] + (['...'] if f.vararg else [])
                txt = s.func(f, ctx)
                return s.line(ctx, 'local function %s%s' % (n[1][0].name, txt[len('function'):]))
            return s.line(ctx, 'local %s = %s' % (names, ', '.join(s.expr(e, ctx) for e in n[2])))
        if k == 'if':
            out = s.line(ctx, 'if %s then' % s.expr(n[1], ctx))
            out += s.block(n[2], ctx.inner())
            e = n[3]
            while e is not None:
                if len(e) == 1 and e[0][0] == 'if':
                    out += s.line(ctx, 'elseif %s then' % s.expr(e[0][1], ctx))
                    out += s.block(e[0][2], ctx.inner()); e = e[0][3]
                else:
                    out += s.line(ctx, 'else'); out += s.block(e, ctx.inner()); e = None
            return out + s.line(ctx, 'end')
        if k == 'while':
            return s.line(ctx, 'while %s do' % s.expr(n[1], ctx)) + s.block(n[2], ctx.inner()) + s.line(ctx, 'end')
        if k == 'forin':
            names = ', '.join(v.name for v in n[1])
            return s.line(ctx, 'for %s in %s do' % (names, s.expr(n[2], ctx))) + s.block(n[3], ctx.inner()) + s.line(ctx, 'end')
        if k == 'fornum':
            v = n[1]
            step = n[4]
            if step == ('k', 1):
                head = 'for %s = %s, %s do' % (v.name, s.expr(n[2], ctx), s.expr(n[3], ctx))
            else:
                head = 'for %s = %s, %s, %s do' % (v.name, s.expr(n[2], ctx), s.expr(n[3], ctx), s.expr(step, ctx))
            return s.line(ctx, head) + s.block(n[5], ctx.inner()) + s.line(ctx, 'end')
        if k == 'repeat':
            return s.line(ctx, 'repeat') + s.block(n[1], ctx.inner()) + s.line(ctx, 'until %s' % s.expr(n[2], ctx))
        if k == 'return':
            return s.line(ctx, 'return ' + ', '.join(s.expr(e, ctx) for e in n[1]) if n[1] else 'return')
        if k == 'break': return s.line(ctx, 'break')
        if k == 'continue': return s.line(ctx, 'continue')
        if k == 'goto':
            # silent no-op instead of comment (user requested header-only comments)
            return ''
        return ''
    def target(s, t, ctx):
        if t[0] == 'var': return t[1].name
        return '_'

class Ctx:
    def __init__(s, func, depth): s.upvars = func.upvars if hasattr(func, 'upvars') else []; s.depth = depth; s.func = func
    def inner(s): return Ctx(s.func, s.depth + 1)
