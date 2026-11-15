from lift import *

def _is_sq_mod4(e):
    # (a*a) % 4  -> values only {0,1} for integers
    return e[0] == 'bin' and e[1] == '%' and e[3] == ('k', 4) and e[2][0] == 'bin' and e[2][1] == '*' and e[2][2] == e[2][3]

def _is_band_bxor_sum(lhs, rhs):
    # 2*band(a,b) + bxor(a,b)  vs  a + b   (identity a+b == 2*(a&b) + (a^b))
    def call_name(x):
        if x[0] == 'call' and x[1][0] == 'idx' and x[1][1] == ('g', 'bit32') and x[1][2][0] == 'k': return x[1][2][1]
        return None
    if not (lhs[0] == 'bin' and lhs[1] == '+'): return False
    a_, b_ = lhs[2], lhs[3]
    def pick(x):
        if x[0] == 'bin' and x[1] == '*' and x[2] == ('k', 2) and call_name(x[3]) == 'band': return x[3]
        if x[0] == 'bin' and x[1] == '*' and x[3] == ('k', 2) and call_name(x[2]) == 'band': return x[2]
    band = pick(a_) or pick(b_)
    if band is None: return False
    bx = b_ if pick(a_) else a_
    if call_name(bx) != 'bxor': return False
    if not (rhs[0] == 'bin' and rhs[1] == '+'): return False
    return sorted(map(repr, band[2])) == sorted(map(repr, bx[2])) == sorted(map(repr, rhs[2:4])) or \
           (band[2] == bx[2] and set([repr(rhs[2]), repr(rhs[3])]) == set([repr(band[2][0]), repr(band[2][1])]) and False) or \
           (band[2] == bx[2] and [repr(x) for x in band[2]] and set(repr(x) for x in band[2]) == set([repr(rhs[2]), repr(rhs[3])]))

def fold_cond(c):
    """Return ('k', True/False) when the condition is a known identity, else c."""
    if c[0] == 'cmp' and c[2] == c[3] and c[2][0] in ('var', 'k') and c[1] in ('==', '~='):
        return ('k', c[1] == '==')
    if c[0] == 'cmp' and c[1] == '==' and _is_sq_mod4(c[2]) and c[3] == ('k', 2): return ('k', False)
    if c[0] == 'cmp' and c[1] == '~=' and _is_band_bxor_sum(c[2], c[3]): return ('k', False)
    if c[0] == 'cmp' and c[1] == '~=' and _is_band_bxor_sum(c[3], c[2]): return ('k', False)
    if c[0] == 'cmp' and c[1] == '==' and _is_band_bxor_sum(c[2], c[3]): return ('k', True)
    return c

def fold_ast(body):
    out = []
    for n in body:
        k = n[0]
        if k == 'if':
            c = walk_expr_post_gen(n[1], fold_cond)
            t = fold_ast(n[2]); e = fold_ast(n[3]) if n[3] is not None else None
            if c == ('k', False):
                if e is not None: out.extend(e)
                continue
            if c == ('k', True):
                out.extend(t); continue
            out.append(('if', c, t, e))
        elif k == 'while': out.append(('while', walk_expr_post_gen(n[1], fold_cond), fold_ast(n[2])))
        elif k == 'forin': out.append(('forin', n[1], walk_expr_post_gen(n[2], fold_cond), fold_ast(n[3])))
        elif k == 'fornum': out.append(('fornum', n[1], n[2], n[3], n[4], fold_ast(n[5])))
        elif k == 'repeat': out.append(('repeat', fold_ast(n[1]), walk_expr_post_gen(n[2], fold_cond)))
        else: out.append(n)
    return out

PURE_CALLS = {('g', 'select')}
def _pure(e):
    t = e[0]
    if t in ('k', 'var', 'up', 'g', 'vararg', 'vsel', 'newtable', 'func', 'closure', 'varargn', 'param'): return True
    if t == 'call' and e[1] in PURE_CALLS: return all(_pure(a) for a in e[2])
    if t == 'un': return _pure(e[2])
    if t in ('bin', 'cmp'): return _pure(e[2]) and _pure(e[3])
    if t == 'tkv': return all(_pure(k) and _pure(v) for k, v in e[1])
    return False

def _uses(body, acc):
    def f(x):
        if x[0] == 'var': acc.add(x[1])
        if x[0] == 'func':
            for n in x[1].body: _uses_node(n, acc)
    def _uses_node(n, acc2):
        if n[0] == 'local':
            for e in (n[2] or []): walk_expr(e, f)
        elif n[0] == 's' and n[1][0] == 'asg':
            for t in n[1][1]:
                if t[0] != 'var': walk_expr(t, f)
            walk_expr(n[1][2], f)
        else:
            for e in node_exprs(n): walk_expr(e, f)
        for sl in sub_lists(n):
            for m in sl: _uses_node(m, acc2)
    for n in body: _uses_node(n, acc)

def pass_dead_locals(body, used=None):
    if used is None:
        used = set(); _uses(body, used)
    out = []
    for n in body:
        k = n[0]
        if k == 'local':
            names, exprs = n[1], n[2]
            if all(v not in used for v in names) and (exprs is None or all(_pure(e) for e in exprs)):
                continue
            out.append(n)
        elif k == 's' and n[1][0] == 'asg':
            tg = n[1][1]
            if all(t[0] == 'var' and t[1] not in used for t in tg) and _pure(n[1][2]): continue
            out.append(n)
        elif k == 's' and n[1][0] == 'expr' and n[1][1] == ('call', ('g', 'select'), [('k', '#'), ('vararg',)]):
            continue
        elif k == 'if': out.append(('if', n[1], pass_dead_locals(n[2], used), pass_dead_locals(n[3], used) if n[3] is not None else None))
        elif k == 'while': out.append(('while', n[1], pass_dead_locals(n[2], used)))
        elif k == 'forin': out.append(('forin', n[1], n[2], pass_dead_locals(n[3], used)))
        elif k == 'fornum': out.append(('fornum', n[1], n[2], n[3], n[4], pass_dead_locals(n[5], used)))
        elif k == 'repeat': out.append(('repeat', pass_dead_locals(n[1], used), n[2]))
        else: out.append(n)
    return out
