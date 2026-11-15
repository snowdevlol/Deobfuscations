"""Small Lua 5.1/Luau interpreter (tree -> Python closures) with symbolic-value support."""
import math, re, sys
from luaparse import parse

class LuaError(Exception):
    def __init__(s, value=None): Exception.__init__(s, value); s.value = value
class SymbolicBranchLimit(Exception): pass
class NeedBound(Exception):
    def __init__(s, start, stop): Exception.__init__(s); s.start = start; s.stop = stop

# ------------------------------------------------------------------ symbolic values
class Sym:
    __slots__ = ('k', 'a')
    def __init__(s, k, *a): s.k = k; s.a = a
    def __repr__(s): return '%s(%s)' % (s.k, ', '.join(map(repr, s.a)))
    def _b(op):
        def f(x, y): return Sym('bin', op, x, y)
        def r(x, y): return Sym('bin', op, y, x)
        return f, r
    __add__, __radd__ = _b('+'); __sub__, __rsub__ = _b('-'); __mul__, __rmul__ = _b('*')
    __truediv__, __rtruediv__ = _b('/'); __mod__, __rmod__ = _b('%'); __floordiv__, __rfloordiv__ = _b('//')
    __pow__, __rpow__ = _b('^')
    def __neg__(s): return Sym('un', '-', s)
    def __lt__(x, y): return Sym('cmp', '<', x, y)
    def __gt__(x, y): return Sym('cmp', '>', x, y)
    def __le__(x, y): return Sym('cmp', '<=', x, y)
    def __ge__(x, y): return Sym('cmp', '>=', x, y)
    __hash__ = object.__hash__

class Decider:
    """Chooses outcomes for symbolic branch conditions; explores both via re-running.
    cpos records how many side effects had already happened when each decision was taken."""
    def __init__(s, path=()): s.path = list(path); s.pos = 0; s.conds = []; s.cpos = []
    def decide(s, sym):
        if s.pos < len(s.path): v = s.path[s.pos]
        else: v = True; s.path.append(v)
        s.pos += 1; s.conds.append((sym, v)); s.cpos.append(len(EFFECTS)); return v
DECIDER = [None]

def truthy(v):
    if v is None or v is False: return False
    if v.__class__ is Sym:
        d = DECIDER[0]
        if d is None: raise LuaError('symbolic condition outside symbolic run')
        return d.decide(v)
    return True

# ------------------------------------------------------------------ tables / functions
class LuaTable:
    __slots__ = ('arr', 'hash', 'meta', '__weakref__')
    def __init__(s): s.arr = []; s.hash = {}; s.meta = None
    def rawget(s, k):
        if k.__class__ is float and k.is_integer(): k = int(k)
        if k.__class__ is int and 0 < k <= len(s.arr): return s.arr[k-1]
        return s.hash.get(k)
    def rawset(s, k, v):
        if k.__class__ is float and k.is_integer(): k = int(k)
        if k is None: raise LuaError('table index is nil')
        if k.__class__ is int:
            n = len(s.arr)
            if 0 < k <= n:
                s.arr[k-1] = v
                if v is None and k == n:
                    s.arr.pop()
                    while s.arr and s.arr[-1] is None: s.arr.pop()
                return
            if k == n + 1:
                if v is None: s.hash.pop(k, None); return
                s.arr.append(v)
                h = s.hash
                if h:
                    h.pop(k, None); k += 1
                    while k in h: s.arr.append(h.pop(k)); k += 1
                return
        if v is None: s.hash.pop(k, None)
        else: s.hash[k] = v
    def length(s): return len(s.arr)
    def items(s):
        for i, v in enumerate(s.arr):
            if v is not None: yield i + 1, v
        for k, v in list(s.hash.items()): yield k, v

class LuaFunction:
    __slots__ = ('proto', 'parent', 'name')
    def __init__(s, proto, parent): s.proto = proto; s.parent = parent; s.name = proto.name
    def invoke(s, args):
        p = s.proto
        fr = [s.parent, None] + [None] * p.nslots
        n = p.nparams; la = len(args)
        if la >= n:
            fr[2:2+n] = args[:n]
            if p.vararg: fr[1] = args[n:]
        else:
            fr[2:2+la] = args
            if p.vararg: fr[1] = []
        r = p.body(fr)
        return r if r.__class__ is list else []

def typename(v):
    if v is None: return 'nil'
    c = v.__class__
    if c is bool: return 'boolean'
    if c is int or c is float: return 'number'
    if c is str: return 'string'
    if c is LuaTable or isinstance(v, LuaTable): return 'table'
    if c is LuaFunction or callable(v): return 'function'
    if c is Sym: return 'symbolic'
    return 'userdata'

def index(o, k):
    c = o.__class__
    if c is LuaTable:
        if k.__class__ is Sym: return Sym('index', o, k)
        v = o.rawget(k)
        if v is None and o.meta is not None:
            h = o.meta.rawget('__index')
            if h is not None:
                if h.__class__ is LuaTable: return index(h, k)
                return (call(h, [o, k]) or [None])[0]
        return v
    if c is str:
        return STRING_LIB.rawget(k)
    if c is Sym: return Sym('index', o, k)
    lg = getattr(o, 'lget', None)
    if lg is not None: return lg(k)
    raise LuaError('attempt to index a %s value' % typename(o))

