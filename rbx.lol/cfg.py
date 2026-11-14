from ir import *

class Block:
    def __init__(s, bid, pcs):
        s.id = bid; s.pcs = pcs; s.stmts = []; s.term = None; s.succ = []; s.pred = []
    def __repr__(s): return 'B%d' % s.id

def neg(c):
    if c[0] == 'un' and c[1] == 'not': return c[2]
    return ('un', 'not', c)

def walk_expr(e, f):
    """Apply f to every expression node (pre-order); f returns replacement or None."""
    r = f(e)
    if r is not None: e = r
    t = e[0]
    if t in ('idx',): return (t, walk_expr(e[1], f), walk_expr(e[2], f))
    if t == 'bin' or t == 'cmp': return (t, e[1], walk_expr(e[2], f), walk_expr(e[3], f))
    if t == 'un': return (t, e[1], walk_expr(e[2], f))
    if t == 'len': return (t, walk_expr(e[1], f))
    if t == 'call': return (t, walk_expr(e[1], f), [walk_expr(a, f) for a in e[2]])
    if t == 'mcall': return (t, walk_expr(e[1], f), e[2], [walk_expr(a, f) for a in e[3]])
    if t == 'closure': return (t, e[1], e[2], [walk_expr(a, f) for a in e[3]])
    if t == 'tablelit': return (t, [walk_expr(a, f) for a in e[1]])
    if t == 'tkv': return (t, [(walk_expr(k, f), walk_expr(v, f)) for k, v in e[1]])
    if t == 'func': return (t, e[1], [walk_expr(a, f) for a in e[2]])
    return e

def _return_targets(*effect_lists):
    targets = {}
    for effects in effect_lists:
        for e in effects:
            if e[0] == 'w' and e[3][0] == 'ret':
                targets[(e[3][1], e[3][2])] = ('reg', e[1], e[2])
    return targets

def _resolve_return_refs(expr, targets):
    def replace(e):
        if e[0] == 'ret': return targets.get((e[1], e[2]), ('k', None))
    return walk_expr(expr, replace)

