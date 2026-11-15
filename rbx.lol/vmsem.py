"""Symbolic extraction of per-instruction semantics from an rbx.lol VM."""
import sys
from luai import *
import stubs

def _looks_like_rbx_packed_bytecode(src):
    """Recognise the RBXE container + RBXO prototype-loader family.

    This is a format hint only; decoding it requires a backend beyond the
    variant-table VM format supported by this decompiler.
    """
    return ('RBXE\\001' in src and 'u16() ~= 2' in src
            and '~= 82 or' in src and '~= 66 or' in src
            and '~= 88 or' in src and '~= 79 then' in src
            and 'return { S = S, fo = fo' in src)

# ------------------------------------------------------------- symbolic containers
class SymBank:
    def __init__(s, bank): s.bank = bank; s.wr = {}
    def lget(s, k):
        if k.__class__ is float and k.is_integer(): k = int(k)
        if k in s.wr: return s.wr[k]
        return Sym('reg', s.bank, k)
    def lset(s, k, v):
        if k.__class__ is float and k.is_integer(): k = int(k)
        s.wr[k] = v; EFFECTS.append(('w', s.bank, k, v))
class SymLazy:
    def __init__(s, kind): s.kind = kind
    def lget(s, k): return Sym(s.kind, k)
    def lset(s, k, v): EFFECTS.append(('set' + s.kind, k, v))

CALLID = [0]; MS = [1]

def eval_sym(x, top):
    if x.__class__ is not Sym: return x
    if x.k == 'top': return top
    if x.k == 'bin':
        a = eval_sym(x.a[1], top); b = eval_sym(x.a[2], top); op = x.a[0]
        return {'+': lambda: a + b, '-': lambda: a - b, '*': lambda: a * b}[op]()
    raise ValueError('cannot evaluate %r' % x)
def sym_call(f, args):
    CALLID[0] += 1; cid = CALLID[0]
    EFFECTS.append(('call', cid, f, list(args)))
    return [Sym('ret', cid, i) for i in range(MS[0])]
SYMCALL[0] = sym_call

def patch_final_return(ast):
    """Replace  return f(..., ...)  (a call that forwards the varargs: this starts the protected
    program) by a bare return, anywhere in the chunk, so only the VM setup is executed."""
    def is_entry(st):
        return st[0] == 'return' and len(st[1]) == 1 and st[1][0][0] == 'call' \
            and st[1][0][2] and st[1][0][2][-1] == ('vararg',)
    def walk(stmts):
        out = []
        for st in stmts:
            if is_entry(st): out.append(('return', [])); continue
            if st[0] == 'if':
                st = ('if', [(c, walk(b)) for c, b in st[1]], walk(st[2]) if st[2] is not None else None)
            elif st[0] == 'while': st = ('while', st[1], walk(st[2]))
            elif st[0] == 'do': st = ('do', walk(st[1]))
            elif st[0] == 'repeat': st = ('repeat', walk(st[1]), st[2])
            out.append(st)
        return out
    return walk(ast)

def _is_empty_table(e): return e[0] == 'table' and not e[1]

def _fetch_info(lb):
    """First statement of a dispatch loop is  local <ins> = <code>[<pc>]  -> names of ins, code table, pc."""
    if not lb or lb[0][0] != 'local' or len(lb[0][1]) != 1 or not lb[0][2]: return None
    e = lb[0][2][0]
    if e[0] == 'index' and e[1][0] == 'name' and e[2][0] == 'name':
        return dict(code=e[1][1], pc=e[2][1], ins=lb[0][1][0])
    return None

def find_vm_loop(body):
    """Largest while/repeat in the VM function body whose first statement fetches an instruction."""
    best = None
    for i, st in enumerate(body):
        if st[0] not in ('while', 'repeat'): continue
        lb = st[2] if st[0] == 'while' else st[1]
        fi = _fetch_info(lb)
        if fi and (best is None or len(lb) > len(best[2])):
            best = (i, fi, lb)
    if best is None: raise ValueError('VM dispatch loop not found')
    return best