def setindex(o, k, v):
    c = o.__class__
    if c is LuaTable:
        if o.meta is not None and o.rawget(k) is None:
            h = o.meta.rawget('__newindex')
            if h is not None:
                if h.__class__ is LuaTable: return setindex(h, k, v)
                call(h, [o, k, v]); return
        o.rawset(k, v); return
    ls = getattr(o, 'lset', None)
    if ls is not None: return ls(k, v)
    if c is Sym:
        EFFECTS.append(('setindex', o, k, v)); return
    raise LuaError('attempt to index a %s value' % typename(o))
EFFECTS = []

def call(f, args):
    c = f.__class__
    if c is LuaFunction: return f.invoke(args)
    if c is Sym or getattr(f, 'symcall', None):
        return SYMCALL[0](f, args)
    if callable(f):
        r = f(*args)
        return r if r.__class__ is list else ([] if r is None else list(r) if r.__class__ is tuple else [r])
    if isinstance(f, LuaTable) and f.meta is not None:
        h = f.meta.rawget('__call')
        if h is not None: return call(h, [f] + list(args))
    raise LuaError('attempt to call a %s value' % typename(f))
SYMCALL = [None]

def tostr(v):
    if v.__class__ is str: return v
    if v is None: return 'nil'
    if v is True: return 'true'
    if v is False: return 'false'
    if v.__class__ is int: return str(v)
    if v.__class__ is float:
        if v.is_integer() and abs(v) < 1e15: return str(int(v))
        if v != v: return 'nan'
        if v in (math.inf, -math.inf): return 'inf' if v > 0 else '-inf'
        return '%.14g' % v
    return '%s: 0x%08x' % (typename(v), id(v) & 0xffffffff)

def tonum(v, base=10):
    if v.__class__ in (int, float): return v
    if v.__class__ is str:
        s = v.strip()
        try:
            if base != 10: return int(s, base)
            if s[:2].lower() == '0x': return int(s, 16)
            f = float(s)
            return int(f) if f.is_integer() and abs(f) < 2**53 and 'e' not in s.lower() and '.' not in s else f
        except ValueError: return None
    return None

def lua_eq(a, b):
    if a is b: return True
    if a.__class__ is Sym or b.__class__ is Sym: return Sym('cmp', '==', a, b)
    ca, cb = a.__class__, b.__class__
    if ca is bool or cb is bool: return False
    if ca in (int, float) and cb in (int, float): return a == b
    if ca is cb and ca is str: return a == b
    return False

def arith_fix(r):
    if r.__class__ is int and (r > 9007199254740992 or r < -9007199254740992): return float(r)
    return r

# ------------------------------------------------------------------ compiler
class FuncProto:
    __slots__ = ('name', 'nparams', 'vararg', 'nslots', 'body', 'names', 'ast', 'outer', 'snap')

class FuncState:
    def __init__(s, parent):
        s.parent = parent; s.scopes = [{}]; s.nslots = 0; s.names = {}
    def declare(s, name):
        s.nslots += 1; slot = s.nslots + 1   # slots start at 2 (0=parent,1=varargs)
        s.scopes[-1][name] = slot; s.names.setdefault(name, []).append(slot); return slot
    def lookup(s, name, depth=0):
        for sc in reversed(s.scopes):
            if name in sc: return depth, sc[name]
        if s.parent is not None: return s.parent.lookup(name, depth + 1)
        return None

BRK = object(); CNT = object()