def build_function(r, nprotos_ok=None):
    """Build blocks for a proto analysis result `r`. Returns dict with blocks, entry, params."""
    sem, sem2 = r['sem'], r['sem2']
    n = len(sem)
    cells = CellInfo(sem)
    ctx = {'cells': cells, 'pc': 0}
    boxed = cells
    S1 = {}; S2 = {}
    def get(pc):
        if pc not in S1:
            if pc >= n or sem[pc] is None: raise Unsupported('bad pc %d' % pc)
            ctx['pc'] = pc
            S1[pc] = sig(sem[pc], ctx); S2[pc] = sig(sem2[pc], ctx)
        return S1[pc], S2[pc]
    # reachability
    reach = []; seen = set(); work = [0]
    while work:
        pc = work.pop()
        if pc in seen: continue
        if pc >= n or sem[pc] is None: continue
        seen.add(pc); l1, _ = get(pc)
        for lf in l1:
            if lf['exit'] != 'ret': work.append(lf['pc'])
    leaders = {0}
    for pc in seen:
        l1, _ = get(pc)
        if len(l1) > 1 or l1[0]['exit'] == 'jump':
            for lf in l1: leaders.add(lf['pc'])
        if len(l1) > 1 or l1[0]['exit'] in ('jump', 'ret'): leaders.add(pc + 1)
    leaders = sorted(x for x in leaders if x in seen)
    blocks = {}; bypc = {}
    order = sorted(seen)
    cur = None
    for pc in order:
        if pc in leaders or cur is None or order[order.index(pc) - 1] + 1 != pc if False else (pc in leaders or cur is None):
            cur = Block(len(blocks), []); blocks[cur.id] = cur
        cur.pcs.append(pc); bypc[pc] = cur
    # a block must also break if the next pc in `order` is not consecutive
    fixed = []; nb = {}
    for b in blocks.values():
        part = [b.pcs[0]]
        pieces = [part]
        for pc in b.pcs[1:]:
            if pc != part[-1] + 1 or pc in leaders: part = [pc]; pieces.append(part)
            else: part.append(pc)
        for pcs in pieces:
            nbk = Block(len(nb), pcs); nb[nbk.id] = nbk
    blocks = nb; bypc = {}
    for b in blocks.values():
        for pc in b.pcs: bypc[pc] = b
    def blk(pc):
        if pc not in bypc:
            why = r.get('errors', {}).get(pc, 'instruction was not reached by the symbolic run')
            raise Unsupported('control flow reaches instruction %d which could not be analysed (%s)' % (pc, why))
        return bypc[pc].id
    params = r['params']
    owner = {}                       # virtual block id -> real block id it belongs to
    def vblock(stmts, term, cur):
        vb = Block(len(blocks), []); vb.stmts = stmts; vb.term = term
        blocks[vb.id] = vb; owner[vb.id] = cur; return vb.id
    def pair2(l1, l2):
        return {id(a): (l2[i] if l2 is not None and len(l2) == len(l1) else None) for i, a in enumerate(l1)}
    def stmts_for(lf, lf2, a, z, pc):
        # A branch split may place a call in the common prefix and its return
        # register writes in a branch slice; retain full effects for pairing.
        s2 = {'effects': lf2['effects'][a:z], '_all_effects': lf2['effects'], 'rv': None, 'top': None} if lf2 is not None else {'effects': [], '_all_effects': [], 'rv': None, 'top': None}
        return effects_to_stmts(dict(lf, effects=lf['effects'][a:z], _all_effects=lf['effects']), s2, cells, pc)
    def term_for(lf, lf2):
        targets = _return_targets(lf['effects'], lf2['effects'] if lf2 is not None else [])
        if lf['exit'] == 'ret':
            t = ('ret', lf['rv'] if lf['rv'] is not None else [])
            if lf2 is not None and lf2['rv'] is not None and len(lf2['rv']) != len(t[1]) and t[1]:
                t = ('ret', [('multi', t[1][0])])
            return ('ret', [_resolve_return_refs(e, targets) for e in t[1]])
        if lf['exit'] == 'jump' or lf['pc'] in bypc:
            return ('goto', blk(lf['pc']))
        return ('ret', [])
    def emit(group, pc, start, partner, cur):
        """Statements and terminator for paths that share every decision before `start`."""
        n = max(len(l['conds']) for l in group)
        j = None
        for k in range(n):
            keys = set((repr(l['conds'][k][0]), l['conds'][k][1]) if k < len(l['conds']) else None for l in group)
            if len(keys) > 1: j = k; break
        if j is None:
            g = group[0]
            return stmts_for(g, partner[id(g)], start, len(g['effects']), pc), term_for(g, partner[id(g)])
        if any(j >= len(l['conds']) for l in group): raise Unsupported('inconsistent decisions at %d' % pc)
        g0 = group[0]
        cut = g0['cpos'][j] if g0.get('cpos') else len(g0['effects'])
        cut = max(cut, start)
        stmts = stmts_for(g0, partner[id(g0)], start, cut, pc)
        partner_lf = partner[id(g0)]
        cond_effects2 = partner_lf['effects'] if partner_lf is not None else []
        cond = _resolve_return_refs(g0['conds'][j][0], _return_targets(g0['effects'], cond_effects2))
        T = [l for l in group if l['conds'][j][1]]
        F = [l for l in group if not l['conds'][j][1]]
        if not T or not F: raise Unsupported('decision %d does not split paths at %d' % (j, pc))
        tb = vblock(*emit(T, pc, cut, partner, cur), cur)
        fb = vblock(*emit(F, pc, cut, partner, cur), cur)
        return stmts, ('cond', cond, tb, fb)
    for b in list(blocks.values()):
        stmts = []
        for pc in b.pcs:
            l1, l2 = get(pc)
            last = (pc == b.pcs[-1])
            partner = pair2(l1, l2)
            if len(l1) > 1:
                if not last: raise Unsupported('internal: branching instruction %d is not at a block end' % pc)
                ss, t = emit(list(l1), pc, 0, partner, b.id)
                stmts.extend(ss); b.term = t
            else:
                lf = l1[0]; lf2 = partner[id(lf)]
                stmts.extend(stmts_for(lf, lf2, 0, len(lf['effects']), pc))
                if last: b.term = term_for(lf, lf2)
        b.stmts = stmts
        if b.term is None: b.term = ('goto', blk(b.pcs[-1] + 1))
    # renumber in program order: each real block followed by the virtual blocks it produced
    order = []; seen_b = set()
    def visit(bid):
        # depth-first: the 'then' branch of a split follows its condition directly
        if bid in seen_b: return
        seen_b.add(bid); order.append(bid)
        t = blocks[bid].term
        if t[0] == 'cond':
            for s in (t[2], t[3]):
                if s in owner: visit(s)
    for rid in sorted(k for k in blocks if k not in owner):
        visit(rid)
    for k in sorted(blocks):
        if k not in seen_b: visit(k)
    remap = {old: new for new, old in enumerate(order)}
    nb2 = {}
    for old in order:
        nbk = blocks[old]; nbk.id = remap[old]
        t = nbk.term
        if t[0] == 'goto': nbk.term = ('goto', remap[t[1]])
        elif t[0] == 'cond': nbk.term = ('cond', t[1], remap[t[2]], remap[t[3]])
        nb2[nbk.id] = nbk
    blocks = nb2
    for bk in blocks.values():
        t = bk.term
        bk.succ = [t[1]] if t[0] == 'goto' else ([t[2], t[3]] if t[0] == 'cond' else [])
        bk.pred = []
    for bk in blocks.values():
        for s in bk.succ: blocks[s].pred.append(bk.id)
    resolve_multi(blocks)
    return dict(blocks=blocks, params=params, boxed=boxed)

