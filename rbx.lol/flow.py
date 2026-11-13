from cfg import *

class Var:
    _n = 0
    def __init__(s, key):
        Var._n += 1; s.uid = Var._n; s.key = key; s.name = None; s.param = None; s.ndefs = 0; s.nuses = 0; s.hint = None
    def __repr__(s): return 'V%d%s' % (s.uid, s.key)

def use_key(e):
    if e[0] == 'reg': return ('r', e[1], e[2])
    if e[0] in ('cellreg', 'cellref'): return ('c', e[1])
    return None
def target_key(t):
    if t[0] == 'reg': return ('r', t[1], t[2])
    if t[0] == 'cell': return ('c', t[1])
    return None

def stmt_exprs(st):
    k = st[0]
    if k == 'asg': return [st[2]]
    if k == 'expr': return [st[1]]
    if k == 'setidx': return [st[1], st[2], st[3]]
    if k in ('setup', 'setg'): return [st[2]]
    return []
def term_exprs(t):
    if t[0] == 'ret': return list(t[1])
    if t[0] == 'cond': return [t[1]]
    return []

def collect_uses(e, out):
    def f(x):
        if use_key(x): out.append(x)
    walk_expr(e, f)

class UF:
    def __init__(s): s.p = {}
    def find(s, x):
        s.p.setdefault(x, x)
        while s.p[x] != x:
            s.p[x] = s.p[s.p[x]]; x = s.p[x]
        return x
    def union(s, a, b):
        a, b = s.find(a), s.find(b)
        if a != b: s.p[b] = a

def build_webs(fn):
    blocks = fn['blocks']; params = fn['params']
    ids = sorted(blocks)
    # def ids
    defs = []   # (kind, block, stmt idx, tidx, key)
    defid = {}
    entry = {}
    for (b, i), pn in params.items():
        did = len(defs); defs.append(('entry', None, None, pn, ('r', b, i))); entry[('r', b, i)] = did
    for bid in ids:
        for si, st in enumerate(blocks[bid].stmts):
            if st[0] == 'asg':
                for ti, t in enumerate(st[1]):
                    k = target_key(t)
                    if k: defid[(bid, si, ti)] = len(defs); defs.append(('stmt', bid, si, ti, k))
    # gen/kill
    gen = {}
    for bid in ids:
        g = {}
        for si, st in enumerate(blocks[bid].stmts):
            if st[0] == 'asg':
                for ti, t in enumerate(st[1]):
                    k = target_key(t)
                    if k: g[k] = defid[(bid, si, ti)]
        gen[bid] = g
    IN = {b: {} for b in ids}; OUT = {b: {} for b in ids}
    IN[0] = {k: {d} for k, d in entry.items()}
    changed = True
    while changed:
        changed = False
        for bid in ids:
            if bid != 0 or True:
                new = {k: set(v) for k, v in IN[0].items()} if bid == 0 else {}
                for p in blocks[bid].pred:
                    for k, s in OUT[p].items(): new.setdefault(k, set()).update(s)
            out = {k: set(v) for k, v in new.items()}
            for k, d in gen[bid].items(): out[k] = {d}
            if new != IN[bid] or out != OUT[bid]: IN[bid] = new; OUT[bid] = out; changed = True
    uf = UF(); use_defs = {}
    counter = 0
    for bid in ids:
        cur = {k: set(v) for k, v in IN[bid].items()}
        b = blocks[bid]
        def visit(es):
            nonlocal counter
            for e in es:
                us = []; collect_uses(e, us)
                for u in us:
                    ds = cur.get(use_key(u), set())
                    use_defs[counter] = ds; counter += 1
                    ds = sorted(ds)
                    for d in ds[1:]: uf.union(ds[0], d)
                    for d in ds: uf.find(d)
        for si, st in enumerate(b.stmts):
            visit(stmt_exprs(st))
            if st[0] == 'asg':
                for ti, t in enumerate(st[1]):
                    k = target_key(t)
                    if k: cur[k] = {defid[(bid, si, ti)]}
        visit(term_exprs(b.term))
    # make vars
    var_of = {}
    def var_for(d):
        r = uf.find(d)
        if r not in var_of:
            v = Var(defs[r][4]); var_of[r] = v
        return var_of[r]
    for d in range(len(defs)):
        v = var_for(d); v.ndefs += 1
        if defs[d][0] == 'entry': v.param = defs[d][3]
    # rewrite
    counter = 0
    for bid in ids:
        b = blocks[bid]
        def rw(e):
            nonlocal counter
            def f(x):
                nonlocal counter
                if use_key(x):
                    ds = use_defs[counter]; counter += 1
                    if not ds: return ('k', None)
                    v = var_for(min(ds)); return ('var', v)
            return walk_expr(e, f)
        new = []
        for si, st in enumerate(b.stmts):
            st = map_stmt(st, rw)
            if st[0] == 'asg':
                tg = []
                for ti, t in enumerate(st[1]):
                    k = target_key(t)
                    tg.append(('var', var_for(defid[(bid, si, ti)])) if k else t)
                st = ('asg', tg, st[2])
            new.append(st)
        t = b.term
        if t[0] == 'ret': t = ('ret', [rw(e) for e in t[1]])
        elif t[0] == 'cond': t = ('cond', rw(t[1]), t[2], t[3])
        b.stmts = new; b.term = t
    return var_of