class Compiler:
    def __init__(s, G): s.G = G; s.fs = None
    def compile_chunk(s, ast, name='chunk'):
        proto = s.func(name, [], True, ast, None)
        return proto
    def func(s, name, params, va, body, parent_fs):
        fs = FuncState(parent_fs); old = s.fs; s.fs = fs
        for p in params: fs.declare(p)
        b = s.block(body, newscope=False)
        s.fs = old
        p = FuncProto(); p.name = name; p.nparams = len(params); p.vararg = va; p.nslots = fs.nslots; p.body = b; p.names = fs.names
        p.ast = (params, va, body); p.outer = parent_fs.names if parent_fs is not None else None
        p.snap = ([dict(d) for d in parent_fs.scopes], parent_fs.nslots, parent_fs.names) if parent_fs is not None and parent_fs.parent is None else None
        return p
    # ---- statements
    def block(s, stmts, newscope=True):
        fs = s.fs
        if newscope: fs.scopes.append({})
        cs = [s.stmt(x) for x in stmts]
        if newscope: fs.scopes.pop()
        cs = [c for c in cs if c is not None]
        if len(cs) == 1: return cs[0]
        cs = tuple(cs)
        def run(fr):
            for c in cs:
                r = c(fr)
                if r is not None: return r
        return run
    def setter(s, target):
        t = target[0]
        if t == 'name':
            r = s.fs.lookup(target[1])
            if r is None:
                G = s.G; n = target[1]
                def setg(fr, v): G.rawset(n, v)
                return setg
            d, slot = r
            if d == 0:
                def set0(fr, v): fr[slot] = v
                return set0
            def setd(fr, v):
                for _ in range(d): fr = fr[0]
                fr[slot] = v
            return setd
        if t == 'index':
            o = s.expr(target[1]); k = s.expr(target[2])
            def seti(fr, v): setindex(o(fr), k(fr), v)
            return seti
        raise ValueError(t)
    def stmt(s, st):
        t = st[0]
        if t == 'local':
            names, exprs = st[1], st[2]
            ev = s.exprlist(exprs) if exprs else None
            slots = [s.fs.declare(n) for n in names]
            if len(names) == 1 and len(exprs) == 1:
                e = s.expr(exprs[0]); sl = slots[0]
                def loc1(fr): fr[sl] = e(fr)
                return loc1
            if not exprs:
                def locn(fr):
                    for sl in slots: fr[sl] = None
                return locn
            n = len(slots)
            def locm(fr):
                vals = ev(fr)
                for i, sl in enumerate(slots): fr[sl] = vals[i] if i < len(vals) else None
            return locm
        if t == 'assign':
            targets, exprs = st[1], st[2]
            if len(targets) == 1 and len(exprs) == 1:
                tg = targets[0]
                if tg[0] == 'index':
                    o = s.expr(tg[1]); k = s.expr(tg[2]); e = s.expr(exprs[0])
                    def ass_i(fr):
                        ov = o(fr); kv = k(fr); setindex(ov, kv, e(fr))
                    return ass_i
                sf = s.setter(tg); e = s.expr(exprs[0])
                if tg[0] == 'function': pass
                def ass1(fr): sf(fr, e(fr))
                return ass1
            ev = s.exprlist(exprs); sfs = []
            for tg in targets:
                if tg[0] == 'index': sfs.append((s.expr(tg[1]), s.expr(tg[2])))
                else: sfs.append(s.setter(tg))
            def assn(fr):
                pre = []
                for x in sfs:
                    pre.append((x[0](fr), x[1](fr)) if x.__class__ is tuple else None)
                vals = ev(fr)
                for i, x in enumerate(sfs):
                    v = vals[i] if i < len(vals) else None
                    if x.__class__ is tuple: setindex(pre[i][0], pre[i][1], v)
                    else: x(fr, v)
            return assn
        if t == 'compoundassign':
            target, op, rhs_expr = st[1], st[2], st[3]
            rhs = s.expr(rhs_expr)
            if target[0] == 'name':
                read = s.expr(target); write = s.setter(target)
                def compound_name(fr):
                    old = read(fr)
                    right = rhs(fr)
                    write(fr, _binary_value(op, old, right))
                return compound_name
            if target[0] == 'index':
                obj = s.expr(target[1]); key = s.expr(target[2])
                def compound_index(fr):
                    table = obj(fr)
                    index_key = key(fr)
                    old = index(table, index_key)
                    right = rhs(fr)
                    setindex(table, index_key, _binary_value(op, old, right))
                return compound_index
            raise LuaError('invalid compound-assignment target')
        if t == 'callstmt':
            e = s.multiexpr(st[1])
            def cs(fr): e(fr)
            return cs
        if t == 'return':
            exprs = st[1]
            if not exprs: return lambda fr: []
            ev = s.exprlist(exprs)
            return lambda fr: ev(fr)
        if t == 'if':
            clauses = [(s.expr(c), s.block(b)) for c, b in st[1]]
            els = s.block(st[2]) if st[2] is not None else None
            if len(clauses) == 1:
                c0, b0 = clauses[0]
                if els is None:
                    def if1(fr):
                        v = c0(fr)
                        if v is not None and v is not False and (v.__class__ is not Sym or truthy(v)): return b0(fr)
                    return if1
                def if2(fr):
                    v = c0(fr)
                    if v is not None and v is not False and (v.__class__ is not Sym or truthy(v)): return b0(fr)
                    return els(fr)
                return if2
            def ifn(fr):
                for c, b in clauses:
                    if truthy(c(fr)): return b(fr)
                if els is not None: return els(fr)
            return ifn
        if t == 'while':
            c = s.expr(st[1]); b = s.block(st[2])
            def wh(fr):
                n = 0
                while truthy(c(fr)):
                    r = b(fr)
                    if r is not None:
                        if r is BRK: break
                        if r is CNT: continue
                        return r
                    n += 1
                    if n > 200000000: raise LuaError('loop limit')
            return wh
        if t == 'repeat':
            s.fs.scopes.append({})
            cs = [s.stmt(x) for x in st[1]]; cs = tuple(c for c in cs if c is not None)
            c = s.expr(st[2]); s.fs.scopes.pop()
            def rp(fr):
                while True:
                    brk = False; cont = False
                    for x in cs:
                        r = x(fr)
                        if r is not None:
                            if r is BRK: brk = True; break
                            if r is CNT: cont = True; break
                            return r
                    if brk: break
                    if truthy(c(fr)): break
            return rp
        if t == 'do': return s.block(st[1])
        if t == 'fornum':
            a = s.expr(st[2]); b = s.expr(st[3]); c = s.expr(st[4]) if st[4] else None
            s.fs.scopes.append({}); sl = s.fs.declare(st[1]); body = s.block(st[5]); s.fs.scopes.pop()
            def fn(fr):
                start = a(fr); stop = b(fr); step = c(fr) if c else 1
                if stop.__class__ is Sym and start.__class__ is not Sym: raise NeedBound(start, stop)
                if start.__class__ is Sym or stop.__class__ is Sym or step.__class__ is Sym:
                    raise LuaError('symbolic for-loop bound')
                i = start
                if step > 0:
                    while i <= stop:
                        fr[sl] = i; r = body(fr)
                        if r is not None:
                            if r is BRK: break
                            if r is not CNT: return r
                        i += step
                else:
                    while i >= stop:
                        fr[sl] = i; r = body(fr)
                        if r is not None:
                            if r is BRK: break
                            if r is not CNT: return r
                        i += step
            return fn
        if t == 'forin':
            ev = s.exprlist(st[2]); s.fs.scopes.append({}); sls = [s.fs.declare(n) for n in st[1]]; body = s.block(st[3]); s.fs.scopes.pop()
            def fi(fr):
                vals = ev(fr); f = vals[0] if vals else None; st_ = vals[1] if len(vals) > 1 else None; ctl = vals[2] if len(vals) > 2 else None
                while True:
                    rs = call(f, [st_, ctl])
                    if not rs or rs[0] is None: break
                    ctl = rs[0]
                    for i, sl in enumerate(sls): fr[sl] = rs[i] if i < len(rs) else None
                    r = body(fr)
                    if r is not None:
                        if r is BRK: break
                        if r is not CNT: return r
            return fi
        if t == 'break': return lambda fr: BRK
        if t == 'continue': return lambda fr: CNT
        if t == 'localfunc':
            sl = s.fs.declare(st[1]); f = s.expr(st[2], name=st[1])
            def lf(fr): fr[sl] = f(fr)
            return lf
        raise ValueError('stmt ' + t)
    # ---- expressions
    def exprlist(s, exprs):
        if not exprs: return lambda fr: []
        n = len(exprs); last = exprs[-1]
        if last[0] in ('call', 'mcall', 'vararg'):
            heads = [s.expr(e) for e in exprs[:-1]]; tail = s.multiexpr(last)
            def evl(fr):
                r = [h(fr) for h in heads]; r.extend(tail(fr)); return r
            return evl
        es = [s.expr(e) for e in exprs]
        if n == 1:
            e0 = es[0]; return lambda fr: [e0(fr)]
        return lambda fr: [e(fr) for e in es]
    def multiexpr(s, e):
        t = e[0]
        if t == 'vararg': return lambda fr: list(fr[1])
        if t == 'call':
            f = s.expr(e[1]); args = s.exprlist(e[2])
            desc = describe(e[1])
            def cl(fr):
                fv = f(fr); a = args(fr)
                if fv is None: raise LuaError('attempt to call a nil value (%s)' % desc)
                return call(fv, a)
            return cl
        if t == 'mcall':
            o = s.expr(e[1]); name = e[2]; args = s.exprlist(e[3])
            def mc(fr):
                ov = o(fr); fv = index(ov, name); a = args(fr); a.insert(0, ov)
                if fv is None: raise LuaError('attempt to call nil method %s' % name)
                return call(fv, a)
            return mc
        ev = s.expr(e); return lambda fr: [ev(fr)]
    def expr(s, e, name=None):
        t = e[0]
        if t == 'num' or t == 'str':
            v = e[1]; return lambda fr: v
        if t == 'nil': return lambda fr: None
        if t == 'true': return lambda fr: True
        if t == 'false': return lambda fr: False
        if t == 'vararg': return lambda fr: (fr[1][0] if fr[1] else None)
        if t == 'paren': return s.expr(e[1])
        if t == 'name':
            r = s.fs.lookup(e[1])
            if r is None:
                G = s.G; n = e[1]
                return lambda fr: G.hash.get(n)
            d, slot = r
            if d == 0: return lambda fr: fr[slot]
            if d == 1: return lambda fr: fr[0][slot]
            if d == 2: return lambda fr: fr[0][0][slot]
            def gd(fr):
                for _ in range(d): fr = fr[0]
                return fr[slot]
            return gd
        if t == 'index':
            o = s.expr(e[1]); k = s.expr(e[2])
            if e[2][0] == 'str' or e[2][0] == 'num':
                kc = e[2][1]
                def idc(fr):
                    ov = o(fr)
                    if ov.__class__ is LuaTable and ov.meta is None: return ov.rawget(kc)
                    return index(ov, kc)
                return idc
            def idx(fr):
                ov = o(fr); kv = k(fr)
                if ov.__class__ is LuaTable and ov.meta is None and kv.__class__ is not Sym: return ov.rawget(kv)
                return index(ov, kv)
            return idx
        if t == 'call' or t == 'mcall':
            m = s.multiexpr(e)
            def c1(fr):
                r = m(fr); return r[0] if r else None
            return c1
        if t == 'function':
            proto = s.func(name or 'anon', e[1], e[2], e[3], s.fs)
            return lambda fr: LuaFunction(proto, fr)
        if t == 'table':
            items = e[1]; comp = []
            for i, it in enumerate(items):
                if it[0] == 'pos':
                    last = (i == len(items) - 1) and it[1][0] in ('call', 'mcall', 'vararg')
                    comp.append(('pos', s.multiexpr(it[1]) if last else s.expr(it[1]), last))
                else: comp.append(('kv', s.expr(it[1]), s.expr(it[2]), False))
            def tc(fr):
                t = LuaTable(); n = 0
                for it in comp:
                    if it[0] == 'pos':
                        if it[2]:
                            for v in it[1](fr): n += 1; t.rawset(n, v)
                        else: n += 1; t.rawset(n, it[1](fr))
                    else:
                        k = it[1](fr); v = it[2](fr)
                        if k is not None: t.rawset(k, v)
                return t
            return tc
        if t == 'unop':
            o = s.expr(e[2]); op = e[1]
            if op == '-':
                def neg(fr):
                    v = o(fr)
                    return -v if v.__class__ is not str else -tonum(v)
                return neg
            if op == 'not':
                def nt(fr):
                    v = o(fr)
                    if v.__class__ is Sym: return Sym('un', 'not', v)
                    return v is None or v is False
                return nt
            def ln(fr):
                v = o(fr)
                if v.__class__ is str: return len(v)
                if v.__class__ is Sym: return Sym('len', v)
                if isinstance(v, LuaTable): return v.length()
                raise LuaError('attempt to get length of a %s value' % typename(v))
            return ln
        if t == 'binop':
            op = e[1]; a = s.expr(e[2]); b = s.expr(e[3])
            if op == 'and':
                def and_(fr):
                    x = a(fr)
                    return b(fr) if truthy(x) else x
                return and_
            if op == 'or':
                def or_(fr):
                    x = a(fr)
                    return x if truthy(x) else b(fr)
                return or_
            if op in ('+', '-', '*', '/', '%', '//', '^', '..'):
                return lambda fr: _binary_value(op, a(fr), b(fr))
            if op == '==': return lambda fr: lua_eq(a(fr), b(fr))
            if op == '~=':
                def ne(fr):
                    r = lua_eq(a(fr), b(fr))
                    return Sym('cmp', '~=', *r.a[1:]) if r.__class__ is Sym else (not r)
                return ne
            if op in ('<', '>', '<=', '>='):
                dsc = describe(e[2]) + ' ' + op + ' ' + describe(e[3])
                def cmp(fr):
                    x = a(fr); y = b(fr)
                    try:
                        if op == '<': return x < y
                        if op == '>': return x > y
                        if op == '<=': return x <= y
                        return x >= y
                    except TypeError:
                        raise LuaError('attempt to compare %s with %s (%s)' % (typename(x), typename(y), dsc))
                return cmp
        raise ValueError('expr ' + t)

