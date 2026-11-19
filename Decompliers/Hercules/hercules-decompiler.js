#!/usr/bin/env node
'use strict';
/*
 * Hercules Decompiler By Arena Devs
 * ---------------------------------------------------------------------------
 * يفك تشويش Hercules (VM بنمط __herc_pc / __herc_capture / __herc_close) ويرجّع كود Lua/Luau مقروء:
 *   - يزيل غلاف candidate_entry ويرجع دوال __herc_vm_* لأصلها (type / string.format / table.unpack ...)
 *   - يحوّل state-machine (__herc_pc) إلى if / while / for / repeat / break / return
 *   - يفك التقاط الـ upvalues (__herc_capture) إلى متغيرات عادية
 *   - يرجع concat (..) و استدعاءات متعددة القيم و for الرقمية و for العامة
 *   - يحذف فخاخ anti-tamper (Tamper Detected, hang loops) والكود الميت/الوهمي
 *   - يقسّم السجلات (Arena1..N) إلى متغيرات مؤقتة ويدمجها: obj:method(...) , {جداول} , أسماء مفهومة
 *
 * الاستعمال:  node hercules-decompiler.js input.lua [-o out.lua] [-r]
 */
const fs = require('fs');
const path = require('path');
const core = require('./lib/lua-core.js');
const { Parser } = core;
const K = core.internals;
const { walk, mapAst, allBlocks, analyze, simplify, inlinePass, hoistPass, cleanupPass, renamePass, makePrinter, MULTI, callName, containsBinding } = K;

const VERSION = '1.0.0';
const BRAND = 'Hercules Decompiler By Arena Devs';

/* ------------------------------------------------------------------ small helpers */
const N = (name) => ({ type: 'Name', name });
const S = (s) => ({ type: 'String', raw: JSON.stringify(s) });
const Mem = (o, n) => ({ type: 'Member', obj: typeof o === 'string' ? N(o) : o, name: n });
const isName = (e, n) => !!e && e.type === 'Name' && (n === undefined || e.name === n);
const isHerc = (n) => typeof n === 'string' && n.startsWith('__herc_');
const last = (a) => a[a.length - 1];
function clone(e) {
  if (!e || typeof e !== 'object') return e;
  if (Array.isArray(e)) return e.map(clone);
  const o = {};
  for (const k of Object.keys(e)) { if (k[0] === '_') continue; o[k] = clone(e[k]); }
  return o;
}
const MATH = new Set(['abs', 'ceil', 'floor', 'max', 'min', 'sqrt', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'log', 'log10', 'pow', 'fmod', 'modf', 'random', 'randomseed', 'huge', 'pi', 'deg', 'rad', 'sign', 'clamp', 'noise']);
const STR = new Set(['format', 'byte', 'char', 'sub', 'rep', 'len', 'lower', 'upper', 'find', 'gsub', 'gmatch', 'match', 'reverse', 'split']);
const TBL = new Set(['insert', 'remove', 'concat', 'sort', 'pack', 'move', 'clear', 'maxn']);
function helperExpr(p, opt) {
  const m = /^__herc_vm_(\w+)$/.exec(p);
  if (m) {
    const n = m[1];
    if (n === 'unpack') return Mem('table', 'unpack');
    if (MATH.has(n)) return Mem('math', n);
    if (STR.has(n)) return Mem('string', n);
    if (TBL.has(n)) return Mem('table', n);
    return N(n);
  }
  if (/^__herc_ambiguous_empty/.test(p)) return opt.empty === 'nil' ? { type: 'Nil' } : S('');
  return null;
}
function pure(e) {
  let ok = true;
  (function w(x) {
    if (!ok || !x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(w); return; }
    if (x.type === 'Func') return;
    if ((x.type === 'Call' || x.type === 'MethodCall') && !(x.type === 'MethodCall' && x.name === 'GetService' && isName(x.obj, 'game'))) { ok = false; return; }
    for (const k of Object.keys(x)) { if (k[0] === '_') continue; w(x[k]); }
  })(e);
  return ok;
}

/* ------------------------------------------------------------------ stage 1: entry wrapper */
function unwrapEntry(chunk, opt, notes) {
  for (const s of chunk.body) {
    let fn = null;
    if (s.type === 'LocalFunction' || s.type === 'Function') fn = s.func;
    else if (s.type === 'Local' && s.values.length === 1 && s.values[0].type === 'Func') fn = s.values[0];
    if (!fn || !fn.params.some((p) => isHerc(p.name))) continue;
    const ret = fn.body.find((x) => x.type === 'Return' && x.values.length === 1 && x.values[0].type === 'Func');
    if (!ret) continue;
    const F = ret.values[0];
    const map = new Map();
    for (const p of fn.params) { const e = helperExpr(p.name, opt); if (e) map.set(p.name, e); }
    mapAst(F, (n) => (n.type === 'Name' && map.has(n.name) ? clone(map.get(n.name)) : null));
    const amb = fn.params.find((p) => /ambiguous_empty/.test(p.name));
    if (amb) notes.push(`'${amb.name}' (unknown empty value) was replaced by ${opt.empty === 'nil' ? 'nil' : '""'} - this is a guess, check it`);
    notes.push(`entry wrapper removed, ${map.size} helper parameter(s) mapped to real functions`);
    let body = F.body;
    if (F.params.length) body = [{ type: 'Local', names: F.params.map((p) => ({ name: p.name, ty: null })), values: [{ type: 'Vararg' }] }].concat(body);
    return body;
  }
  return null;
}