def _assigned_names(stmts, acc):
    for st in stmts:
        if st[0] == 'assign':
            for t in st[1]:
                if t[0] == 'name': acc.add(t[1])
        for sub in ([st[2]] if st[0] == 'if' and False else []): pass
        if st[0] == 'if':
            for _, b in st[1]: _assigned_names(b, acc)
            if st[2] is not None: _assigned_names(st[2], acc)
        elif st[0] in ('while',): _assigned_names(st[2], acc)
        elif st[0] == 'repeat': _assigned_names(st[1], acc)
        elif st[0] == 'do': _assigned_names(st[1], acc)
    return acc

def _select_bank_group(groups):
    """Prefer the widest empty-table declaration; on ties keep the earliest.

    VM register banks are often declared together, while the opcode dispatch
    table is a later single empty table. Choosing the last declaration mistakes
    that dispatch table for the register bank.
    """
    if not groups: return None
    return max(enumerate(groups), key=lambda item: (len(item[1]), -item[0]))[1]

def vm_roles(prologue, loop_body, fetch):
    """Discover VM roles from the prologue AST: banks, field names, vararg table, top counter."""
    r = dict(banks=None, VA=None, VAn=None, top=None, pc=fetch['pc'], code_field=None, const_field=None,
             np_field=None, va_field=None, loader=None, pr=None)
    fields = {}                       # local name -> (base name, field string)
    bank_groups = []
    for st in prologue:
        if st[0] != 'local' or not st[2]: continue
        names, exprs = st[1], st[2]
        if len(names) >= 1 and len(exprs) == len(names) and all(_is_empty_table(e) for e in exprs):
            bank_groups.append(list(names))
        if len(names) == 2 and len(exprs) == 2 and _is_empty_table(exprs[0]) and exprs[1] == ('num', 0):
            r['VA'], r['VAn'] = names
        for n, e in zip(names, exprs):
            if e[0] == 'index' and e[1][0] == 'name' and e[2][0] == 'str': fields[n] = (e[1][1], e[2][1])
        if len(names) == 1 and exprs[0][0] == 'call' and exprs[0][1][0] == 'name':
            r['pr'] = names[0]; r['loader'] = exprs[0][1][1]
    r['banks'] = _select_bank_group(bank_groups)
    code = fetch['code']
    if code in fields:
        base, r['code_field'] = fields[code]
        # constants live in the other name of the same multi-assignment: local K, C = pr.K, pr.C
        for st in prologue:
            if st[0] == 'local' and code in st[1] and len(st[1]) == len(st[2] or []):
                for n, e in zip(st[1], st[2]):
                    if n != code and e[0] == 'index' and e[1] == ('name', base): r['const_field'] = e[2][1]
        for st in prologue:
            if st[0] == 'local' and len(st[1]) == 1 and st[2] and st[2][0][0] == 'index' and st[2][0][1] == ('name', base) \
               and st[2][0][2][0] == 'str' and st[2][0][2][1] != r['code_field'] and st[2][0][2][1] != r['const_field']:
                r['np_field'] = st[2][0][2][1]
        for st in prologue:
            if st[0] == 'if':
                c = st[1][0][0]
                if c[0] == 'index' and c[1] == ('name', base) and c[2][0] == 'str': r['va_field'] = c[2][1]
    assigned = _assigned_names(loop_body, set())
    zeros = [st for st in prologue if st[0] == 'local' and len(st[1]) == 1 and st[2] and st[2][0] == ('num', 0)]
    for st in zeros:
        n = st[1][0]
        if n != r['pc'] and n in assigned: r['top'] = n; break
    if r['banks'] is None or r['VA'] is None or r['code_field'] is None or r['pr'] is None:
        raise ValueError('VM prologue not recognised')
    return r

def rewrite_exits(stmts):
    out = []
    for st in stmts:
        t = st[0]
        if t == 'continue':
            out.append(('assign', [('name', '__exit')], [('str', 'jump')])); out.append(('return', []))
        elif t == 'return':
            out.append(('assign', [('name', '__exit')], [('str', 'ret')]))
            out.append(('assign', [('name', '__rv')], [('table', [('pos', e) for e in st[1]])])); out.append(('return', []))
        elif t == 'if': out.append(('if', [(c, rewrite_exits(b)) for c, b in st[1]], rewrite_exits(st[2]) if st[2] is not None else None))
        elif t == 'do': out.append(('do', rewrite_exits(st[1])))
        else: out.append(st)
    return out

class VMInfo:
    pass