def describe(e):
    t = e[0]
    if t == 'name': return e[1]
    if t == 'index': return describe(e[1]) + '.' + (str(e[2][1]) if e[2][0] in ('str', 'num') else '?')
    if t == 'num': return str(e[1])
    if t == 'paren': return '(' + describe(e[1]) + ')'
    if t == 'call': return describe(e[1]) + '(...)'
    if t == 'index': return describe(e[1]) + '[' + describe(e[2]) + ']'
    if t == 'str': return repr(e[1])[:30]
    if t == 'binop': return '(%s %s %s)' % (describe(e[2]), e[1], describe(e[3]))
    return t

def arith_slow(op, x, y):
    if x.__class__ is Sym or y.__class__ is Sym: return Sym('bin', op, x, y)
    if x.__class__ is str: x = tonum(x)
    if y.__class__ is str: y = tonum(y)
    if x.__class__ is bool or y.__class__ is bool or x is None or y is None:
        raise LuaError('attempt to perform arithmetic on a %s value' % typename(x if (x is None or x.__class__ is bool) else y))
    if not isinstance(x, (int, float)) or not isinstance(y, (int, float)):
        if hasattr(x, '__' + {'+': 'add', '-': 'sub', '*': 'mul', '/': 'truediv'}.get(op, 'x') + '__'):
            return {'+': x.__add__, '-': x.__sub__, '*': x.__mul__, '/': x.__truediv__}[op](y)
        raise LuaError('arithmetic on %s' % typename(x))
    if op == '+': return arith_fix(x + y)
    if op == '-': return arith_fix(x - y)
    if op == '*': return arith_fix(x * y)
    if op == '/':
        try: return x / y
        except ZeroDivisionError: return math.nan if x == 0 else math.copysign(math.inf, x)
    if op == '%':
        # Lua 5.1 semantics: a - floor(a/b)*b, evaluated in doubles
        try:
            fx = float(x); fy = float(y)
            return fx - math.floor(fx / fy) * fy
        except ZeroDivisionError: return math.nan
        except OverflowError: return math.nan
    if op == '//':
        try: return x // y
        except ZeroDivisionError: return math.nan if x == 0 else math.copysign(math.inf, x)
    if op == '^':
        try: return arith_fix(x ** y) if not isinstance(x ** y, complex) else math.nan
        except (OverflowError, ZeroDivisionError): return math.inf
    raise LuaError('bad op')