# ------------------------------------------------------------------ simplification
IMPURE = ('call', 'mcall', 'tkv', 'idx', 'g', 'len', 'newtable', 'closure', 'vararg')
def has_impure(e):
    found = []
    def f(x):
        if x[0] in IMPURE: found.append(x)
    walk_expr(e, f); return bool(found)
def has_call(e):
    found = []
    def f(x):
        if x[0] in ('call', 'mcall'): found.append(x)
    walk_expr(e, f); return bool(found)
def vars_in(e):
    out = []
    def f(x):
        if x[0] == 'var': out.append(x[1])
    walk_expr(e, f); return out
def first_impure_is(e, target):
    """Evaluation-order check: True if no impure node is evaluated before the `var target` use."""
    order = []
    def f(x):
        if x[0] == 'var' and x[1] is target: order.append('T')
        elif x[0] in ('call', 'idx', 'g', 'len'): pass
    # post-order evaluation order: walk children before node itself
    res = []
    def ev(x):
        t = x[0]
        if t == 'var':
            if x[1] is target: res.append('T')
            return
        if t == 'idx': ev(x[1]); ev(x[2]); res.append('I'); return
        if t in ('bin', 'cmp'): ev(x[2]); ev(x[3]); return
        if t == 'un': ev(x[2]); return
        if t == 'len': ev(x[1]); res.append('I'); return
        if t == 'call': ev(x[1]); [ev(a) for a in x[2]]; res.append('I'); return
        if t == 'mcall': ev(x[1]); [ev(a) for a in x[3]]; res.append('I'); return
        if t == 'closure': [ev(a) for a in x[3]]; return
        if t == 'tablelit': [ev(a) for a in x[1]]; return
        if t == 'tkv':
            for k, v in x[1]: ev(k); ev(v)
            res.append('I'); return
        if t == 'g': res.append('I'); return
    ev(e)
    for r in res:
        if r == 'T': return True
        return False
    return False

def count_vars(blocks):
    cnt = {}
    for b in blocks.values():
        for st in b.stmts:
            for e in stmt_exprs(st):
                for v in vars_in(e): cnt[v] = cnt.get(v, 0) + 1
        for e in term_exprs(b.term):
            for v in vars_in(e): cnt[v] = cnt.get(v, 0) + 1
    return cnt

def subst_expr(e, v, repl):
    return walk_expr(e, lambda x: repl if (x[0] == 'var' and x[1] is v) else None)