/* ------------------------------------------------------------------ stage 2: Hercules idioms */
const isUnpack = (e) => e && e.type === 'Call' && ['table.unpack', 'unpack'].includes(callName(e.fn)) && isName(e.args[0], '__herc_values');
function matchConcat(s) {
  const b = s.body; if (b.length < 3) return null;
  const f = b[0], l = last(b);
  if (!(f.type === 'Local' && f.names.length === 1 && f.names[0].name === '__herc_concat' && f.values[0] && f.values[0].type === 'String')) return null;
  if (!(l.type === 'Assign' && l.targets.length === 1 && isName(l.values[0], '__herc_concat'))) return null;
  const parts = [];
  for (const m of b.slice(1, -1)) {
    if (!(m.type === 'Do' && m.body[0] && m.body[0].type === 'Local' && m.body[0].names[0].name === '__herc_value')) return null;
    parts.push(m.body[0].values[0]);
  }
  if (!parts.length) return null;
  let e = last(parts);
  for (let i = parts.length - 2; i >= 0; i--) e = { type: 'Binary', op: '..', l: parts[i], r: e };
  return { type: 'Assign', targets: l.targets, values: [e] };
}
function matchMulti(s) {
  const b = s.body, f = b[0];
  if (!(f && f.type === 'Local' && f.names.length === 1 && f.names[0].name === '__herc_values' && f.values.length === 1)) return null;
  const call = f.values[0];
  if (!(call.type === 'Call' && call.args.length === 1)) return null;
  const src = call.args[0], tail = last(b); let done = false;
  mapAst(tail, (n) => {
    const arr = (n.type === 'Call' || n.type === 'MethodCall') ? n.args : ((n.type === 'Return' || n.type === 'Assign' || n.type === 'Local') ? n.values : null);
    if (arr && arr.length && isUnpack(last(arr))) { arr[arr.length - 1] = src; done = true; }
    return null;
  });
  return done ? tail : null;
}
function matchNumPrep(s) {
  const b = s.body;
  if (!(b[0] && b[0].type === 'Local' && b[0].names.some((n) => n.name === '__herc_i'))) return null;
  return { type: 'HercNumPrep' };
}
function matchNumFor(s) {
  const b = s.body;
  if (!(b[0] && b[0].type === 'Local' && b[0].names[0].name === '__herc_step' && b.length >= 5)) return null;
  const iff = last(b);
  if (iff.type !== 'If' || !iff.elseBody) return null;
  const th = iff.clauses[0].body, pcT = last(th), pcE = last(iff.elseBody);
  const nl = b[1].values[0], lim = b[2].values[0], step = b[0].values[0];
  if (!(nl && nl.type === 'Binary' && isName(nl.l) && isName(lim) && isName(step))) return null;
  const a1 = th[0], a2 = th[1];
  if (!(a1 && a1.type === 'Assign' && a2 && a2.type === 'Assign' && pcT.type === 'Assign' && pcE.type === 'Assign')) return null;
  return { type: 'HercNumFor', idx: nl.l.name, limit: lim.name, step: step.name, var: a2.targets[0].name, body: Number(pcT.values[0].raw), exit: Number(pcE.values[0].raw) };
}
function foldIdioms(root) {
  for (const block of allBlocks(root)) {
    for (let i = 0; i < block.length; i++) {
      const s = block[i]; if (s.type !== 'Do') continue;
      const r = matchConcat(s) || matchMulti(s) || matchNumPrep(s) || matchNumFor(s);
      if (r) block[i] = r;
    }
  }
}

/* ------------------------------------------------------------------ stage 3: state machine -> structured code */
const neg = (c) => {
  if (c.type === 'Unary' && c.op === 'not') return c.e;
  if (c.type === 'Binary' && (c.op === '==' || c.op === '~=')) return { type: 'Binary', op: c.op === '==' ? '~=' : '==', l: c.l, r: c.r };
  return { type: 'Unary', op: 'not', e: c };
};
const isTerm = (l) => {
  const s = last(l); if (!s) return false;
  if (['Return', 'Break', 'Continue'].includes(s.type)) return true;
  if (s.type === 'If' && s.elseBody) return s.clauses.every((c) => isTerm(c.body)) && isTerm(s.elseBody);
  return false;
};
const ifS = (cond, body) => ({ type: 'If', clauses: [{ type: 'Clause', cond, body }], elseBody: null });
function mkIf(cond, th, el) {
  if (!th.length && !el.length) return [ifS(cond, [])];
  if (!th.length) return [ifS(neg(cond), el)];
  if (!el.length) return [ifS(cond, th)];
  if (isTerm(th) && isTerm(el)) return th.length <= el.length ? [ifS(cond, th), ...el] : [ifS(neg(cond), el), ...th];
  if (isTerm(th)) return [ifS(cond, th), ...el];
  if (isTerm(el)) return [ifS(neg(cond), el), ...th];
  return [{ type: 'If', clauses: [{ type: 'Clause', cond, body: th }], elseBody: el }];
}
function stripCont(list) {
  while (list.length && last(list).type === 'Continue') list.pop();
  const l = last(list);
  if (l && l.type === 'If') {
    l.clauses.forEach((c) => stripCont(c.body));
    if (l.elseBody) { stripCont(l.elseBody); if (!l.elseBody.length) l.elseBody = null; }
  }
}
function mkParser(pcName, nodes) {
  let sx = 0;
  const isJump = (s) => s.type === 'Assign' && s.targets.length === 1 && isName(s.targets[0], pcName) && s.values[0].type === 'Number';
  const jt = (s) => String(Number(s.values[0].raw));
  function branch(stmts) {
    if (stmts.length === 1 && isJump(stmts[0])) return jt(stmts[0]);
    const id = 'x' + (++sx); parse(id, stmts); return id;
  }
  function parse(id, stmts) {
    const body = stmts.slice(); const l = last(body); let term;
    if (!l) term = { type: 'exit' };
    else if (isJump(l)) { body.pop(); term = { type: 'jump', to: jt(l) }; }
    else if (l.type === 'Return') term = { type: 'ret' };
    else if (l.type === 'HercNumFor') { body.pop(); term = { type: 'numfor', nf: l, body: String(l.body), exit: String(l.exit) }; }
    else if (l.type === 'If' && l.clauses.length === 1 && l.elseBody) { body.pop(); term = { type: 'cond', cond: l.clauses[0].cond, thenTo: branch(l.clauses[0].body), elseTo: branch(l.elseBody) }; }
    else if (l.type === 'If') throw new Error('unsupported terminator shape');
    else term = { type: 'exit' };
    nodes.set(id, { id, stmts: body, term });
  }
  return { parse };
}
function rpoFrom(start, succ) {
  const seen = new Set([start]); const post = []; const st = [[start, 0, succ(start)]];
  while (st.length) {
    const top = st[st.length - 1];
    if (top[1] < top[2].length) { const s = top[2][top[1]++]; if (!seen.has(s)) { seen.add(s); st.push([s, 0, succ(s)]); } }
    else { post.push(top[0]); st.pop(); }
  }
  return post.reverse();
}
function computeDoms(rpo, preds, entry) {
  const index = new Map(rpo.map((n, i) => [n, i])); const idom = new Map([[entry, entry]]);
  const inter = (a, b) => { while (a !== b) { while (index.get(a) > index.get(b)) a = idom.get(a); while (index.get(b) > index.get(a)) b = idom.get(b); } return a; };
  let ch = true;
  while (ch) {
    ch = false;
    for (const n of rpo) {
      if (n === entry) continue;
      let nd = null;
      for (const p of preds.get(n) || []) { if (!index.has(p) || !idom.has(p)) continue; nd = nd === null ? p : inter(p, nd); }
      if (nd !== null && idom.get(n) !== nd) { idom.set(n, nd); ch = true; }
    }
  }
  return idom;
}