def _binary_value(op, x, y):
    """Apply the same arithmetic rules to ordinary and compound expressions."""
    if op in ('+', '-', '*'):
        try:
            if op == '+': value = x + y
            elif op == '-': value = x - y
            else: value = x * y
        except TypeError:
            return arith_slow(op, x, y)
        if value.__class__ is int and (value > 9007199254740992 or value < -9007199254740992):
            return float(value)
        return value
    if op in ('/', '%', '//', '^'):
        return arith_slow(op, x, y)
    if op == '..':
        if x.__class__ is Sym or y.__class__ is Sym:
            return Sym('bin', '..', x, y)
        return tostr(x) + tostr(y)
    raise LuaError('bad op')

# ------------------------------------------------------------------ standard library
def L(**kw):
    t = LuaTable()
    for k, v in kw.items(): t.rawset(k, v)
    return t
def mk(d):
    t = LuaTable()
    for k, v in d.items(): t.rawset(k, v)
    return t

M32 = 0xffffffff
def _u(x):
    if x.__class__ is Sym: raise LuaError('symbolic bit32')
    return int(x) & M32
def _bxor(*a):
    r = 0
    for x in a: r ^= _u(x)
    return [r]
def _band(*a):
    r = M32
    for x in a: r &= _u(x)
    return [r]