def simplify(fn, peephole=None):
    blocks = fn['blocks']
    for _round in range(50):
        changed = False
        cnt = count_vars(blocks)
        # fold table constructors
        for b in blocks.values():
            i = 0
            while i < len(b.stmts):
                st = b.stmts[i]
                if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'var' and st[2][0] in ('newtable', 'tkv') and st[1][0][1].key[0] == 'r':
                    v = st[1][0][1]; pairs = list(st[2][1]) if st[2][0] == 'tkv' else []
                    j = i + 1
                    while j < len(b.stmts):
                        s2 = b.stmts[j]
                        if s2[0] == 'setidx' and s2[1] == ('var', v) and v not in vars_in(s2[2]) and v not in vars_in(s2[3]) \
                           and not any(has_call(x) for x in (s2[2], s2[3])):
                            pairs.append((s2[2], s2[3])); j += 1
                        else: break
                    if j > i + 1:
                        b.stmts[i] = ('asg', st[1], ('tkv', pairs)); del b.stmts[i+1:j]; changed = True
                i += 1
        # dead defs
        for b in blocks.values():
            new = []
            for st in b.stmts:
                if st[0] == 'asg':
                    tg = st[1]
                    live = [t for t in tg if t[0] == 'var' and cnt.get(t[1], 0) > 0 and t[1].param is None] 
                    alive_any = any(t[0] == 'var' and cnt.get(t[1], 0) > 0 for t in tg)
                    if not alive_any:
                        if has_call(st[2]): new.append(('expr', st[2]))
                        elif st[2][0] == 'closure': pass
                        else: pass
                        changed = True; continue
                    if len(tg) > 1:
                        tg2 = [t if (t[0] == 'var' and cnt.get(t[1], 0) > 0) else ('dummy',) for t in tg]
                        while tg2 and tg2[-1] == ('dummy',) and len(tg2) > 1: tg2.pop()
                        if tg2 != tg: st = ('asg', tg2, st[2]); changed = True
                new.append(st)
            b.stmts = new
        cnt = count_vars(blocks)
        # inline single def / single use
        for b in blocks.values():
            i = len(b.stmts) - 1
            while i >= 0:
                st = b.stmts[i]
                if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'var':
                    v = st[1][0][1]
                    if v.ndefs == 1 and v.param is None and cnt.get(v, 0) == 1 and v.key[0] == 'r':
                        expr = st[2]
                        # locate the use
                        loc = None
                        for j in range(i + 1, len(b.stmts)):
                            if any(v in vars_in(e) for e in stmt_exprs(b.stmts[j])): loc = j; break
                        if loc is None and any(v in vars_in(e) for e in term_exprs(b.term)): loc = len(b.stmts)
                        if loc is not None:
                            ok = True
                            imp = has_impure(expr)
                            rv = set(vars_in(expr))
                            for j in range(i + 1, loc):
                                s2 = b.stmts[j]
                                if imp and s2[0] == 'setidx' and not has_call(expr) and not (s2[1][0] == 'var' and s2[1][1] in rv): pass
                                elif imp and s2[0] in ('expr', 'setidx', 'setup', 'setg'): ok = False
                                if imp and s2[0] == 'asg' and has_impure(s2[2]) and has_call(s2[2]): ok = False
                                if imp and s2[0] == 'asg' and has_call(expr) and has_impure(s2[2]): ok = False
                                if s2[0] == 'asg' and any(t[0] == 'var' and t[1] in rv for t in s2[1]): ok = False
                            if ok and imp:
                                tgt = stmt_exprs(b.stmts[loc]) if loc < len(b.stmts) else term_exprs(b.term)
                                ue = [e for e in tgt if v in vars_in(e)][0]
                                # impure value must be first evaluated item in the using statement
                                prior = [e for e in tgt if e is not ue and tgt.index(e) < tgt.index(ue) and has_impure(e)]
                                if prior or not first_impure_is(ue, v): ok = False
                                if loc < len(b.stmts) and b.stmts[loc][0] == 'asg' and any(t[0] != 'var' for t in b.stmts[loc][1]): ok = False
                            if ok:
                                if loc < len(b.stmts):
                                    b.stmts[loc] = map_stmt(b.stmts[loc], lambda e: subst_expr(e, v, expr))
                                else:
                                    t = b.term
                                    if t[0] == 'ret': b.term = ('ret', [subst_expr(e, v, expr) for e in t[1]])
                                    elif t[0] == 'cond': b.term = ('cond', subst_expr(t[1], v, expr), t[2], t[3])
                                del b.stmts[i]; changed = True; cnt = count_vars(blocks)
                i -= 1
        # alias propagation: v = u  where both single-def (u never reassigned)
        for b in blocks.values():
            for i, st in enumerate(b.stmts):
                if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'var' and st[2][0] == 'var':
                    v = st[1][0][1]; u = st[2][1]
                    if v.ndefs == 1 and u.ndefs == 1 and v.param is None and u.param is None and v is not u and v.key[0] == 'r' and u.key[0] == 'r':
                        for b2 in blocks.values():
                            b2.stmts = [map_stmt(s, lambda e: subst_expr(e, v, st[2])) for s in b2.stmts]
                            t = b2.term
                            if t[0] == 'ret': b2.term = ('ret', [subst_expr(e, v, st[2]) for e in t[1]])
                            elif t[0] == 'cond': b2.term = ('cond', subst_expr(t[1], v, st[2]), t[2], t[3])
                        del b.stmts[i]; changed = True; break
            else: continue
            break
        # constant / copy propagation (single def)
        for b in blocks.values():
            for i, st in enumerate(b.stmts):
                if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'var':
                    v = st[1][0][1]
                    if v.ndefs == 1 and v.param is None and st[2][0] == 'k' and v.key[0] == 'r':
                        for b2 in blocks.values():
                            b2.stmts = [map_stmt(s, lambda e: subst_expr(e, v, st[2])) for s in b2.stmts]
                            t = b2.term
                            if t[0] == 'ret': b2.term = ('ret', [subst_expr(e, v, st[2]) for e in t[1]])
                            elif t[0] == 'cond': b2.term = ('cond', subst_expr(t[1], v, st[2]), t[2], t[3])
                        changed = True; break
            else: continue
            break
        if peephole:
            before = repr([(b.stmts, b.term) for b in blocks.values()])
            for b in blocks.values():
                b.stmts = [map_stmt(s, lambda e: walk_expr_post(e, peephole)) for s in b.stmts]
                t = b.term
                if t[0] == 'ret': b.term = ('ret', [walk_expr_post(e, peephole) for e in t[1]])
                elif t[0] == 'cond': b.term = ('cond', walk_expr_post(t[1], peephole), t[2], t[3])
            if repr([(b.stmts, b.term) for b in blocks.values()]) != before: changed = True
        if not changed: break

def walk_expr_post(e, f):
    t = e[0]
    if t == 'idx': e = (t, walk_expr_post(e[1], f), walk_expr_post(e[2], f))
    elif t in ('bin', 'cmp'): e = (t, e[1], walk_expr_post(e[2], f), walk_expr_post(e[3], f))
    elif t == 'un': e = (t, e[1], walk_expr_post(e[2], f))
    elif t == 'len': e = (t, walk_expr_post(e[1], f))
    elif t == 'call': e = (t, walk_expr_post(e[1], f), [walk_expr_post(a, f) for a in e[2]])
    elif t == 'mcall': e = (t, walk_expr_post(e[1], f), e[2], [walk_expr_post(a, f) for a in e[3]])
    elif t == 'closure': e = (t, e[1], e[2], [walk_expr_post(a, f) for a in e[3]])
    elif t == 'tablelit': e = (t, [walk_expr_post(a, f) for a in e[1]])
    elif t == 'tkv': e = (t, [(walk_expr_post(k, f), walk_expr_post(v, f)) for k, v in e[1]])
    r = f(e)
    return r if r is not None else e