class RBXVM:
    def __init__(self, src, log=lambda *a: None):
        self.src = src; self.log = log
        self.it = it = Interp(); stubs.install(it.G)
        fr, proto = it.run_top(src, patch=patch_final_return)
        self.fr, self.proto = fr, proto
        self._identify()
    def _slot(self, name):
        """Frame index of a top-level local, or None."""
        s = self.proto.names.get(name)
        return s[-1] if s else None
    def _identify(self):
        fr = self.fr; names = self.proto.names
        # variant table: a table whose [0] is a 2-param vararg closure with a snapshot
        self.variants = None
        for n, slots in names.items():
            v = fr[slots[-1]]
            if isinstance(v, LuaTable):
                f0 = v.rawget(0)
                if f0.__class__ is LuaFunction and f0.proto.nparams == 2 and f0.proto.vararg and f0.proto.snap is not None:
                    self.variants = v; self.variants_name = n; break
        if self.variants is None:
            if _looks_like_rbx_packed_bytecode(self.src):
                self._identify_packed(fr, names)
                return
            raise ValueError('could not locate VM variant table')
        self.variant_ids = sorted(k for k, _ in self.variants.items())
        # entry variant: a 2-param vararg function whose body is  return V[<number>](pi, U, ...)
        self.entry_variant = None
        for n, slots in names.items():
            f = fr[slots[-1]]
            if f.__class__ is LuaFunction and f.proto.nparams == 2 and f.proto.vararg:
                body = f.proto.ast[2]
                if len(body) == 1 and body[0][0] == 'return' and len(body[0][1]) == 1 and body[0][1][0][0] == 'call':
                    callee = body[0][1][0][1]
                    if callee[0] == 'index' and callee[2][0] == 'num': self.entry_variant = int(callee[2][1])
        if self.entry_variant is None: self.entry_variant = self.variant_ids[0]
        # roles are discovered per variant (variants may name their locals differently)
        self._roles_cache = {}
        self.roles = None; self.roles_variant = None
        for vid in [self.entry_variant] + self.variant_ids:
            try:
                rl = self.roles_for(vid)
                if self.roles is None: self.roles = rl; self.roles_variant = vid
            except ValueError: continue
        if self.roles is None: raise ValueError('VM structure not recognised')
        # loader: name used in the prologue  local pr = <loader>(pi)
        L = self.roles['loader']
        self.loader = None
        if self._slot(L) is not None: self.loader = fr[self._slot(L)]
        elif self.it.G.rawget(L) is not None: self.loader = self.it.G.rawget(L)
        if self.loader is None: raise ValueError('loader %r not found' % L)
        # global env var -> symbolic env
        self.symenv = SymLazy('global')
        for i, v in enumerate(self.fr):
            if v is self.it.G: self.fr[i] = self.symenv
        self._steppers = {}; self._pc = {}
        self.nprotos = None
    def _identify_packed(self, fr, names):
        """Adapt the RBXE/RBXO single-interpreter layout to the common VM API."""
        candidates = {}
        for n, slots in names.items():
            f = fr[slots[-1]]
            if f.__class__ is not LuaFunction: continue
            try:
                body = f.proto.ast[2]
                gi_, fetch, loop = find_vm_loop(body)
                roles = vm_roles(body[:gi_], loop, fetch)
            except (ValueError, IndexError, TypeError):
                continue
            candidates[id(f)] = (f, roles)
        if len(candidates) == 0:
            # Distinguish a known unsupported layout so the failure is actionable
            # instead of a generic "not recognised": some packed scripts drive the
            # VM through a table of opcode handlers (handler(op, a, b, c)) with a
            # state-machine driver variable, not a single fetch-dispatch loop.
            import re as _re
            handlers = len(_re.findall(r'=\s*function\s*\(\s*op\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*\)', self.src))
            if handlers >= 8:
                raise ValueError('packed script uses an opcode-handler-table VM (%d handler functions driven by a state machine); this layout is not supported yet' % handlers)
            raise ValueError('RBXE/RBXO loader found, but no supported single-bank VM interpreter inside it')
        if len(candidates) > 1:
            raise ValueError('RBXE/RBXO loader found, but expected one supported single-bank VM interpreter (found %d)' % len(candidates))
        vmfn, self.roles = next(iter(candidates.values()))
        self.variants = LuaTable(); self.variants.rawset(0, vmfn)
        self.variants_name = '<packed-RBXO>'; self.variant_ids = [0]
        self.entry_variant = 0; self.roles_variant = 0
        self._roles_cache = {0: self.roles}
        L = self.roles['loader']
        self.loader = None
        if self._slot(L) is not None: self.loader = fr[self._slot(L)]
        elif self.it.G.rawget(L) is not None: self.loader = self.it.G.rawget(L)
        if self.loader is None: raise ValueError('RBXO prototype loader %r not found' % L)
        self.symenv = SymLazy('global')
        for i, v in enumerate(fr):
            if v is self.it.G: fr[i] = self.symenv
        self._steppers = {}; self._pc = {}; self.nprotos = None
    def roles_for(self, vid):
        if vid not in self._roles_cache:
            f = self.variants.rawget(vid)
            if f is None or f.__class__ is not LuaFunction: raise ValueError('no variant %r' % vid)
            params, va, body = f.proto.ast
            gi_, fetch, lb = find_vm_loop(body)
            self._roles_cache[vid] = vm_roles(body[:gi_], lb, fetch)
        return self._roles_cache[vid]
    def load_proto(self, gi):
        R = self.roles
        r = self.loader.invoke([gi])[0]
        K = r.rawget(R['const_field']) if R['const_field'] else None
        C = r.rawget(R['code_field'])
        consts = []
        if K is not None:
            i = 0
            while True:
                if i in K.hash: consts.append(K.hash[i])
                elif 0 < i <= len(K.arr): consts.append(K.arr[i-1])
                else:
                    if i >= 1 and not (i - 1 < len(K.arr)): break
                    consts.append(None)
                i += 1
        code = []
        j = 0
        while True:
            row = C.rawget(j)
            if row is None: break
            code.append([row.rawget(x) for x in (1, 2, 3, 4)]); j += 1
        np_ = int(r.rawget(R['np_field'])) if R['np_field'] else 0
        va = bool(r.rawget(R['va_field'])) if R['va_field'] else False
        return dict(gi=gi, np=np_, va=va, K=consts, C=code, UP=[])
    def stepper(self, variant):
        if variant in self._steppers: return self._steppers[variant]
        f = self.variants.rawget(variant)
        params, va, body = f.proto.ast
        gi_, fetch, lb = find_vm_loop(body)
        pro = body[:gi_]
        loopfn = ('function', [], False, rewrite_exits(lb))
        syn = pro + [('local', ['__exit'], []), ('local', ['__rv'], []), ('return', [loopfn])]
        snap, nslots, names = f.proto.snap
        ps = FuncState(None); ps.scopes = [dict(d) for d in snap]; ps.nslots = nslots; ps.names = names
        comp = Compiler(self.it.G)
        proto = comp.func('vmsyn%d' % variant, params, va, syn, ps)
        st = (proto, f)
        self._steppers[variant] = st
        return st
    def begin(self, variant, gi, ms=1):
        """Run the VM prologue for proto gi under a given variant; returns a Handle."""
        proto, f = self.stepper(variant)
        U = SymLazy('upcell')
        np_ = self.cache_proto(gi)['np']
        args = [Sym('arg', i) for i in range(np_)]
        fr = [f.parent, None] + [None] * proto.nslots
        fr[2] = gi; fr[3] = U
        fr[1] = list(args)
        r = proto.body(fr)
        return Handle(self, proto, fr, r[0] if r else None, variant, gi)
    def cache_proto(self, gi):
        if gi not in self._pc: self._pc[gi] = self.load_proto(gi)
        return self._pc[gi]

