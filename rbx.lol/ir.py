"""Convert symbolic instruction semantics into a register-transfer IR and CFG."""
from luai import Sym, LuaTable, LuaFunction
from vmsem import closure_info

# ---- expression nodes are tuples:
# ('k', value) ('reg', bank, idx) ('cellreg', bank, idx) ('g', name) ('idx', obj, key) ('bin', op, a, b) ('un', op, a)
# ('cmp', op, a, b) ('len', a) ('call', f, args, multi_tail) ('sel', callnode, i) ('vararg',) ('varargn', i)
# ('closure', gi, variant, [upexpr...]) ('newtable',) ('up', n) ('multi',)

class Unsupported(Exception): pass

def conv(x, ctx):
    if x.__class__ is Sym:
        k, a = x.k, x.a
        if k == 'reg': return ('reg', a[0], a[1])
        if k == 'global': return ('g', a[0])
        if k == 'index':
            o, key = conv(a[0], ctx), conv(a[1], ctx)
            if o[0] == 'upcell' and key == ('k', 1): return ('up', int(o[1]))
            if o[0] == 'reg' and key == ('k', 1):
                ck = ctx['cells'].key(ctx['pc'], (o[1], o[2]))
                if ck is not None: return ('cellreg', ck)
            return ('idx', o, key)
        if k == 'bin':
            if a[0] == '..': return ('bin', '..', conv(a[1], ctx), conv(a[2], ctx))
            return ('bin', a[0], conv(a[1], ctx), conv(a[2], ctx))
        if k == 'un': return ('un', a[0], conv(a[1], ctx))
        if k == 'cmp': return ('cmp', a[0], conv(a[1], ctx), conv(a[2], ctx))
        if k == 'len': return ('len', conv(a[0], ctx))
        if k == 'upcell': return ('upcell', int(a[0]))
        if k == 'vararg': return ('varargn', a[0])
        if k == 'ret': return ('ret', a[0], a[1])
        if k == 'arg': return ('param', a[0])
        if k == 'call':
            parts = str(a[0]).split('.')
            fn = ('g', parts[0])
            for part in parts[1:]: fn = ('idx', fn, ('k', part))
            return ('call', fn, [conv(arg, ctx) for arg in a[1:]])
        raise Unsupported('sym %s' % k)
    if x.__class__ is float and x.is_integer(): x = int(x)   # Lua doubles -> integral values used as indices
    if x is None or x.__class__ in (bool, int, float, str): return ('k', x)
    if x.__class__ is LuaFunction:
        cpi, c, ups = closure_info(x)
        if cpi is None or c is None: return ('unres_closure',)
        return ('closure', int(cpi), int(c), [conv(u, ctx) for u in ups])
    if isinstance(x, LuaTable):
        items = [conv(v, ctx) for _, v in x.items()]
        if not items: return ('newtable',)
        if len(items) == 1: return ('boxnew', items[0])
        return ('tablelit', items)
    raise Unsupported('value %r' % (x,))

def sig(leaves, ctx):
    out = []
    for lf in leaves:
        effs = []
        for e in lf['effects']:
            if e[0] == 'w': effs.append(('w', e[1], e[2], conv(e[3], ctx)))
            elif e[0] == 'call': effs.append(('call', e[1], conv(e[2], ctx), [conv(a, ctx) for a in e[3]]))
            elif e[0] == 'setindex': effs.append(('setindex', conv(e[1], ctx), conv(e[2], ctx), conv(e[3], ctx)))
            elif e[0] == 'setglobal': effs.append(('setglobal', e[1], conv(e[2], ctx)))
            else: raise Unsupported(e[0])
        rv = None
        if lf['rv'] is not None: rv = [conv(v, ctx) for _, v in lf['rv'].items()]
        out.append(dict(effects=effs, conds=[(conv(c, ctx), v) for c, v in lf['conds']], exit=lf['exit'], pc=lf['pc'], rv=rv, top=lf['top'], cpos=lf.get('cpos')))
    return out

class CellInfo:
    """Flow analysis finding registers that hold captured-variable cells (boxed locals)."""
    def __init__(self, sem):
        self.sem = sem; self.IN = {0: {}}; self.cells = set(); self.p = {}
        self._flow(); self._mark()
    def find(self, x):
        self.p.setdefault(x, x)
        while self.p[x] != x: self.p[x] = self.p[self.p[x]]; x = self.p[x]
        return x
    def _trans(self, state, lf, pc):
        state = dict(state)
        for e in lf['effects']:
            if e[0] != 'w': continue
            dst = (e[1], e[2]); v = e[3]
            if isinstance(v, LuaTable): state[dst] = frozenset([('site', pc, dst[0], dst[1])])
            elif v.__class__ is Sym and v.k == 'reg':
                st = state.get((v.a[0], v.a[1]))
                if st: state[dst] = st
                else: state.pop(dst, None)
            else: state.pop(dst, None)
        return state
    def _flow(self):
        sem = self.sem; work = [0]; n = len(sem)
        while work:
            pc = work.pop()
            if pc >= n or sem[pc] is None: continue
            for lf in sem[pc]:
                if lf['exit'] == 'ret': continue
                out = self._trans(self.IN[pc], lf, pc); t = lf['pc']
                if t >= n: continue
                if t not in self.IN: self.IN[t] = out; work.append(t); continue
                cur = self.IN[t]; new = dict(cur); ch = False
                for r, s in out.items():
                    m = new.get(r, frozenset()) | s
                    if m != new.get(r): new[r] = m; ch = True
                if ch: self.IN[t] = new; work.append(t)
    def _mark(self):
        for pc, leaves in enumerate(self.sem):
            if not leaves or pc not in self.IN: continue
            st = self.IN[pc]
            for lf in leaves:
                for e in lf['effects']:
                    if e[0] == 'w' and isinstance(e[3], LuaTable) and len([1 for _ in e[3].items()]) == 1:
                        self.cells.add(('site', pc, e[1], e[2]))
                    if e[0] == 'w' and e[3].__class__ is LuaFunction:
                        for u in closure_info(e[3])[2]:
                            if u.__class__ is Sym and u.k == 'reg':
                                ss = st.get((u.a[0], u.a[1]), ())
                                for s in ss: self.cells.add(s)
                                self._union(ss)
        # sites connected through copies share identity: union sets seen together
        for pc, st in self.IN.items():
            for r, ss in st.items():
                if any(s in self.cells for s in ss): self._union(ss)
    def _union(self, ss):
        ss = list(ss)
        for s in ss[1:]: self.p[self.find(s)] = self.find(ss[0])
    def key(self, pc, reg):
        ss = self.IN.get(pc, {}).get(reg)
        if not ss: return None
        if all(s in self.cells for s in ss): return self.find(next(iter(sorted(ss))))
        return None
    def create(self, pc, reg):
        site = ('site', pc, reg[0], reg[1])
        return self.find(site) if site in self.cells else None