def fix_closure(e, cells=None, pc=0):
    if e[0] == 'closure':
        ups = []
        for u in e[3]:
            if u[0] == 'reg':
                ck = cells.key(pc, (u[1], u[2])) if cells else None
                if ck is None: raise Unsupported('captured register is not a cell')
                ups.append(('cellref', ck))
            elif u[0] == 'upcell': ups.append(('upref', u[1]))
            else: ups.append(u)
        return ('closure', e[1], e[2], ups)
    if e[0] == 'varargn': return ('vsel', e[1])
    return None

def effects_to_stmts(lf, lf2, cells, pc):
    out = []; calls = {}; ret_targets = {}
    multi_out = lf['top'] is not None
    effs = lf['effects']
    all_effs = lf.get('_all_effects', effs)
    # which call ids have their results written
    for e in all_effs:
        if e[0] == 'w' and e[3][0] == 'ret': ret_targets.setdefault(e[3][1], {})[e[3][2]] = (e[1], e[2])
    # The second symbolic run reveals fixed calls that write a second result
    # register, even when the first run sees only ret(0). Preserve that target
    # (notably the state returned by pairs/ipairs) instead of replacing it with nil.
    second_writes = {}
    if lf2 is not None:
        for e in lf2.get('_all_effects', lf2['effects']):
            if e[0] == 'w':
                second_writes[(e[1], e[2])] = e[3]
                if e[3][0] == 'ret':
                    ret_targets.setdefault(e[3][1], {})[e[3][2]] = (e[1], e[2])
    second_ret_locs = {loc for loc, value in second_writes.items() if value[0] == 'ret'}
    ret_refs = {}
    for cid, values in ret_targets.items():
        for index, (bank, register) in values.items():
            ret_refs[(cid, index)] = ('reg', bank, register)
    def fix_closure_(e):
        closure = fix_closure(e, cells, pc)
        if closure is not None: return closure
        if e[0] == 'ret': return ret_refs.get((e[1], e[2]), ('k', None))
    # multi consumer: compare call arg count between ms=1 and ms=2
    cm = {}
    for e1, e2 in zip(effs, lf2['effects']):
        if e1[0] == 'call' and len(e1[3]) != len(e2[3]): cm[e1[1]] = True
    vararg_multi = multi_out and any(e[0] == 'w' and e[3][0] == 'varargn' for e in effs)
    handled_w = set()
    for k, e in enumerate(effs):
        kind = e[0]
        if kind == 'call':
            cid = e[1]; f = walk_expr(e[2], fix_closure_); args = [walk_expr(a, fix_closure_) for a in e[3]]
            if cid in cm: args = [('multi', args[0])]
            node = ('call', f, args)
            tg = ret_targets.get(cid, {})
            if multi_out and not vararg_multi:
                first = min(tg) if tg else 0
                out.append(('asg', [('multi',) + tg.get(first, (0, 0))], node))
            elif tg:
                m = max(tg) + 1
                targets = [('reg',) + tg[i] if i in tg else ('dummy',) for i in range(m)]
                out.append(('asg', targets, node))
            else: out.append(('expr', node))
        elif kind == 'w':
            b, i, v = e[1], e[2], e[3]
            if v[0] == 'ret': continue
            if (b, i) in second_ret_locs and v == ('k', None): continue
            if vararg_multi and v[0] == 'varargn':
                if not any(o[0] == 'asg' and o[2] == ('vararg',) for o in out): out.append(('asg', [('multi', b, i)], ('vararg',)))
                continue
            v = walk_expr(v, fix_closure_)
            if v[0] == 'boxnew':
                ck = cells.create(pc, (b, i)); out.append(('asg', [('cell', ck)], walk_expr(v[1], fix_closure_))); continue
            if v == ('newtable',) and cells.create(pc, (b, i)) is not None:
                out.append(('asg', [('cell', cells.create(pc, (b, i)))], ('k', None))); continue
            if v[0] == 'reg' and cells.create(pc, (b, i)) is not None: continue
            if v == ('reg', b, i): continue
            out.append(('asg', [('reg', b, i)], v))
        elif kind == 'setindex':
            o, key, val = (walk_expr(x, fix_closure_) for x in e[1:4])
            if o[0] == 'upcell' and key == ('k', 1): out.append(('setup', o[1], val))
            elif o[0] == 'reg' and key == ('k', 1) and cells.key(pc, (o[1], o[2])) is not None:
                out.append(('asg', [('cell', cells.key(pc, (o[1], o[2])))], val))
            else: out.append(('setidx', o, key, val))
        elif kind == 'setglobal': out.append(('setg', e[1], walk_expr(e[2], fix_closure_)))
    return out