class Handle:
    def __init__(self, vm, proto, fr, stepfn, variant, gi):
        self.vm = vm; self.proto = proto; self.fr = fr; self.stepfn = stepfn; self.variant = variant; self.gi = gi
        R = vm.roles_for(variant); self.R = R
        nm = proto.names
        self.slot = {n: s[-1] for n, s in nm.items()}
        bank_names = list(R['banks'])
        self.banks = [fr[self.slot[b]] for b in bank_names]
        self.symbanks = [SymBank(i) for i in range(len(bank_names))]
        for i, b in enumerate(bank_names): fr[self.slot[b]] = self.symbanks[i]
        fr[self.slot[R['VA']]] = SymLazy('vararg')
        self.params = {}
        for bi, tb in enumerate(self.banks):
            for k, val in tb.items():
                if val.__class__ is Sym and val.k == 'arg': self.params[(bi, k)] = val.a[0]
    def run_instr(self, pc, ms=1, maxpaths=64):
        """Symbolically execute one instruction along every feasible branch.
        A branch that raises a Lua runtime error (e.g. the VM's own 'for' step check) can never run
        in the real program, so it is dropped and the remaining branches are kept."""
        fr = self.fr; sl = self.slot; R = self.R
        PC, TOP, VAN = sl[R['pc']], (sl[R['top']] if R['top'] else None), sl[R['VAn']]
        results = []; errors = []; stack = [[]]; seen = 0
        while stack:
            path = stack.pop()
            for b in self.symbanks: b.wr = {}
            EFFECTS.clear(); CALLID[0] = 0; MS[0] = ms
            fr[PC] = pc
            sentinel = Sym('top')
            if TOP is not None: fr[TOP] = sentinel
            fr[VAN] = ms
            fr[sl['__exit']] = None; fr[sl['__rv']] = None
            d = Decider(path); DECIDER[0] = d
            err = None
            try:
                try:
                    self.stepfn.invoke([])
                except NeedBound as nb:
                    v0 = eval_sym(nb.stop, 0)
                    tv = (nb.start + ms - 1) - v0
                    for b in self.symbanks: b.wr = {}
                    EFFECTS.clear(); CALLID[0] = 0
                    fr[PC] = pc
                    if TOP is not None: fr[TOP] = tv
                    sentinel = tv
                    fr[sl['__exit']] = None; fr[sl['__rv']] = None
                    d = Decider(path); DECIDER[0] = d
                    self.stepfn.invoke([])
            except LuaError as e:
                err = e
            finally: DECIDER[0] = None
            seen += 1
            if err is None:
                topv = fr[TOP] if TOP is not None else None
                leaf = dict(path=list(d.path), conds=list(d.conds), cpos=list(d.cpos), effects=list(EFFECTS), pc=_pc_int(fr[PC]), exit=fr[sl['__exit']],
                            rv=fr[sl['__rv']], top=(None if topv is sentinel or topv is None or topv.__class__ is Sym else topv))
                results.append(leaf)
            else:
                errors.append('%s' % (err.value,))
            D = d.path
            for i in range(len(path), len(D)): stack.append(D[:i] + [not D[i]])
            if seen > maxpaths: raise SymbolicBranchLimit()
        if not results:
            raise LuaError(errors[0] if errors else 'no feasible path')
        return results

