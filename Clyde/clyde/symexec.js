// hey yall :3 (jesus loves u)
'use strict';

const { E, isIdent } = require('./luaemit.js');
const { OPNAME } = require('./vmspec.js');

const BIN = {
  9: '+', 10: '-', 11: '*', 12: '/', 13: '%', 14: '^', 15: '..',
  16: '==', 17: '~=', 18: '<', 19: '<=', 20: '>', 21: '>=', 48: '//',
};

function isSafe(e) {
  if (!e) return false;
  switch (e.k) {
    case 'nil': case 'bool': case 'num': case 'str': case 'vararg': return true;
    case 'paren': return isSafe(e.e);
    // Arithmetic/comparison/length may call metamethods or fail.
    case 'bin': return (e.op === 'and' || e.op === 'or') && isSafe(e.a) && isSafe(e.b);
    case 'un': return e.op === 'not' && isSafe(e.a);
    case 'name': return e.tmp === true;
    default: return false;
  }
}

function scan(e, acc) {
  if (!e || typeof e !== 'object') return acc;
  switch (e.k) {
    case 'name': acc.names.add(e.n); break;
    case 'index': acc.index = true; scan(e.o, acc); scan(e.i, acc); break;
    case 'call': acc.call = true; scan(e.f, acc); e.args.forEach(x => scan(x, acc)); break;
    case 'method': acc.call = true; scan(e.o, acc); e.args.forEach(x => scan(x, acc)); break;
    case 'bin': if (e.op !== 'and' && e.op !== 'or') acc.call = true; scan(e.a, acc); scan(e.b, acc); break;
    case 'un': if (e.op !== 'not') acc.call = true; scan(e.a, acc); break;
    case 'paren': scan(e.e, acc); break;
    case 'table': for (const it of e.items) { if (it.key) scan(it.key, acc); scan(it.value, acc); } break;
    case 'func': case 'raw': acc.call = true; break;
    default: break;
  }
  return acc;
}

function info(e) { return scan(e, { names: new Set(), index: false, call: false }); }

function writesOf(s) {
  const w = { names: new Set(), index: false, call: false };
  const rd = (e) => { if (info(e).call) w.call = true; };
  switch (s.k) {
    case 'assign':
      for (const t of s.targets) { if (t.k === 'name') w.names.add(t.n); else { w.index = true; rd(t); } }
      (s.values || []).forEach(rd);
      break;
    case 'local':
      for (const n of s.names) w.names.add(n);
      (s.values || []).forEach(rd);
      break;
    case 'callstat': w.call = true; break;
    case 'close': for (const n of s.names) w.names.add(n); break;
    case 'iterprep':
      for (const n of s.names) w.names.add(n);
      // Preparation calls user-controlled globals and potentially __iter.
      w.call = true; w.index = true; break;
    default: w.call = true; w.index = true; break;
  }
  return w;
}

function overlaps(a, b) { for (const x of a) if (b.has(x)) return true; return false; }

function kexpr(K, i) {
  if (i === undefined || i === null) throw new Error('symexec: missing constant index');
  if (i < 0 || i >= K.length) throw new Error('symexec: constant index ' + i + ' out of range (' + K.length + ')');
  const v = K[i];
  if (v === null || v === undefined) return E.nil();
  if (typeof v === 'string') return E.str(v);
  if (typeof v === 'number') return E.num(v);
  if (typeof v === 'boolean') return E.bool(v);
  throw new Error('symexec: unsupported constant type ' + typeof v);
}

function kname(K, i) {
  const e = kexpr(K, i);
  if (e.k !== 'str') throw new Error('symexec: name constant is not a string');
  return e.v;
}