function structureNodes(nodes, entry) {
  if (!nodes.has(entry)) throw new Error('entry block missing');
  // anti-tamper "hang" traps: a block that jumps to itself
  for (const n of nodes.values()) if (n.term.type === 'jump' && n.term.to === n.id) n.trap = true;
  const exitNode = (id) => { nodes.set(id, { id, stmts: [], term: { type: 'exit' } }); return id; };
  let tx = 0;
  for (const n of [...nodes.values()]) {
    const t = n.term;
    const fix = (to) => { const x = nodes.get(to); if (!x) throw new Error('jump to unknown block ' + to); return x.trap ? exitNode('trap' + (++tx)) : to; };
    if (t.type === 'jump') { const x = nodes.get(t.to); if (!x) throw new Error('jump to unknown block ' + t.to); if (x.trap && !n.trap) n.term = { type: 'exit' }; }
    else if (t.type === 'cond') { t.thenTo = fix(t.thenTo); t.elseTo = fix(t.elseTo); }
    else if (t.type === 'numfor') { t.body = fix(t.body); t.exit = fix(t.exit); }
  }
  const succOf = (id) => { const t = nodes.get(id).term; return t.type === 'jump' ? [t.to] : t.type === 'cond' ? [t.thenTo, t.elseTo] : t.type === 'numfor' ? [t.body, t.exit] : []; };
  const rpo = rpoFrom(entry, succOf);
  const reach = new Set(rpo);
  const preds = new Map(rpo.map((n) => [n, []]));
  for (const n of rpo) for (const s of succOf(n)) preds.get(s).push(n);
  const idom = computeDoms(rpo, preds, entry);
  const dominates = (a, b) => { let x = b; for (;;) { if (x === a) return true; const p = idom.get(x); if (p === x || p === undefined) return false; x = p; } };
  // post dominators
  const terminals = rpo.filter((n) => succOf(n).length === 0);
  const rsucc = (x) => (x === 'EXIT' ? terminals : preds.get(x));
  const rrpo = rpoFrom('EXIT', rsucc);
  const rpreds = new Map(rrpo.map((n) => [n, n === 'EXIT' ? [] : (succOf(n).length ? succOf(n) : ['EXIT'])]));
  const ipdom = computeDoms(rrpo, rpreds, 'EXIT');
  // loops
  const rIndex = new Map(rpo.map((n, i) => [n, i]));
  const loops = new Map();
  for (const u of rpo) for (const h of succOf(u)) {
    if (rIndex.get(h) <= rIndex.get(u)) {
      if (!dominates(h, u)) throw new Error('irreducible control flow');
      if (!loops.has(h)) loops.set(h, { header: h, latches: [], body: new Set([h]) });
      loops.get(h).latches.push(u);
    }
  }
  for (const L of loops.values()) {
    const stack = [...L.latches];
    while (stack.length) { const x = stack.pop(); if (L.body.has(x)) continue; L.body.add(x); for (const p of preds.get(x)) stack.push(p); }
  }
  const chooseExit = (L) => {
    const e = ipdom.get(L.header);
    if (e && e !== 'EXIT' && reach.has(e) && !L.body.has(e)) return e;
    const outs = new Set();
    for (const n of L.body) for (const s of succOf(n)) if (!L.body.has(s)) outs.add(s);
    return outs.size === 1 ? [...outs][0] : null;
  };
  let guardCount = 0;

  function emitSeq(cur, ctx, skipHdr) {
    const out = [];
    while (cur !== null && cur !== undefined) {
      if (++guardCount > 200000) throw new Error('structuring did not converge');
      if (ctx.stops.has(cur)) break;
      const lp = ctx.loop;
      if (lp && !skipHdr && cur === lp.header) { out.push({ type: 'Continue' }); break; }
      if (lp && cur === lp.exit) { out.push({ type: 'Break' }); break; }
      for (const o of ctx.outer) if (cur === o.header || cur === o.exit) throw new Error('multi-level break/continue');
      if (loops.has(cur) && !(lp && lp.header === cur && skipHdr)) {
        const r = emitLoop(loops.get(cur), ctx, out);
        out.push(...r.stmts); cur = r.after; skipHdr = false; continue;
      }
      skipHdr = false;
      const node = nodes.get(cur);
      out.push(...node.stmts);
      const t = node.term;
      if (t.type === 'ret') break;
      if (t.type === 'exit') { out.push({ type: 'Return', values: [] }); break; }
      if (t.type === 'jump') { cur = t.to; continue; }
      if (t.type === 'cond') {
        let m = ipdom.get(cur); if (m === 'EXIT' || m === undefined || !reach.has(m)) m = null;
        if (m !== null && lp && (m === lp.header || m === lp.exit || !lp.body.has(m))) m = null;
        const sub = { stops: new Set(ctx.stops), loop: ctx.loop, outer: ctx.outer };
        if (m !== null) sub.stops.add(m);
        const th = emitSeq(t.thenTo, sub, false), el = emitSeq(t.elseTo, sub, false);
        out.push(...mkIf(t.cond, th, el));
        if (m === null) break;
        cur = m; continue;
      }
      throw new Error('unexpected terminator ' + t.type);
    }
    return out;
  }

  function emitLoop(L, ctx, out) {
    const H = nodes.get(L.header); const inBody = (x) => L.body.has(x);
    const mk = (E) => ({ stops: new Set(), loop: { header: L.header, exit: E, body: L.body }, outer: ctx.loop ? ctx.outer.concat([ctx.loop]) : ctx.outer });
    // numeric for
    if (H.term.type === 'numfor' && H.stmts.length === 0) {
      const nf = H.term.nf, E = H.term.exit;
      if (out.length && last(out).type === 'HercNumPrep') out.pop();
      const body = emitSeq(H.term.body, mk(E), false); stripCont(body);
      return { stmts: [{ type: 'NumFor', var: { name: nf.var, ty: null }, start: N(nf.idx), stop: N(nf.limit), step: N(nf.step), body }], after: E };
    }
    // generic for
    if (H.term.type === 'cond' && H.stmts.length === 1) {
      const a = H.stmts[0], c = H.term.cond;
      if (a.type === 'Assign' && a.targets.every((t) => t.type === 'Name') && a.values.length === 1 && a.values[0].type === 'Call' && isName(a.values[0].fn) &&
          a.values[0].args.length === 2 && a.values[0].args.every((x) => isName(x)) && c.type === 'Binary' && c.op === '~=' && isName(c.l, a.targets[0].name) && c.r.type === 'Nil' &&
          inBody(H.term.thenTo) && !inBody(H.term.elseTo)) {
        let bodyStart = H.term.thenTo; const T = nodes.get(bodyStart);
        const ctl = a.values[0].args[1].name;
        if (T.stmts.length === 1 && T.stmts[0].type === 'Assign' && isName(T.stmts[0].targets[0], ctl) && T.term.type === 'jump') bodyStart = T.term.to;
        const E = H.term.elseTo;
        const F = a.values[0].fn.name, St = a.values[0].args[0].name;
        let values = [N(F), N(St), N(ctl)];
        const pl = out.length ? last(out) : null;
        if (pl && pl.type === 'Assign' && pl.targets.length === 3 && pl.values.length === 1 && (pl.values[0].type === 'Call' || pl.values[0].type === 'MethodCall') &&
            isName(pl.targets[0], F) && isName(pl.targets[1], St) && isName(pl.targets[2], ctl)) { out.pop(); values = [pl.values[0]]; }
        const body = emitSeq(bodyStart, mk(E), false); stripCont(body);
        return { stmts: [{ type: 'GenFor', vars: a.targets.map((t) => ({ name: t.name, ty: null })), values, body }], after: E };
      }
    }
    // while cond do
    if (H.term.type === 'cond' && H.stmts.length === 0) {
      const t = H.term; let bodyBranch, exitBranch, cond;
      if (inBody(t.thenTo) && !inBody(t.elseTo)) { bodyBranch = t.thenTo; exitBranch = t.elseTo; cond = t.cond; }
      else if (!inBody(t.thenTo) && inBody(t.elseTo)) { bodyBranch = t.elseTo; exitBranch = t.thenTo; cond = neg(t.cond); }
      if (bodyBranch !== undefined) {
        const body = emitSeq(bodyBranch, mk(exitBranch), false); stripCont(body);
        return { stmts: [{ type: 'While', cond, body }], after: exitBranch };
      }
    }
    // generic: while true do ... end   (or repeat ... until)
    const E = chooseExit(L);
    const body = emitSeq(L.header, mk(E), true); stripCont(body);
    const l = last(body);
    if (l && l.type === 'If' && !l.elseBody && l.clauses.length === 1 && l.clauses[0].body.length === 1 && l.clauses[0].body[0].type === 'Break') {
      body.pop();
      return { stmts: [{ type: 'Repeat', body, cond: l.clauses[0].cond }], after: E };
    }
    return { stmts: [{ type: 'While', cond: { type: 'Bool', value: true }, body }], after: E };
  }
  return emitSeq(entry, { stops: new Set(), loop: null, outer: [] }, false);
}