def _pc_int(x):
    """Lua 5.1 numbers are doubles; program counters are integral, so store them as int."""
    if x.__class__ is float and x.is_integer(): return int(x)
    return x

_MISSING = object()


def _unparen(e):
    """Remove parser-only parentheses without mutating the original AST."""
    while isinstance(e, tuple) and e and e[0] == 'paren':
        e = e[1]
    return e


def _capture_value(fn, name):
    """Return a name captured from the defining frame, or _MISSING."""
    p = fn.proto
    outer = p.outer or {}
    slots = outer.get(name)
    if not slots or fn.parent is None:
        return _MISSING
    try:
        return fn.parent[slots[-1]]
    except (IndexError, TypeError):
        return _MISSING


def _resolve_static_expr(e, fn, aliases, seen=None):
    """Resolve the small expression subset used in generated closure wrappers.

    This intentionally does not execute arbitrary calls. It only resolves literals,
    captured/local aliases, table constructors, indexing, and simple arithmetic, so
    closure discovery remains static and cannot accidentally run protected code.
    """
    e = _unparen(e)
    if not isinstance(e, tuple) or not e:
        return _MISSING
    t = e[0]
    if t == 'num' or t == 'str':
        return e[1]
    if t == 'nil':
        return None
    if t == 'true':
        return True
    if t == 'false':
        return False
    if t == 'name':
        name = e[1]
        seen = set() if seen is None else set(seen)
        if name in aliases and name not in seen:
            seen.add(name)
            return _resolve_static_expr(aliases[name], fn, aliases, seen)
        return _capture_value(fn, name)
    if t == 'index':
        obj = _resolve_static_expr(e[1], fn, aliases, seen)
        key = _resolve_static_expr(e[2], fn, aliases, seen)
        if obj is _MISSING or key is _MISSING:
            return _MISSING
        # Keep this analysis non-executing: only plain tables with no metatable
        # are safe to inspect statically. Do not invoke an __index metamethod.
        if isinstance(obj, LuaTable) and obj.meta is None:
            return obj.rawget(key)
        return _MISSING
    if t == 'table':
        out = LuaTable()
        next_pos = 1
        for item in e[1]:
            try:
                if item[0] == 'pos':
                    value = _resolve_static_expr(item[1], fn, aliases, seen)
                    if value is _MISSING: return _MISSING
                    out.rawset(next_pos, value)
                    next_pos += 1
                else:
                    key = _resolve_static_expr(item[1], fn, aliases, seen)
                    value = _resolve_static_expr(item[2], fn, aliases, seen)
                    if key is _MISSING or value is _MISSING: return _MISSING
                    if key is not None: out.rawset(key, value)
            except (IndexError, TypeError, ValueError):
                return _MISSING
        return out
    if t == 'unop':
        value = _resolve_static_expr(e[2], fn, aliases, seen)
        if value is _MISSING: return _MISSING
        try:
            if e[1] == '-': return -value
            if e[1] == 'not': return value is None or value is False
        except (TypeError, ValueError):
            return _MISSING
    if t == 'binop':
        a = _resolve_static_expr(e[2], fn, aliases, seen)
        b = _resolve_static_expr(e[3], fn, aliases, seen)
        if a is _MISSING or b is _MISSING: return _MISSING
        try:
            ops = {
                '+': lambda: a + b, '-': lambda: a - b, '*': lambda: a * b,
                '/': lambda: a / b, '//': lambda: a // b, '%': lambda: a % b,
                '^': lambda: a ** b, '..': lambda: str(a) + str(b),
            }
            return ops[e[1]]() if e[1] in ops else _MISSING
        except (ArithmeticError, TypeError, ValueError):
            return _MISSING
    return _MISSING