function execBlock(instrs, ctx, pure) {
  // A CFG block can consume values produced by its predecessor. Most Clyde
  // blocks are stack-balanced, but conditional/loop edges may legally carry
  // values into the next block. Keep those values symbolic instead of
  // treating a valid POP as malformed bytecode.
  const st = Array.isArray(ctx.stackIn) ? ctx.stackIn.slice() : [];
  const marks = [];
  const stmts = [];
  let cond = null;
  let activeIns = null;
  const K = ctx.K;

  const V = (e) => ({ e, safe: isSafe(e), multi: false, self: null });
  const MV = (e) => ({ e, safe: false, multi: true, self: null });
  const TMP = (n) => ({ e: { k: 'name', n, tmp: true }, safe: true, multi: false, self: null });
  const pop = () => {
    if (!st.length) {
      const error = new Error('symexec: stack underflow');
      error.pure = pure;
      const op = activeIns && activeIns.op;
      const argc = activeIns && activeIns.args || [];
      error.need = op === 29 ? 3 : op === 28 ? 2 : op === 51 ? 2
        : op === 30 ? argc[0] + 1 : op === 39 ? argc[0] + 1
          : op === 41 ? argc[0] + 1 : op === 47 ? 1
            : op === 54 ? argc[0] + 1 : op === 55 ? argc[0] + 2
              : op === 31 ? Math.max(0, argc[0]) : 1;
      throw error;
    }
    return st.pop();
  };

  const one = (v) => {
    if (v.self) throw new Error('symexec: method receiver used as a value');
    return v.multi ? E.paren(v.e) : v.e;
  };

  function tmpFor(e) {
    const n = ctx.fresh('t');
    stmts.push({ k: 'local', names: [n], values: [e] });
    return TMP(n);
  }

  function spillAt(i) {
    const v = st[i];
    if (v.self) {
      if (!v.self.obj.safe) v.self.obj = tmpFor(v.self.obj.e);
      // NAMECALL reads the method before subsequent instructions. Freeze the
      // lookup (including __index) before any intervening emitted statement.
      if (!v.self.fn) v.self.fn = tmpFor(E.index(v.self.obj.e, E.str(v.self.name)));
      return;
    }
    if (v.multi) throw new Error('symexec: a multi-value crossed a statement boundary');
    st[i] = tmpFor(v.e);
  }

  function emit(s) {
    if (pure) throw new Error('symexec: side effect inside an and/or operand');
    const w = writesOf(s);
    for (let i = 0; i < st.length; i++) {
      const v = st[i];
      if (!v.self && v.safe) continue;
      const r = info(v.self ? v.self.obj.e : v.e);
      if (v.self && !v.self.fn) r.call = true; // deferred lookup may invoke __index
      if (r.call || w.call || (w.index && r.index) || overlaps(r.names, w.names)) spillAt(i);
    }
    stmts.push(s);
  }

  // VM stack instructions evaluate eagerly. Before an observable operation,
  // freeze earlier pending reads in stack order, then execute it immediately.
  // Pure operands are rejected unless the operation is provably inert.
  function flushPending(limit = st.length) {
    for (let i = 0; i < limit; i++) {
      if (st[i].multi) continue;
      if (st[i].self || !st[i].safe) spillAt(i);
    }
  }
  function evaluateNow(e, immediateCondition = false) {
    if (pure) return V(e); // kept inside the conditional operand, not hoisted
    flushPending();
    // A comparison consumed by the immediately following conditional branch
    // is still evaluated at the same point, without an extra temporary.
    if (immediateCondition) return V(e);
    return tmpFor(e);
  }

  function callAt(nargs) {
    let need = nargs + 1;
    let i = st.length;
    while (i > 0 && need > 0) { i--; need -= st[i].self ? 2 : 1; }

    if (need !== 0) {
      throw new Error('symexec: malformed call (nargs=' + nargs + ', depth=' + st.length + ')');
    }
    const taken = st.splice(i);
    const head = taken[0];
    if (head.self) return { f: null, args: taken.slice(1), self: head.self };
    return { f: head, args: taken.slice(1), self: null };
  }

  function mkCall(c, multi) {
    const args = c.args.map((v, i) => (v.multi && i === c.args.length - 1 ? v.e : one(v)));
    if (!c.self) return E.call(one(c.f), args, multi);
    if (c.self.fn) return E.call(c.self.fn.e, [one(c.self.obj), ...args], multi);
    if (isIdent(c.self.name)) return E.method(one(c.self.obj), c.self.name, args, multi);
    if (!c.self.obj.safe) c.self.obj = tmpFor(c.self.obj.e);
    return E.call(E.index(c.self.obj.e, E.str(c.self.name)), [c.self.obj.e].concat(args), multi);
  }

  function pushResults(call, nres) {
    if (nres < 0) { if (pure) throw new Error('symexec: call in a pure expression'); flushPending(); st.push(MV(call)); return; }
    if (nres === 0) { emit({ k: 'callstat', call }); return; }
    if (nres === 1) { st.push(evaluateNow(call)); return; }
    const names = [];
    for (let i = 0; i < nres; i++) names.push(ctx.fresh('t'));
    emit({ k: 'local', names, values: [call] });
    for (const n of names) st.push(TMP(n));
  }

  for (let idx = 0; idx < instrs.length; idx++) {
    const ins = instrs[idx];
    activeIns = ins;
    const a = ins.args || [];

    try {
    // These operands control loops or temporary allocation in the lifter.
    // Refuse implausibly large counts rather than exhausting the host process.
    const countArgs = { 30: [0], 31: [0], 34: [0], 39: [0, 1], 40: [0], 41: [0], 44: [0], 45: [0], 47: [0], 54: [0], 55: [0], 76: [0] }[ins.op] || [];
    for (const i of countArgs) if (a[i] > 10000) throw new Error('symexec: operand count exceeds limit');
    if ([30, 34, 39, 41, 44, 45, 54, 55, 76].includes(ins.op) && a[0] < 0) throw new Error('symexec: negative operand count');
    // An open result list has a runtime-dependent stack height (including
    // zero values). Only consume it where Luau expands the last expression
    // with identical semantics. All other uses need stack-shape analysis.
    const open = st.findIndex(v => v.multi);
    if (open !== -1) {
      const mark = marks.length ? marks[marks.length - 1] : null;
      const dynamicTail = open === st.length - 1 && mark !== null;
      if (!(ins.op === 0 || (ins.op === 31 && a[0] < 0 && open === st.length - 1) ||
            (dynamicTail && ins.op === 47 && mark < open) ||
            (dynamicTail && ins.op === 50 && mark <= open))) {
        throw new Error('symexec: open result list used with unsupported stack operation');
      }
    }
    if (ins.op === 36 && idx + 3 < instrs.length && instrs[idx + 1].op === 4
        && instrs[idx + 2].op === 28 && instrs[idx + 3].op === 51) {
      st.push({ e: null, safe: false, multi: false, self: { obj: pop(), name: kname(K, instrs[idx + 1].args[0]) } });
      idx += 3;
      continue;
    }
    switch (ins.op) {
      case -1: {
        const left = pop();
        st.push(evaluateNow(E.bin(ins.logic, one(left), one(evalSub(ins.sub, ctx))), instrs[idx + 1]?.op === 33));
        break;
      }
      case -2: {
        if (pure) throw new Error('symexec: conditional arithmetic in a pure expression');
        const left = pop();
        const name = ctx.fresh('t');
        // Freeze the guard once; both the VM arithmetic and its side effects
        // must remain inside the short-circuit branch.
        emit({ k: 'local', names: [name], values: [one(left)] });
        const r = execBlock(ins.sub, { ...ctx, stackIn: [] }, false);
        if (r.cond !== null || r.stack.length !== 1 || r.stack[0].multi || r.stack[0].self)
          throw new Error('symexec: conditional operand has unsupported stack shape');
        const body = r.stmts.concat([{ k: 'assign', targets: [E.name(name)], values: [one(r.stack[0])] }]);
        emit({ k: 'if', clauses: [{ cond: ins.logic === 'and' ? E.name(name) : E.un('not', E.name(name)), body }], orelse: null });
        st.push(TMP(name));
        break;
      }
      case 0: break;
      case 1: st.push(V(E.nil())); break;
      case 2: st.push(V(E.bool(true))); break;
      case 3: st.push(V(E.bool(false))); break;
      case 4: st.push(V(kexpr(K, a[0]))); break;
      case 5: st.push(V(E.name(ctx.slotName(a[0])))); break;
      case 6: emit({ k: 'assign', targets: [E.name(ctx.slotName(a[0]))], values: [one(pop())] }); break;
      case 7: st.push(evaluateNow(ctx.globalRead(kname(K, a[0])))); break;
      case 8: emit({ k: 'assign', targets: [ctx.globalRead(kname(K, a[0]))], values: [one(pop())] }); break;
      case 22: case 23: {
        for (let i = st.length - 2; i < st.length; i++) if (i >= 0 && !st[i].safe) spillAt(i);
        const b = pop(), x = pop();
        st.push(V(E.bin(ins.op === 22 ? 'and' : 'or', one(x), one(b))));
        break;
      }
      case 24: st.push(V(E.un('not', one(pop())))); break;
      case 25: st.push(evaluateNow(E.un('-', one(pop())))); break;
      case 26: st.push(evaluateNow(E.un('#', one(pop())))); break;
      case 27: st.push({ e: E.table([]), safe: false, multi: false, self: null }); break;
      case 28: { const k = pop(), t = pop(); st.push(evaluateNow(E.index(one(t), one(k)))); break; }
      case 29: { const v = pop(), k = pop(), t = pop(); emit({ k: 'assign', targets: [E.index(one(t), one(k))], values: [one(v)] }); break; }
      case 30: pushResults(mkCall(callAt(a[0]), false), 1); break;
      case 39: { const c = callAt(a[0]); pushResults(mkCall(c, a[1] !== 1), a[1]); break; }
      case 41: { const c = callAt(a[0]); flushPending(); st.length = 0; emit({ k: 'return', values: [mkCall(c, true)] }); break; }
      case 31: {
        const n = a[0];
        // Discarded prefix values still performed their VM effects; returned
        // expressions remain in their original order and arity.
        flushPending(n < 0 ? 0 : Math.max(0, st.length - n));
        let vs;
        if (n === 0) vs = [];
        else if (n > 0) {
          if (n > st.length) throw new Error('symexec: RETURN ' + n + ' with depth ' + st.length);
          vs = st.splice(st.length - n, n);
        } else vs = st.splice(0);
        st.length = 0;
        emit({ k: 'return', values: vs.map((v, i) => (v.multi && i === vs.length - 1 ? v.e : one(v))) });
        break;
      }
      case 32: break;
      case 33:
        if (idx !== instrs.length - 1) throw new Error('symexec: JMP_F is not the last instruction of its block');
        cond = one(pop());
        break;
      case 34: {
        const n = a[0];
        if (n > st.length) throw new Error('symexec: POP ' + n + ' with depth ' + st.length);
        const vs = st.splice(st.length - n, n);
        if (pure && vs.some(v => v.self || !v.safe)) throw new Error('symexec: discarded observable value in a pure expression');
        for (const v of vs) {
          if (v.self) throw new Error('symexec: POP of a method receiver');

          if (v.e.k === 'call' || v.e.k === 'method') emit({ k: 'callstat', call: v.e });
          else if (info(v.e).call) emit({ k: 'local', names: [ctx.fresh('t')], values: [v.e] });
        }
        break;
      }
      case 35: st.push(V(ctx.closure(a[0]))); break;
      case 36: {
        const i = st.length - 1;
        if (i < 0) throw new Error('symexec: DUP on an empty stack');
        if (st[i].self) throw new Error('symexec: DUP of a method receiver');
        if (pure && !st[i].safe) throw new Error('symexec: DUP of observable value in a pure expression');
        if (!st[i].safe) spillAt(i);
        st.push({ e: st[i].e, safe: true, multi: false, self: null });
        break;
      }
      // The verified VM handler reads `box and box[1] or nil`, so a
      // captured false is observed as nil (writes still preserve false).
      case 37: st.push(V(E.bin('or', E.name(ctx.upName(a[0])), E.nil()))); break;
      case 38: emit({ k: 'assign', targets: [E.name(ctx.upName(a[0]))], values: [one(pop())] }); break;
      case 40: {
        const n = a[0];
        if (n < 0) { st.push(MV(E.vararg())); break; }
        if (n === 0) break;
        if (n === 1) { st.push(V(E.paren(E.vararg()))); break; }
        const names = [];
        for (let i = 0; i < n; i++) names.push(ctx.fresh('t'));
        emit({ k: 'local', names, values: [E.vararg()] });
        for (const nm of names) st.push(TMP(nm));
        break;
      }
      case 44: {
        const n = a[0];
        if (n > st.length) throw new Error('symexec: CONCAT_MULTI ' + n + ' with depth ' + st.length);
        if (pure) throw new Error('symexec: CONCAT_MULTI in a pure expression');
        for (let i = 0; i < st.length; i++) if (!st[i].safe) spillAt(i);
        const values = new Array(n);
        // The canonical handler calls tostring while popping right to left.
        for (let i = n - 1; i >= 0; i--) values[i] = tmpFor(E.call(E.name('tostring'), [one(pop())]));
        const table = E.table(values.map(v => ({ key: null, value: one(v) })));
        st.push(tmpFor(E.call(E.index(E.name('table'), E.str('concat')), [table])));
        break;
      }
      case 68: case 69: case 70: case 71: case 72: case 73: case 74: case 75: {
        if (!ctx.arithmeticMode) throw new Error('symexec: VM arithmetic mode unavailable');
        if (pure) throw new Error('symexec: VM arithmetic in a pure expression');
        if (st.length < 2) throw new Error('symexec: VM arithmetic stack underflow');
        // Operands were evaluated before the VM invoked the handler. Freeze
        // deferred expressions in stack order, then execute the helper now,
        // even if the result is subsequently discarded.
        for (let i = 0; i < st.length; i++) if (!st[i].safe) spillAt(i);
        const b = pop(), x = pop();
        ctx.arithmeticUsed.add(ins.op);
        st.push(tmpFor(E.call(E.name('__clyde_vm_op' + ins.op), [one(x), one(b)])));
        break;
      }
      case 76: {
        if (!ctx.arithmeticMode) throw new Error('symexec: VM arithmetic mode unavailable');
        if (pure) throw new Error('symexec: VM concatenation in a pure expression');
        const n = a[0];
        if (Math.max(n, 1) > st.length) throw new Error('symexec: VM CONCAT_MULTI stack underflow');
        for (let i = 0; i < st.length; i++) if (!st[i].safe) spillAt(i);
        let result = pop();
        for (let i = 2; i <= n; i++) {
          const left = pop();
          ctx.arithmeticUsed.add(74);
          result = tmpFor(E.call(E.name('__clyde_vm_op74'), [one(left), one(result)]));
        }
        st.push(result);
        break;
      }
      case 45: for (let i = 0; i < a[0]; i++) st.push(V(E.nil())); break;
      case 46: marks.push(st.length); break;
      case 47: {
        if (!marks.length) throw new Error('symexec: CALL_DYNAMIC without a MARK');
        const base = marks.pop();
        const vs = st.splice(base);
        if (!vs.length) throw new Error('symexec: CALL_DYNAMIC with no callee');
        const c = vs[0].self ? { f: null, args: vs.slice(1), self: vs[0].self }
                             : { f: vs[0], args: vs.slice(1), self: null };
        pushResults(mkCall(c, a[0] !== 1), a[0]);
        break;
      }
      case 49:
        if (pure) throw new Error('symexec: CLOSE_UPVAL inside an and/or operand');
        if (ctx.onClose) ctx.onClose(a[0]);

        emit({ k: 'close', slots: [a[0]], names: [ctx.slotName(a[0])] });
        break;
      case 50: {
        if (!marks.length) throw new Error('symexec: SETLIST without a MARK');
        const base = marks.pop();
        // Every value was pushed before SETLIST began. Indexed writes can
        // invoke __newindex and mutate captured locals used by later values.
        // Snapshot pending values in stack order before any of those writes.
        flushPending();
        const vs = st.splice(base);
        const ti = st.length - 1;
        if (ti < 0) throw new Error('symexec: SETLIST with no table');
        if (!st[ti].safe) spillAt(ti);
        const tbl = st[ti].e;
        // An open call or vararg also executes before the first write; packing
        // it inside the loop would move it after earlier __newindex effects.
        const last = vs[vs.length - 1];
        let packed = null;
        if (last && last.multi) {
          packed = ctx.fresh('t');
          emit({ k: 'local', names: [packed], values: [E.call(E.index(E.name('table'), E.str('pack')), [last.e], false)] });
        }
        for (let i = 0; i < vs.length; i++) {
          const v = vs[i];
          if (v.self) throw new Error('symexec: SETLIST of a method receiver');
          if (v.multi) {
            if (i !== vs.length - 1) throw new Error('symexec: SETLIST multi-value is not last');
            const pk = packed;
            // table.move uses raw writes in Luau and bypasses __newindex.
            // The VM performs indexed assignments, including nil values.
            const ix = ctx.fresh('t');
            const at = E.bin('+', E.num(a[0] + i - 1), E.name(ix));
            emit({ k: 'fornum', var: ix, start: E.num(1), limit: E.index(E.name(pk), E.str('n')), step: null,
              body: [{ k: 'assign', targets: [E.index(tbl, at)], values: [E.index(E.name(pk), E.name(ix))] }] });
          } else {
            emit({ k: 'assign', targets: [E.index(tbl, E.num(a[0] + i))], values: [one(v)] });
          }
        }
        break;
      }

      case 51: {
        if (st.length < 2) throw new Error('symexec: SWAP with depth ' + st.length);
        if (pure && st.slice(-2).some(v => v.self || !v.safe)) throw new Error('symexec: SWAP of observable values in a pure expression');
        const t = st[st.length - 1];
        st[st.length - 1] = st[st.length - 2];
        st[st.length - 2] = t;
        break;
      }
      case 52: {
        const o = pop();
        st.push({ e: null, safe: false, multi: false, self: { obj: o, name: kname(K, a[0]) } });
        break;
      }
      case 56:
        emit({ k: 'iterprep', slots: [a[0], a[1], a[2]],
               names: [ctx.slotName(a[0]), ctx.slotName(a[1]), ctx.slotName(a[2])] });
        break;

      case 54: case 55: {
        if (pure) throw new Error('symexec: protected call inside an and/or operand');
        // The VM pushes every result of pcall/xpcall, including embedded nils.
        // This is represented as an open result list and can only be consumed
        // by the explicitly supported operations checked above.
        for (let i = 0; i < st.length; i++) {
          if (st[i].self) throw new Error('symexec: protected call with method receiver');
          if (pure && !st[i].safe) throw new Error('symexec: DUP of observable value in a pure expression');
        if (!st[i].safe) spillAt(i);
        }
        const c = callAt(a[0]);
        if (c.self) throw new Error('symexec: protected call with method receiver');
        const args = [one(c.f)];
        if (ins.op === 55) args.push(one(pop()));
        for (const arg of c.args) args.push(one(arg));
        st.push(MV(E.call(E.name(ins.op === 54 ? 'pcall' : 'xpcall'), args, true)));
        break;
      }
      case 42: case 43: case 53:
        // Loop opcodes skipped: should have been lowered by lowerNumericLoops
        break;
      default: {
        const bop = BIN[ins.op];
        if (bop) {
          const b = pop(), x = pop(), expr = E.bin(bop, one(x), one(b));
          // Comparisons on literals are inert and may remain inside a folded
          // short-circuit operand; arbitrary operands can invoke metamethods.
          if (pure && x.safe && b.safe && ['nil', 'bool', 'num', 'str'].includes(x.e.k) && ['nil', 'bool', 'num', 'str'].includes(b.e.k)) st.push(V(expr));
          else st.push(evaluateNow(expr, instrs[idx + 1]?.op === 33));
          break;
        }
        throw new Error('symexec: unhandled op ' + ins.op + ' (' + (OPNAME[ins.op] || '?') + ')');
      }
    }
    } catch (error) {
      if (error.pc === undefined && Number.isInteger(ins.pos)) error.pc = ins.pos;
      if (error.opcode === undefined) error.opcode = ins.op;
      if (error.stackDepth === undefined && !String(error.stage || '').includes('opcode')) error.stackDepth = st.length;
      throw error;
    }
  }
  if (marks.length) throw new Error('symexec: ' + marks.length + ' unclosed MARK(s)');
  return { stmts, stack: st, cond };
}

function evalSub(sub, ctx) {
  // A logical operand is an independent expression; it must not inherit the
  // abstract stack seeds used for its enclosing CFG block.
  const r = execBlock(sub, ctx.stackIn ? { ...ctx, stackIn: [] } : ctx, true);
  if (r.stmts.length) throw new Error('symexec: and/or operand emitted a statement');
  if (r.stack.length !== 1) throw new Error('symexec: and/or operand left ' + r.stack.length + ' values');
  return r.stack[0];
}

module.exports = { isSafe, info, writesOf, overlaps, kexpr, kname, BIN, execBlock, evalSub };