/* anti-tamper prefix: everything up to the last "Tamper Detected" guard */
function hasTamperString(node) {
  let f = false;
  walk(node, (x) => { if (x.type === 'String' && /tamper detected/i.test(x.raw)) f = true; return !f; });
  return f;
}
function readsBeforeDef(list, regRe) {
  const defined = new Set(); let bad = false;
  const rd = (e) => {
    walk(e, (x) => {
      if (x.type === 'Func') {
        if (x.body.length === 1 && x.body[0].type === 'Return' && isName(x.body[0].values[0]) && regRe.test(x.body[0].values[0].name) && !defined.has(x.body[0].values[0].name)) bad = true;
        return false;
      }
      if (x.type === 'Name' && regRe.test(x.name) && !defined.has(x.name)) bad = true;
      return !bad;
    });
  };
  for (const s of list) {
    if (bad) break;
    if (s.type === 'Assign') { s.values.forEach(rd); s.targets.forEach((t) => { if (t.type === 'Name') defined.add(t.name); else rd(t); }); }
    else if (s.type === 'Local') { s.values.forEach(rd); s.names.forEach((n) => defined.add(n.name)); }
    else rd(s);
  }
  return bad;
}

function structureAll(chunk, opt, st) {
  const found = [];
  for (const block of allBlocks(chunk)) {
    for (const s of block) {
      if (s.type === 'While' && s.cond.type === 'Bool' && s.cond.value === true && s.body.length === 1 && s.body[0].type === 'If' &&
          s.body[0].clauses[0] && (() => { const c = s.body[0].clauses[0].cond; return c.type === 'Binary' && c.op === '==' && c.l.type === 'Name' && /^__herc_pc/.test(c.l.name) && c.r.type === 'Number'; })()) found.push({ block, stmt: s });
    }
  }
  let ok = 0, failed = 0;
  for (const d of found) {
    const iff = d.stmt.body[0]; const pcName = iff.clauses[0].cond.l.name;
    const idx = d.block.indexOf(d.stmt);
    try {
      let entry = null;
      for (let i = idx - 1; i >= 0; i--) {
        const s = d.block[i];
        if (s.type === 'Local') { const k = s.names.findIndex((n) => n.name === pcName); if (k >= 0 && s.values[k] && s.values[k].type === 'Number') { entry = String(Number(s.values[k].raw)); break; } }
      }
      if (entry === null) entry = String(Number(iff.clauses[0].cond.r.raw));
      const nodes = new Map(); const P = mkParser(pcName, nodes);
      for (const c of iff.clauses) P.parse(String(Number(c.cond.r.raw)), c.body);
      let gen = structureNodes(nodes, entry);
      if (!opt.keepTamper) {
        let p = -1; gen.forEach((s, i) => { if (hasTamperString(s)) p = i; });
        if (p >= 0) {
          const rest = gen.slice(p + 1);
          if (!readsBeforeDef(rest, st.regAny)) { gen = rest; st.tamper++; }
          else st.notes.push('anti-tamper block found but the real code depends on its registers, so it was kept');
        }
      }
      d.block.splice(idx, 1, ...gen);
      ok++;
    } catch (e) {
      failed++; st.warnings.push(`a state machine could not be structured (${e.message}); it was left as-is`);
    }
  }
  st.structured = ok; st.failedStruct = failed;
}