def _iter_return_calls(body, aliases=None):
    """Yield (returned_call, path-local aliases) from a wrapper function AST."""
    aliases = dict(aliases or {})
    for st in body or []:
        t = st[0]
        if t == 'local':
            names, exprs = st[1], st[2] or []
            # Lua evaluates local initializers before binding the new locals.
            next_aliases = dict(aliases)
            for i, name in enumerate(names):
                if i < len(exprs): next_aliases[name] = exprs[i]
                else: next_aliases.pop(name, None)
            aliases = next_aliases
        elif t == 'assign':
            targets, exprs = st[1], st[2]
            next_aliases = dict(aliases)
            for i, target in enumerate(targets):
                target = _unparen(target)
                if target[0] == 'name':
                    if i < len(exprs): next_aliases[target[1]] = exprs[i]
                    else: next_aliases.pop(target[1], None)
            aliases = next_aliases
        elif t == 'return':
            for expr in st[1]:
                expr = _unparen(expr)
                if expr[0] == 'call':
                    yield expr, dict(aliases)
        elif t == 'do':
            yield from _iter_return_calls(st[1], dict(aliases))
        elif t == 'if':
            for _, branch in st[1]:
                yield from _iter_return_calls(branch, dict(aliases))
            if st[2] is not None:
                yield from _iter_return_calls(st[2], dict(aliases))
        elif t == 'while':
            yield from _iter_return_calls(st[2], dict(aliases))
        elif t == 'repeat':
            yield from _iter_return_calls(st[1], dict(aliases))
        # for-loops and nested function declarations are deliberately not evaluated.


def _expand_alias_expr(e, aliases, seen=None):
    """Inline syntactic aliases in a wrapper expression without executing it."""
    e = _unparen(e)
    if not isinstance(e, tuple) or not e:
        return e
    seen = set() if seen is None else set(seen)
    if e[0] == 'name' and e[1] in aliases and e[1] not in seen:
        seen.add(e[1])
        return _expand_alias_expr(aliases[e[1]], aliases, seen)
    if e[0] == 'index':
        return ('index', _expand_alias_expr(e[1], aliases, seen), _expand_alias_expr(e[2], aliases, seen))
    return e