def _bor(*a):
    r = 0
    for x in a: r |= _u(x)
    return [r]
def _lshift(x, n):
    n = int(n)
    if n < 0: return _rshift(x, -n)
    return [(_u(x) << n) & M32 if n < 32 else 0]
def _rshift(x, n):
    n = int(n)
    if n < 0: return _lshift(x, -n)
    return [_u(x) >> n if n < 32 else 0]
def _lrot(x, n):
    n = int(n) % 32; x = _u(x); return [((x << n) | (x >> (32 - n))) & M32]
def _rrot(x, n): return _lrot(x, -int(n))
def _arsh(x, n):
    x = _u(x); n = int(n)
    if x & 0x80000000: x -= 1 << 32
    return [(x >> n) & M32]
BIT32 = mk({'bxor': _bxor, 'band': _band, 'bor': _bor, 'bnot': lambda x: [(~_u(x)) & M32], 'lshift': _lshift, 'rshift': _rshift,
            'lrotate': _lrot, 'rrotate': _rrot, 'arshift': _arsh,
            'extract': lambda n, f, w=1: [(_u(n) >> int(f)) & ((1 << int(w)) - 1)]})

def _s_byte(s, i=1, j=None):
    if s.__class__ is not str: s = tostr(s)
    n = len(s); i = int(i); j = i if j is None else int(j)
    if i < 0: i = n + i + 1
    if j < 0: j = n + j + 1
    if i < 1: i = 1
    if j > n: j = n
    return [ord(c) for c in s[i-1:j]]
def _s_char(*a): return [''.join(chr(int(x) & 255) for x in a)]
def _s_sub(s, i=1, j=-1):
    s = tostr(s); n = len(s); i = int(i); j = int(j)
    if i < 0: i = max(n + i + 1, 1)
    elif i == 0: i = 1
    if j < 0: j = n + j + 1
    elif j > n: j = n
    return [s[i-1:j] if i <= j else '']
def lua_pat_to_re(p):
    out = []; i = 0; n = len(p)
    cls = {'a': 'A-Za-z', 'd': '0-9', 'l': 'a-z', 's': r'\s', 'u': 'A-Z', 'w': 'A-Za-z0-9', 'x': '0-9A-Fa-f', 'p': r'!-/:-@\[-`{-~', 'c': r'\x00-\x1f'}
    while i < n:
        c = p[i]
        if c == '%':
            i += 1; d = p[i]
            if d.lower() in cls:
                body = cls[d.lower()]
                out.append(('[^%s]' if d.isupper() else '[%s]') % body)
            else: out.append(re.escape(d))
        elif c == '[':
            j = i + 1; buf = '['
            if j < n and p[j] == '^': buf += '^'; j += 1
            while j < n and (p[j] != ']' or j == i + 1):
                if p[j] == '%':
                    j += 1; d = p[j]
                    buf += cls.get(d.lower(), re.escape(d)) if d.lower() in cls else re.escape(d)
                else: buf += p[j] if p[j] not in '\\' else '\\\\'
                j += 1
            out.append(buf + ']'); i = j
        elif c == '-': out.append('*?')
        elif c in '.^$*+?()': out.append(c)
        else: out.append(re.escape(c))
        i += 1
    return ''.join(out)
def _s_gsub(s, pat, repl, maxn=None):
    s = tostr(s); rx = re.compile(lua_pat_to_re(tostr(pat)), re.S); cnt = [0]
    def rep(m):
        cnt[0] += 1
        if repl.__class__ is str:
            return re.sub(r'%(\d)', lambda mm: (m.group(int(mm.group(1))) if int(mm.group(1)) else m.group(0)) if True else '', repl.replace('%%', '\0')).replace('\0', '%')
        if isinstance(repl, LuaTable):
            v = repl.rawget(m.group(1) if m.groups() else m.group(0)); return tostr(v) if v not in (None, False) else m.group(0)
        r = call(repl, list(m.groups()) or [m.group(0)])
        return tostr(r[0]) if r and r[0] not in (None, False) else m.group(0)
    res = rx.sub(rep, s, count=0 if maxn is None else int(maxn))
    return [res, cnt[0]]