/* ------------------------------------------------------------------ stage 4: register renaming + capture unwrap */
function detectPrefixes(chunk, opt) {
  if (opt.prefix) return opt.prefix.split(',');
  const set = new Set();
  walk(chunk, (x) => {
    if (x.type === 'Local' && !x.values.length && x.names.length >= 3) {
      const ms = x.names.map((n) => /^([A-Za-z_]+?)(\d+)$/.exec(n.name));
      if (ms.every((m) => m && m[1] === ms[0][1])) set.add(ms[0][1]);
    }
    return true;
  });
  return [...set];
}
function uniqueRegisters(chunk, prefixes, st) {
  if (!prefixes.length) return;
  const re = new RegExp('^(' + prefixes.join('|') + ')\\d+$');
  const info = analyze(chunk);
  let c = 0;
  for (const b of info.bindings) {
    if (!re.test(b.name)) continue;
    const nn = 'v' + (++c);
    b.setName(nn); b.refs.forEach((r) => { r.name = nn; }); b.writes.forEach((w) => { w.name = nn; });
  }
  st.regs = c;
}
function unwrapCaptures(chunk, st) {
  mapAst(chunk, (n) => {
    if (!(n.type === 'Call' && n.fn.type === 'Paren' && n.fn.e.type === 'Func')) return null;
    const w = n.fn.e;
    if (!(w.params.length === 1 && /^__herc_up/.test(w.params[0].name) && w.body.length === 1 && w.body[0].type === 'Return' && w.body[0].values[0] && w.body[0].values[0].type === 'Func')) return null;
    const upName = w.params[0].name; const inner = w.body[0].values[0];
    const caps = new Map();
    const tbl = n.args[0];
    if (tbl && tbl.type === 'Table') {
      for (const f of tbl.fields) {
        if (f.kind === 'index' && f.key.type === 'Number' && f.value.type === 'Call' && isName(f.value.fn, '__herc_capture') && f.value.args[1] && f.value.args[1].type === 'Func') {
          const g = f.value.args[1].body[0];
          if (g && g.type === 'Return' && isName(g.values[0])) caps.set(Number(f.key.raw), g.values[0].name);
        }
      }
    }
    const isUp = (e) => e.type === 'Index' && isName(e.obj, upName) && e.key.type === 'Number';
    let bad = false;
    mapAst(inner, (x) => {
      if (x.type === 'Call' && x.fn.type === 'Member' && x.fn.name === 'get' && isUp(x.fn.obj) && !x.args.length) {
        const nm = caps.get(Number(x.fn.obj.key.raw)); if (nm === undefined) { bad = true; return null; } return N(nm);
      }
      return null;
    });
    for (const b of allBlocks(inner)) {
      for (let i = 0; i < b.length; i++) {
        const s = b[i];
        if (s.type === 'CallStat' && s.call.type === 'Call' && s.call.fn.type === 'Member' && s.call.fn.name === 'set' && isUp(s.call.fn.obj)) {
          const nm = caps.get(Number(s.call.fn.obj.key.raw)); if (nm === undefined) { bad = true; continue; }
          b[i] = { type: 'Assign', targets: [N(nm)], values: s.call.args.slice(0, 1) };
        }
      }
    }
    if (bad) { st.warnings.push('a closure capture could not be resolved'); return null; }
    st.captures++;
    return inner;
  });
}
function dropHelpers(chunk, keepRuntimeHelpers = false) {
  for (const block of allBlocks(chunk)) {
    for (let i = block.length - 1; i >= 0; i--) {
      const s = block[i];
      if (s.type === 'HercNumPrep' || s.type === 'HercNumFor' || (!keepRuntimeHelpers &&
          ((s.type === 'Local' && s.names.every((n) => isHerc(n.name))) || (s.type === 'LocalFunction' && isHerc(s.name)) ||
          (s.type === 'CallStat' && s.call.type === 'Call' && isName(s.call.fn) && isHerc(s.call.fn.name))))) block.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ stage 5: register versioning (split reused registers) */
function versionRegisters(chunk, st) {
  let changed = false;
  const funcs = [{ body: chunk.body, params: [] }];
  walk(chunk, (x) => { if (x.type === 'Func') funcs.push({ body: x.body, params: x.params }); return true; });
  for (const F of funcs) if (versionFunc(F, st)) changed = true;
  return changed;
}
function versionFunc(F, st) {
  const REG = /^v\d+$/;
  const regs = new Set();
  F.params.forEach((p) => { if (REG.test(p.name)) regs.add(p.name); });
  F.body.forEach((s) => { if (s.type === 'Local' && !s.values.length) s.names.forEach((n) => { if (REG.test(n.name)) regs.add(n.name); }); });
  if (!regs.size) return false;
  const occ = []; let seq = 0; const frames = []; const loops = []; const blockEnd = new Map(); const closureWritten = new Set(); const stmtEnd = new Map();
  const add = (o) => { o.seq = seq++; o.frames = frames.slice(); o.loops = loops.slice(); occ.push(o); };
  function ex(e) {
    if (!e) return;
    switch (e.type) {
      case 'Name': if (regs.has(e.name)) add({ name: e.name, role: 'read', node: e }); break;
      case 'Binary': ex(e.l); ex(e.r); break;
      case 'Unary': case 'Paren': ex(e.e); break;
      case 'Member': ex(e.obj); break;
      case 'Index': ex(e.obj); ex(e.key); break;
      case 'Call': ex(e.fn); e.args.forEach(ex); break;
      case 'MethodCall': ex(e.obj); e.args.forEach(ex); break;
      case 'IfExpr': ex(e.cond); ex(e.a); ex(e.b); break;
      case 'Table': e.fields.forEach((f) => { if (f.key) ex(f.key); ex(f.value); }); break;
      case 'Func': {
        const by = new Map();
        walk(e, (x) => {
          if (x.type === 'Name' && regs.has(x.name)) { if (!by.has(x.name)) by.set(x.name, []); by.get(x.name).push(x); }
          if (x.type === 'Assign') x.targets.forEach((t) => { if (t.type === 'Name' && regs.has(t.name)) closureWritten.add(t.name); });
          return true;
        });
        for (const [nm, nodes] of by) add({ name: nm, role: 'read', cap: true, nodes });
        break;
      }
      default: break;
    }
  }
  function blk(list) {
    list.forEach((s, idx) => { frames.push({ block: list, idx }); stmt(s); stmtEnd.set(s, seq); frames.pop(); });
    blockEnd.set(list, seq);
  }
  const loopOpen = (body) => { const L = { body, startSeq: seq, endSeq: 0 }; loops.push(L); return L; };
  const loopClose = (L) => { L.endSeq = seq; loops.pop(); };
  function stmt(s) {
    switch (s.type) {
      case 'Assign': {
        s.values.forEach(ex);
        const simple = s.targets.every((t) => t.type === 'Name');
        s.targets.forEach((t) => { if (t.type === 'Name') { if (regs.has(t.name)) add({ name: t.name, role: 'def', node: t, stmt: s, simple }); } else ex(t); });
        break;
      }
      case 'Local': s.values.forEach(ex); s.names.forEach((n) => { if (regs.has(n.name)) add({ name: n.name, role: s.values.length ? 'ldef' : 'decl' }); }); break;
      case 'CallStat': ex(s.call); break;
      case 'CompoundAssign': ex(s.value); if (s.target.type === 'Name' && regs.has(s.target.name)) add({ name: s.target.name, role: 'ldef' }); else ex(s.target); break;
      case 'If': for (const c of s.clauses) { ex(c.cond); blk(c.body); } if (s.elseBody) blk(s.elseBody); break;
      case 'While': { const L = loopOpen(s.body); ex(s.cond); blk(s.body); loopClose(L); break; }
      case 'Repeat': { const L = loopOpen(s.body); blk(s.body); ex(s.cond); loopClose(L); break; }
      case 'NumFor': ex(s.start); ex(s.stop); if (s.step) ex(s.step); { const L = loopOpen(s.body); blk(s.body); loopClose(L); } break;
      case 'GenFor': s.values.forEach(ex); { const L = loopOpen(s.body); blk(s.body); loopClose(L); } break;
      case 'Do': blk(s.body); break;
      case 'Return': s.values.forEach(ex); break;
      case 'LocalFunction': ex(s.func); break;
      case 'Function': ex(s.target); ex(s.func); break;
      default: break;
    }
  }
  blk(F.body);
  const lastOf = (o) => o.frames[o.frames.length - 1];
  // where control flow resumes after the block of occurrence o ends (sibling branches of an `if` are skipped)
  const resume = (o) => {
    const fr = o.frames; const S = fr[fr.length - 1].block;
    if (fr.length >= 2) { const pf = fr[fr.length - 2]; const ps = pf.block[pf.idx]; if (ps && ps.type === 'If' && stmtEnd.has(ps)) return stmtEnd.get(ps); }
    return blockEnd.get(S);
  };
  const decisions = new Map(); // def node -> {reads}
  for (const R of regs) {
    if (closureWritten.has(R)) continue;
    const list = occ.filter((o) => o.name === R);
    if (list.some((o) => o.role === 'ldef' || (o.role === 'def' && !o.simple))) continue;
    const defs = list.filter((o) => o.role === 'def');
    for (const D of defs) {
      const S = lastOf(D).block;
      const k = defs.find((d) => d.seq > D.seq && d.frames.length === D.frames.length && lastOf(d).block === S);
      const end = k ? k.seq : blockEnd.get(S);
      const nested = defs.filter((d) => d !== D && d !== k && d.seq > D.seq && d.seq < end);
      let skip = false; const excl = [];
      for (const d of nested) {
        const Sd = lastOf(d).block, sdEnd = blockEnd.get(Sd), rs = resume(d);
        if (Sd === S || list.some((o) => o.role !== 'def' && o.seq >= rs && o.seq < end)) { skip = true; break; }
        // a def inside a loop entered after D is carried to the next iteration: reads earlier in that loop would see it
        for (const Lp of d.loops) {
          if (D.loops.includes(Lp)) continue;
          if (list.some((o) => o.role !== 'def' && o.seq >= Lp.startSeq && o.seq < d.seq && o.seq < Lp.endSeq)) { skip = true; break; }
        }
        if (skip) break;
        excl.push([d.seq, sdEnd]);
      }
      if (skip) continue;
      const reads = list.filter((o) => o.role === 'read' && o.seq > D.seq && o.seq < end && !excl.some(([a, b]) => o.seq > a && o.seq < b));
      if (reads.some((o) => o.cap) && defs.some((d) => d.seq > D.seq)) continue;
      if (!k) {
        const later = list.find((o) => o.seq >= resume(D));
        if (later && !(later.role === 'def' && later.simple && D.frames.some((fr) => fr.block === lastOf(later).block))) continue;
      }
      let bad = false;
      for (const Lp of D.loops) {
        const fo = list.find((o) => o.seq >= Lp.startSeq && o.seq < Lp.endSeq);
        if (!fo || !(fo.role === 'def' && fo.simple && lastOf(fo).block === Lp.body)) { bad = true; break; }
      }
      if (bad) continue;
      decisions.set(D.node, { reads });
    }
  }
  let changed = false; const done = new Set();
  for (const [node, dec] of decisions) {
    const s = occ.find((o) => o.node === node).stmt;
    if (done.has(s)) continue;
    if (!s.targets.every((t) => t.type === 'Name' && decisions.has(t))) continue;
    if (new Set(s.targets.map((t) => t.name)).size !== s.targets.length) continue;
    done.add(s);
    const names = [];
    for (const t of s.targets) {
      const nn = 't' + (++st.tc); const d = decisions.get(t);
      names.push({ name: nn, ty: null });
      for (const r of d.reads) { if (r.cap) r.nodes.forEach((x) => { x.name = nn; }); else r.node.name = nn; }
    }
    s.type = 'Local'; s.names = names; delete s.targets;
    changed = true; st.versions++;
  }
  return changed;
}

/* ------------------------------------------------------------------ stage 6: cleanup passes */
function sameExpr(a, b) {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'Name': return a.name === b.name;
    case 'Member': return a.name === b.name && sameExpr(a.obj, b.obj);
    case 'String': case 'Number': return a.raw === b.raw;
    default: return false;
  }
}
const LIBS = new Set(['string', 'table', 'math', 'os', 'coroutine', 'debug', 'utf8', 'bit32', 'task', 'Instance', 'Vector3', 'Vector2', 'CFrame', 'Color3', 'UDim', 'UDim2', 'Enum', 'TweenInfo', 'Random']);
function methodFold(chunk) {
  let ch = false;
  mapAst(chunk, (n) => {
    if (n.type === 'Call' && n.fn.type === 'Member' && n.args.length >= 1 && (n.fn.obj.type === 'Name' || n.fn.obj.type === 'Member') && sameExpr(n.fn.obj, n.args[0])) {
      let root = n.fn.obj; while (root.type === 'Member') root = root.obj;
      if (root.type === 'Name' && LIBS.has(root.name)) return null;
      ch = true; return { type: 'MethodCall', obj: n.fn.obj, name: n.fn.name, args: n.args.slice(1) };
    }
    return null;
  });
  return ch;
}
function tableFold(chunk) {
  let ch = false;
  for (const block of allBlocks(chunk)) {
    for (let i = 0; i < block.length; i++) {
      const s = block[i];
      if (!(s.type === 'Local' && s.names.length === 1 && s.values.length === 1 && s.values[0].type === 'Table' && s._bs)) continue;
      const b = s._bs[0]; const tbl = s.values[0];
      while (i + 1 < block.length) {
        const a = block[i + 1];
        if (!(a.type === 'Assign' && a.targets.length === 1 && a.values.length === 1)) break;
        const t = a.targets[0];
        if (!((t.type === 'Member' || t.type === 'Index') && isName(t.obj) && t.obj._b === b)) break;
        if (containsBinding(a.values[0], b)) break;
        let f;
        if (t.type === 'Member') f = { kind: 'named', name: t.name, value: a.values[0] };
        else if (t.key.type === 'String' && /^(['"])[A-Za-z_]\w*\1$/.test(t.key.raw)) f = { kind: 'named', name: t.key.raw.slice(1, -1), value: a.values[0] };
        else if (t.key.type === 'Number' && /^\d+$/.test(t.key.raw) && Number(t.key.raw) === tbl.fields.filter((x) => x.kind === 'pos').length + 1 && tbl.fields.every((x) => x.kind === 'pos' || x.kind === 'named')) f = { kind: 'pos', value: a.values[0] };
        else if (t.key.type === 'String' || t.key.type === 'Number') f = { kind: 'index', key: t.key, value: a.values[0] };
        else break;
        tbl.fields.push(f); block.splice(i + 1, 1); ch = true;
      }
      tbl.fields.forEach((f, k) => { if (k === tbl.fields.length - 1) f.last = true; else delete f.last; });
    }
  }
  return ch;
}
function aliasPass(chunk) {
  const info = analyze(chunk); const subst = new Map(); const deadStmts = new Set(); const pending = new Set();
  const globalChain = (e) => { let d = 0; while (e.type === 'Member') { e = e.obj; d++; } return e.type === 'Name' && !e._b && d <= 2; };
  for (const b of info.bindings) {
    if (b.kind !== 'local' || !/^[vt]\d+$/.test(b.name)) continue;
    let E = null, def = null;
    if (b.decl.type === 'Local' && b.decl.values.length && b.decl.names.length === 1 && !b.writes.length) { E = b.decl.values[0]; def = b.decl; }
    else if (b.decl.type === 'Local' && !b.decl.values.length && b.writes.length === 1) {
      const w = b.writes[0];
      if (w._as && w._as.type === 'Assign' && w._as.targets.length === 1 && w._as.values.length === 1) { E = w._as.values[0]; def = w._as; }
    }
    if (!E || !b.refs.length) continue;
    let ok = false;
    switch (E.type) {
      case 'Number': case 'Bool': case 'Nil': ok = true; break;
      case 'String': ok = b.refs.length <= 1; break;
      case 'Name': ok = (!E._b) || (E._b !== b && E._b.writes.length === 0 && E._b.kind !== 'for'); break;
      case 'Member': ok = globalChain(E); break;
      default: break;
    }
    if (!ok) continue;
    let dep = false; walk(E, (x) => { if (x.type === 'Name' && x._b && pending.has(x._b)) dep = true; return true; });
    if (dep) continue;
    pending.add(b); deadStmts.add(def);
    for (const r of b.refs) subst.set(r, E);
  }
  if (!subst.size) return false;
  mapAst(chunk, (n) => (subst.has(n) ? clone(subst.get(n)) : null));
  for (const block of allBlocks(chunk)) for (let i = block.length - 1; i >= 0; i--) if (deadStmts.has(block[i])) block.splice(i, 1);
  return true;
}
function deadStore(chunk) {
  analyze(chunk); let ch = false;
  const dead = (b) => b && b.kind === 'local' && /^[vt]\d+$/.test(b.name) && b.refs.length === 0;
  for (const block of allBlocks(chunk)) {
    for (let i = block.length - 1; i >= 0; i--) {
      const s = block[i]; let vs = null;
      if (s.type === 'Assign' && s.targets.every((t) => t.type === 'Name' && dead(t._b))) vs = s.values;
      else if (s.type === 'Local' && s._bs && s.values.length && s._bs.every(dead)) vs = s.values;
      if (!vs) continue;
      if (vs.every(pure)) { block.splice(i, 1); ch = true; }
      else if (vs.length === 1 && (vs[0].type === 'Call' || vs[0].type === 'MethodCall')) { block[i] = { type: 'CallStat', call: vs[0] }; ch = true; }
    }
  }
  return ch;
}
function stripTail(body) {
  const l = last(body);
  if (l && l.type === 'If') {
    for (const c of l.clauses) { const t = last(c.body); if (t && t.type === 'Return' && !t.values.length) c.body.pop(); else stripTail(c.body); }
    if (l.elseBody) { const t = last(l.elseBody); if (t && t.type === 'Return' && !t.values.length) l.elseBody.pop(); else stripTail(l.elseBody); if (!l.elseBody.length) l.elseBody = null; }
  }
}
function tidy(chunk, opt) {
  stripTail(chunk.body);
  walk(chunk, (x) => { if (x.type === 'Func') stripTail(x.body); return true; });
  if (opt.simplifyParens) {
    mapAst(chunk, (n) => {
      if (n.type === 'Call' || n.type === 'MethodCall') n.args = n.args.map((a, i) => (a.type === 'Paren' && i === n.args.length - 1 && (a.e.type === 'Call' || a.e.type === 'MethodCall') ? a.e : a));
      return null;
    });
  }
  mapAst(chunk, (n) => {
    if (n.type === 'While' && n.cond.type === 'Bool' && n.cond.value === true && n.body.length > 1) {
      const f = n.body[0];
      if (f.type === 'If' && !f.elseBody && f.clauses.length === 1 && f.clauses[0].body.length === 1 && f.clauses[0].body[0].type === 'Break') { n.cond = neg(f.clauses[0].cond); n.body.shift(); }
    }
    if (n.type === 'Number' && !opt.keepFloats) { const m = /^(\d+)\.0+$/.exec(n.raw); if (m) return { type: 'Number', raw: m[1] }; }
    if (n.type === 'NumFor' && n.step && n.step.type === 'Number' && n.step.raw === '1') n.step = null;
    return null;
  });
}

/* ------------------------------------------------------------------ driver */
function decompile(src, opt = {}) {
  opt = Object.assign({ empty: 'string', rename: true, keepTamper: false, keepFloats: false, indent: '  ' }, opt);
  const st = { notes: [], warnings: [], tamper: 0, structured: 0, failedStruct: 0, captures: 0, versions: 0, tc: 0, regs: 0, regAny: /^$/ };
  src = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const chunk = new Parser(src).parseChunk();
  const hasEntry = chunk.body.some(s => {
    const f = (s.type === 'LocalFunction' || s.type === 'Function') ? s.func :
      (s.type === 'Local' && s.values.length === 1 && s.values[0].type === 'Func' ? s.values[0] : null);
    return f && f.params.some(p => isHerc(p.name));
  });
  const body = opt.keepEntry ? null : unwrapEntry(chunk, opt, st.notes);
  if (body) chunk.body = body;
  else if (opt.keepEntry && hasEntry) st.notes.push('entry factory and unknown helper bindings retained; input remains an unverified candidate');
  else if (opt.keepEntry) st.notes.push('no original entry factory in this input; missing information cannot be restored');
  else st.notes.push('no candidate_entry wrapper found, the file was processed as it is');
  foldIdioms(chunk);
  const prefixes = detectPrefixes(chunk, opt);
  st.regAny = prefixes.length ? new RegExp('^(' + prefixes.join('|') + ')\\d+$') : /^$/;
  structureAll(chunk, opt, st);
  uniqueRegisters(chunk, prefixes, st);
  unwrapCaptures(chunk, st);
  let leftover = false;
  walk(chunk, (x) => { if (x.type === 'Name' && /^__herc_pc/.test(x.name)) leftover = true; return !leftover; });
  if (!leftover) dropHelpers(chunk, opt.keepEntry);
  tidy(chunk, opt); simplify(chunk, {});
  for (let it = 0; it < 60; it++) {
    let ch = false;
    if (versionRegisters(chunk, st)) ch = true;
    if (!opt.keepEntry && aliasPass(chunk)) ch = true;
    analyze(chunk); if (inlinePass(chunk, { inlineAll: false })) ch = true;
    analyze(chunk); if (tableFold(chunk)) ch = true;
    analyze(chunk); if (!opt.keepEntry && methodFold(chunk)) ch = true;
    if (deadStore(chunk)) ch = true;
    analyze(chunk); if (hoistPass(chunk)) ch = true;
    analyze(chunk); if (cleanupPass(chunk)) ch = true;
    simplify(chunk, {});
    if (!ch) break;
  }
  tidy(chunk, opt); simplify(chunk, {}); simplify(chunk, {});
  if (opt.rename) renamePass(chunk, st.notes);
  // warnings
  const info = analyze(chunk);
  for (const [name, nodes] of info.globals) if (/^[vpt]\d+$/.test(name) || isHerc(name)) st.warnings.push(`'${name}' is used (line ${nodes[0].line || '?'}) but never defined`);
  let maxLocals = 0; for (const b of allBlocks(chunk)) maxLocals = Math.max(maxLocals, b.filter((s) => s.type === 'Local').length);
  if (maxLocals > 180) st.warnings.push('a block has more than 180 locals; Lua allows only 200 per function');
  const printer = makePrinter({ indent: opt.indent });
  let code = printer.block(chunk.body, 0) + '\n';
  const head = ['-- ' + BRAND, '-- Restored from a Hercules-obfuscated script (v' + VERSION + ')'];
  if (st.tamper) head.push('-- anti-tamper prelude removed');
  st.notes.forEach((n) => head.push('--   * ' + n));
  st.warnings.forEach((w) => head.push('--   ! ' + w));
  code = head.join('\n') + '\n\n' + code;
  let valid = true, err = '';
  try { new Parser(code).parseChunk(); } catch (e) { valid = false; err = e.message; }
  return { code, st, valid, err };
}

/* ------------------------------------------------------------------ CLI */
const HELP = `${BRAND}  v${VERSION}
Usage: node hercules-decompiler.js <file|dir> [more files] [options]

  -o, --out <file|dir>   output file or directory (default: <name>.restored.lua)
  -r, --report           print a short report
      --keep-tamper      keep the anti-tamper prelude
      --prefix <names>   register name prefix(es), comma separated (default: auto-detect, e.g. Arena)
      --empty <nil|str>  value used for __herc_ambiguous_empty (default: "")
      --no-rename        keep generated names (v1, t5 ...)
      --keep-floats      keep 2.0 instead of 2
      --simplify-parens  turn f((g())) into f(g())  (cosmetic; changes behaviour only if g returns several values)
      --indent <n|tab>   indentation (default 2)
  -h, --help
`;
function main(argv) {
  const opt = {}; const inputs = []; let out = null, report = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { process.stdout.write(HELP); return 0; }
    else if (a === '-o' || a === '--out') out = argv[++i];
    else if (a === '-r' || a === '--report') report = true;
    else if (a === '--keep-tamper') opt.keepTamper = true;
    else if (a === '--prefix') opt.prefix = argv[++i];
    else if (a === '--empty') opt.empty = argv[++i] === 'nil' ? 'nil' : 'string';
    else if (a === '--no-rename') opt.rename = false;
    else if (a === '--keep-floats') opt.keepFloats = true;
    else if (a === '--simplify-parens') opt.simplifyParens = true;
    else if (a === '--indent') { const v = argv[++i]; opt.indent = v === 'tab' ? '\t' : ' '.repeat(Math.max(1, parseInt(v, 10) || 2)); }
    else inputs.push(a);
  }
  if (!inputs.length) { process.stdout.write(HELP); return 1; }
  const files = [];
  for (const inp of inputs) {
    if (!fs.existsSync(inp)) { console.error('Not found: ' + inp); return 2; }
    if (fs.statSync(inp).isDirectory()) fs.readdirSync(inp).filter((f) => /\.(lua|luau|txt)$/i.test(f) && !/restored/.test(f)).forEach((f) => files.push(path.join(inp, f)));
    else files.push(inp);
  }
  let status = 0;
  for (const f of files) {
    let res;
    try { res = decompile(fs.readFileSync(f, 'utf8'), opt); }
    catch (e) { console.error(`[${f}] failed: ${e.message}`); status = 3; continue; }
    let dest;
    if (out && files.length === 1 && !(fs.existsSync(out) && fs.statSync(out).isDirectory())) dest = out;
    else { const dir = out || path.dirname(f); fs.mkdirSync(dir, { recursive: true }); dest = path.join(dir, path.basename(f).replace(/\.(lua|luau|txt)$/i, '') + '.restored.lua'); }
    fs.writeFileSync(dest, res.code);
    console.error(`[${f}] -> ${dest}   ${res.valid ? 'OK (output re-parsed)' : 'WARNING: output failed re-parse: ' + res.err}`);
    if (report) {
      const s = res.st;
      console.error(`  state machines structured: ${s.structured} (failed ${s.failedStruct}) | captures unwrapped: ${s.captures} | registers split: ${s.versions} | anti-tamper removed: ${s.tamper ? 'yes' : 'no'}`);
      s.notes.forEach((n) => console.error('  - ' + n));
      s.warnings.forEach((w) => console.error('  ! ' + w));
    }
    if (!res.valid) status = 2;
  }
  return status;
}
if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { decompile, VERSION };