def resolve_multi(blocks):
    for b in blocks.values():
        pend = None; new = []
        def sub(e):
            if e[0] == 'multi' and len(e) == 2:
                if pend is None: raise Unsupported('multi without producer')
                expr, (pb, p0) = pend
                R1 = e[1]
                fixed = []
                if R1[0] == 'reg':
                    if R1[1] != pb and p0 != R1[2]: raise Unsupported('multi bank mismatch')
                    fixed = [('reg', R1[1], R1[2] + k) for k in range(p0 - R1[2])]
                return ('multiexp', fixed, expr)
        def expand(e):
            e = walk_expr(e, sub)
            return e
        def flatten(args):
            out = []
            for a in args:
                if a[0] == 'multiexp': out.extend(a[1]); out.append(a[2])
                else: out.append(a)
            return out
        def fin(e):
            def g(x):
                if x[0] == 'call': return ('call', x[1], flatten(x[2]))
                if x[0] == 'mcall': return ('mcall', x[1], x[2], flatten(x[3]))
            return walk_expr_post_local(e, g)
        for st in b.stmts:
            if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'multi':
                # A multi-result producer can itself consume the previous
                # producer (e.g. math.max(minimum, math.min(maximum, value))).
                # Resolve its open arguments before replacing the pending call.
                producer = fin(expand(st[2]))
                pend = (producer, (st[1][0][1], st[1][0][2])); continue
            st = map_stmt(st, lambda e: fin(expand(e)))
            new.append(st)
        t = b.term
        if t[0] == 'ret':
            items = []
            for e in t[1]:
                e = expand(e)
                if e[0] == 'multiexp': items.extend(e[1]); items.append(e[2])
                else: items.append(e)
            t = ('ret', items)
        elif t[0] == 'cond': t = ('cond', fin(expand(t[1])), t[2], t[3])
        b.stmts = new; b.term = t

def walk_expr_post_local(e, f):
    t = e[0]
    if t == 'idx': e = (t, walk_expr_post_local(e[1], f), walk_expr_post_local(e[2], f))
    elif t in ('bin', 'cmp'): e = (t, e[1], walk_expr_post_local(e[2], f), walk_expr_post_local(e[3], f))
    elif t == 'un': e = (t, e[1], walk_expr_post_local(e[2], f))
    elif t == 'len': e = (t, walk_expr_post_local(e[1], f))
    elif t == 'call': e = (t, walk_expr_post_local(e[1], f), [walk_expr_post_local(a, f) for a in e[2]])
    elif t == 'mcall': e = (t, walk_expr_post_local(e[1], f), e[2], [walk_expr_post_local(a, f) for a in e[3]])
    elif t == 'closure': e = (t, e[1], e[2], [walk_expr_post_local(a, f) for a in e[3]])
    r = f(e)
    return r if r is not None else e

def map_stmt(st, f):
    k = st[0]
    if k == 'asg': return ('asg', st[1], f(st[2]))
    if k == 'expr': return ('expr', f(st[1]))
    if k == 'setidx': return ('setidx', f(st[1]), f(st[2]), f(st[3]))
    if k == 'setup': return ('setup', st[1], f(st[2]))
    if k == 'setg': return ('setg', st[1], f(st[2]))
    return st