def _s_format(fmt, *args):
    out = []; i = 0; ai = 0
    for m in re.finditer(r'%([-+ #0]*\d*(?:\.\d+)?)([diouxXeEfgGcsq%])|[^%]+', fmt):
        if m.group(2) is None: out.append(m.group(0)); continue
        f, c = m.group(1), m.group(2)
        if c == '%': out.append('%'); continue
        a = args[ai] if ai < len(args) else None; ai += 1
        if c in 'di': out.append(('%' + f + 'd') % int(a))
        elif c in 'xXou': out.append(('%' + f + c) % int(a))
        elif c in 'eEfgG': out.append(('%' + f + c) % float(a))
        elif c == 'c': out.append(chr(int(a)))
        elif c == 'q': out.append('"' + tostr(a).replace('\\', '\\\\').replace('"', '\\"') + '"')
        else: out.append(('%' + f + 's') % tostr(a))
    return [''.join(out)]
def _s_find(s, pat, init=1, plain=False):
    s = tostr(s); init = int(init)
    if init < 0: init = max(len(s) + init + 1, 1)
    if plain or not re.search(r'[%\[\]().*+\-?^$]', pat):
        i = s.find(pat, init - 1); return [i + 1, i + len(pat)] if i >= 0 else [None]
    m = re.compile(lua_pat_to_re(pat), re.S).search(s, init - 1)
    if not m: return [None]
    return [m.start() + 1, m.end()] + list(m.groups())
def _s_match(s, pat, init=1):
    m = re.compile(lua_pat_to_re(pat), re.S).search(tostr(s), int(init) - 1)
    if not m: return [None]
    return list(m.groups()) or [m.group(0)]
STRING_LIB = mk({'byte': _s_byte, 'char': _s_char, 'sub': _s_sub, 'gsub': _s_gsub, 'format': _s_format, 'find': _s_find, 'match': _s_match,
                 'lower': lambda s: [tostr(s).lower()], 'upper': lambda s: [tostr(s).upper()], 'len': lambda s: [len(tostr(s))],
                 'rep': lambda s, n, sep='': [tostr(sep).join([tostr(s)] * max(int(n), 0))], 'reverse': lambda s: [tostr(s)[::-1]]})

def _unpack(t, i=1, j=None):
    if not isinstance(t, LuaTable):
        raise LuaError("bad argument #1 to 'unpack' (table expected, got %s)" % typename(t))
    if j is None: j = t.length()
    i = int(i); j = int(j)
    if j - i >= 8000000: raise LuaError('too many results to unpack')
    return [t.rawget(k) for k in range(i, j + 1)]
def _concat(t, sep='', i=1, j=None):
    if j is None: j = t.length()
    return [tostr(sep).join(tostr(t.rawget(k)) for k in range(int(i), int(j) + 1))]
def _tinsert(t, a, b=None):
    if b is None and not (a is None): t.rawset(t.length() + 1, a); return []
    pos = int(a); n = t.length()
    for k in range(n, pos - 1, -1): t.rawset(k + 1, t.rawget(k))
    t.rawset(pos, b); return []
def _tremove(t, pos=None):
    n = t.length()
    if pos is None: pos = n
    v = t.rawget(pos)
    for k in range(int(pos), n): t.rawset(k, t.rawget(k + 1))
    if n: t.rawset(n, None)
    return [v]
def _tpack(*a):
    t = LuaTable()
    for i, v in enumerate(a): t.rawset(i + 1, v)
    t.rawset('n', len(a)); return [t]
def _tcreate(n, v=None):
    t = LuaTable()
    if v is not None:
        for i in range(int(n)): t.rawset(i + 1, v)
    return [t]
def _tsort(t, cmp=None):
    import functools
    vals = [t.rawget(i) for i in range(1, t.length() + 1)]
    if cmp is None: vals.sort()
    else: vals.sort(key=functools.cmp_to_key(lambda a, b: -1 if truthy(call(cmp, [a, b])[0]) else (1 if truthy(call(cmp, [b, a])[0]) else 0)))
    for i, v in enumerate(vals): t.rawset(i + 1, v)
    return []
TABLE_LIB = mk({'unpack': _unpack, 'concat': _concat, 'insert': _tinsert, 'remove': _tremove, 'pack': _tpack, 'create': _tcreate, 'sort': _tsort})

def _math_stub(name, fn, symbolic=False):
    """Keep calls symbolic when an argument is a VM register, rather than
    letting Python comparisons in min/max choose an arbitrary register value."""
    def invoke(*args):
        if symbolic or any(arg.__class__ is Sym for arg in args):
            return [Sym('call', 'math.' + name, *args)]
        return [fn(*args)]
    return invoke