def _closure_call_parts(call, aliases):
    """Recognise V[key](prototype, upvalue-table, ...) with harmless wrappers/aliases."""
    callee = _expand_alias_expr(call[1], aliases)
    args = call[2]
    if callee[0] != 'index' or len(args) < 2:
        return None
    key_expr = _expand_alias_expr(callee[2], aliases)
    # A key can itself be a captured/local alias, so evaluate rather than requiring a name.
    return key_expr, args[0], args[1]


def _closure_names(p):
    """Compatibility helper returning names from the classic constructor pattern."""
    body = p.ast[2] if p.ast else []
    for call, aliases in _iter_return_calls(body):
        parts = _closure_call_parts(call, aliases)
        if parts is None: continue
        key, proto, ups = parts
        key, proto, ups = _unparen(key), _unparen(proto), _unparen(ups)
        if key[0] == 'name' and proto[0] == 'name' and ups[0] == 'name':
            return key[1], proto[1], ups[1]
    return None, None, None


def closure_info(fn):
    """Return (child prototype index, VM variant, upvalue bindings) for a closure.

    Older versions matched only one exact AST shape. Real wrappers often add
    parentheses, local aliases, or a `do`/`if` block; match those structurally and
    resolve only statically knowable captured values instead of giving up early.
    """
    p = fn.proto
    body = p.ast[2] if p.ast else []
    for call, aliases in _iter_return_calls(body):
        parts = _closure_call_parts(call, aliases)
        if parts is None: continue
        key_expr, proto_expr, up_expr = parts
        variant = _resolve_static_expr(key_expr, fn, aliases)
        cpi = _resolve_static_expr(proto_expr, fn, aliases)
        Uc = _resolve_static_expr(up_expr, fn, aliases)
        # These are dispatch/prototype indices, never booleans or strings.
        if isinstance(variant, bool) or not isinstance(variant, (int, float)):
            continue
        if isinstance(cpi, bool) or not isinstance(cpi, (int, float)):
            continue
        if isinstance(variant, float):
            if not variant.is_integer(): continue
            variant = int(variant)
        if isinstance(cpi, float):
            if not cpi.is_integer(): continue
            cpi = int(cpi)
        if Uc is _MISSING or (Uc is not None and not isinstance(Uc, LuaTable)):
            continue
        ups = []
        if isinstance(Uc, LuaTable):
            # The VM's upvalue vector is zero-based. Keep the original order.
            i = 0
            while Uc.rawget(i) is not None:
                ups.append(Uc.rawget(i))
                i += 1
        return cpi, variant, ups
    return None, None, []

def find_closures(leaves):
    out = []
    for lf in leaves:
        for e in lf['effects']:
            if e[0] == 'w' and e[3].__class__ is LuaFunction:
                out.append(closure_info(e[3]))
    return out

ERRS = (LuaError, SymbolicBranchLimit, NeedBound, ValueError, TypeError, IndexError, KeyError, AttributeError)

def analyze(vm, log=lambda *a: None):
    """Walk the proto tree from the entry proto; returns {gi: dict(variant, sem, sem2, closures, proto, params)}."""
    res = {}; queue = [(0, vm.entry_variant)]
    while queue:
        gi, var = queue.pop(0)
        if gi in res: continue
        p = vm.cache_proto(gi); h = vm.begin(var, gi)
        sems = []; sems2 = []; subs = {}; errs = {}
        for pc in range(len(p['C'])):
            try:
                lv = h.run_instr(pc, ms=1); lv2 = h.run_instr(pc, ms=2)
            except ERRS as e:
                sems.append(None); sems2.append(None)
                errs[pc] = '%s: %s' % (type(e).__name__, str(e)[:160]); continue
            if not lv:
                sems.append(None); sems2.append(None)
                errs[pc] = 'no feasible symbolic path (all candidate paths raised a Lua runtime error)'
                continue
            sems.append(lv); sems2.append(lv2)
            for cpi, c, ups in find_closures(lv):
                if cpi is None or c is None: continue
                subs[pc] = (cpi, c, ups); queue.append((int(cpi), int(c)))
        res[gi] = dict(gi=gi, variant=var, sem=sems, sem2=sems2, closures=subs, proto=p, params=dict(h.params), errors=errs)
        log('proto', gi, 'variant', var, 'instrs', len(p['C']))
    return res