MATH_LIB = mk({'floor': _math_stub('floor', math.floor), 'ceil': _math_stub('ceil', math.ceil),
               'abs': _math_stub('abs', abs), 'sqrt': _math_stub('sqrt', math.sqrt),
               'min': _math_stub('min', lambda *a: min(a)), 'max': _math_stub('max', lambda *a: max(a)),
               'huge': math.inf, 'pi': math.pi, 'sin': _math_stub('sin', math.sin), 'cos': _math_stub('cos', math.cos),
               'pow': _math_stub('pow', lambda x, y: x ** y),
               'log': _math_stub('log', lambda x, b=None: math.log(x) if b is None else math.log(x, b)),
               'fmod': _math_stub('fmod', math.fmod),
               'random': _math_stub('random', lambda *a: 0.5, symbolic=True), 'randomseed': lambda *a: [],
               'tan': _math_stub('tan', math.tan), 'atan': _math_stub('atan', math.atan),
               'atan2': _math_stub('atan2', math.atan2), 'exp': _math_stub('exp', math.exp),
               'round': _math_stub('round', lambda x: math.floor(x + 0.5)),
               'sign': _math_stub('sign', lambda x: (x > 0) - (x < 0)),
               'clamp': _math_stub('clamp', lambda x, a, b: min(max(x, a), b)),
               'noise': _math_stub('noise', lambda *a: 0.0, symbolic=True),
               'rad': _math_stub('rad', math.radians), 'deg': _math_stub('deg', math.degrees)})

def _select(n, *a):
    if n == '#': return [len(a)]
    n = int(n)
    if n < 0: n = len(a) + n + 1
    return list(a[n-1:])
def _pcall(f, *a):
    try: return [True] + call(f, list(a))
    except LuaError as e: return [False, e.value]
    except (RecursionError, ZeroDivisionError, TypeError, ValueError, IndexError, AttributeError, KeyError) as e: return [False, str(e)]
def _error(v=None, lvl=None): raise LuaError(v)
def _tonumber(v, base=10): return [tonum(v, int(base))]
def _next(t, k=None):
    items = list(t.items())
    if k is None: return list(items[0]) if items else [None]
    for i, (kk, vv) in enumerate(items):
        if kk == k: return list(items[i + 1]) if i + 1 < len(items) else [None]
    return [None]
def _pairs(t):
    if t.meta is not None and t.meta.rawget('__pairs') is not None: return call(t.meta.rawget('__pairs'), [t])[:3]
    it = iter(list(t.items()))
    def nx(_s=None, _c=None):
        try: k, v = next(it); return [k, v]
        except StopIteration: return [None]
    return [nx, t, None]
def _ipairs(t):
    def nx(_s, i):
        i = int(i) + 1; v = index(t, i)
        return [i, v] if v is not None else [None]
    return [nx, t, 0]
def _setmeta(t, m): t.meta = m; return [t]
def _type(v): return [typename(v)] if v.__class__ is not Sym else ['symbolic']
def _assert(v=None, msg='assertion failed!', *r):
    if not truthy(v): raise LuaError(msg)
    return [v, msg] + list(r)

class Interp:
    def __init__(s):
        s.G = G = LuaTable()
        s.setup()
    def setup(s):
        G = s.G
        for k, v in {'select': _select, 'pcall': _pcall, 'error': _error, 'tonumber': _tonumber, 'tostring': lambda v=None: [tostr(v)], 'type': _type, 'typeof': _type,
                     'pairs': _pairs, 'ipairs': _ipairs, 'next': _next, 'unpack': _unpack, 'setmetatable': _setmeta, 'assert': _assert,
                     'getmetatable': lambda t: [t.meta if isinstance(t, LuaTable) else None], 'rawget': lambda t, k: [t.rawget(k)],
                     'rawset': lambda t, k, v: [t.rawset(k, v) or t], 'rawequal': lambda a, b: [a is b or (a == b and a.__class__ is b.__class__)],
                     'rawlen': lambda t: [t.length()], 'getfenv': lambda *a: [G], 'setfenv': lambda *a: [], 'print': lambda *a: [], 'warn': lambda *a: [],
                     'string': STRING_LIB, 'table': TABLE_LIB, 'math': MATH_LIB, 'bit32': BIT32, '_G': G, '_VERSION': 'Luau',
                     'tick': lambda: [0], 'time': lambda: [0], 'os': mk({'time': lambda *a: [0], 'clock': lambda: [0.0], 'date': lambda *a: ['']}),
                     'xpcall': lambda f, h, *a: (lambda r: r)(_pcall(f, *a))}.items():
            G.rawset(k, v)
    def run_top(s, src, patch=None, name='chunk'):
        ast = parse(src)
        if patch: ast = patch(ast)
        comp = Compiler(s.G); proto = comp.compile_chunk(ast, name)
        fr = [None, []] + [None] * proto.nslots
        proto.body(fr)
        s.top_proto = proto; s.top_frame = fr
        return fr, proto
    def run(s, src, name='chunk'):
        ast = parse(src)
        comp = Compiler(s.G); proto = comp.compile_chunk(ast, name)
        fn = LuaFunction(proto, None)
        s.last_proto = proto
        return fn
