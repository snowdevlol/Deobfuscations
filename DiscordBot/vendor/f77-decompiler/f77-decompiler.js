#!/usr/bin/env node
'use strict';
/*
 * 77Fuscator Decompiler  (v2)  -  restores register-style Lua produced by a 77Fuscator dump
 *
 *   FULL CREDITS: Arena Deobfuscations
 *
 *  - decrypts the XOR string table (StringTransform + __f77_shared_string) and folds Data[n]
 *  - removes the bit-xor shim, StringTransform, the Data table and anti-tamper "hang" traps
 *  - structures gotos (break / return / and-or merges / dead code) so the output is valid Luau
 *  - splits reused registers (Register12 ...) into single-use temporaries and inlines them
 *  - recovers obj:method() calls, readable names, tidy declarations, re-indents everything
 *
 *  Needs clyde-decompiler.js (same folder) for the shared cleanup engine.
 */
const fs = require('fs');
const path = require('path');
const core = require('./clyde-decompiler.js');
const { prep, applyEdits, lineStartOf, lineEndOf, needsWrap, hasCalls, mapCode, isField } = core.lib;

const VERSION = '2.0.0';
const TOOL_CREDIT = '-- Restored with f77-decompiler | Full credits: Arena Deobfuscations';

/* ------------------------------------------------------------------ Lua string helpers (byte strings) */
function decodeLuaString(raw) {
  if (raw[0] === '[') { const m = /^\[(=*)\[\n?/.exec(raw); const close = raw.lastIndexOf(']' + m[1] + ']'); return raw.slice(m[0].length, close); }
  const body = raw.slice(1, raw.length - 1); let o = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== '\\') { o += c; continue; }
    const d = body[++i];
    switch (d) {
      case 'n': o += '\n'; break; case 't': o += '\t'; break; case 'r': o += '\r'; break; case 'a': o += '\x07'; break;
      case 'b': o += '\b'; break; case 'f': o += '\f'; break; case 'v': o += '\v'; break; case '\\': o += '\\'; break;
      case '"': o += '"'; break; case "'": o += "'"; break; case '\n': o += '\n'; break;
      case 'x': o += String.fromCharCode(parseInt(body.substr(i + 1, 2), 16)); i += 2; break;
      case 'z': while (/\s/.test(body[i + 1] || '')) i++; break;
      default:
        if (/\d/.test(d)) { let num = d; while (num.length < 3 && /\d/.test(body[i + 1] || '')) num += body[++i]; o += String.fromCharCode(parseInt(num, 10) & 255); }
        else o += d;
    }
  }
  return o;
}
function isUtf8(s) { try { new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(s, 'latin1')); return true; } catch (e) { return false; } }
function luaQuote(s) {
  const utf = isUtf8(s); let o = '"';
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (ch === '"') o += '\\"'; else if (ch === '\\') o += '\\\\'; else if (c === 10) o += '\\n'; else if (c === 13) o += '\\r'; else if (c === 9) o += '\\t';
    else if (c < 32 || c === 127 || (c > 127 && !utf)) o += '\\' + String(c).padStart(3, '0'); else o += ch;
  }
  return o + '"';
}
function f77Decrypt(key, enc, mod) {
  let out = '';
  for (let i = 0; i < enc.length; i++) out += String.fromCharCode(enc.charCodeAt(i) ^ key.charCodeAt(i % mod));
  return out;
}

/* ------------------------------------------------------------------ parser (AST with token ranges) */
function parseLua(sig) {
  let p = 0; const n = sig.length; const funcs = [];
  const isK = v => p < n && sig[p].t === 'kw' && sig[p].v === v;
  const isO = v => p < n && sig[p].t === 'op' && sig[p].v === v;
  const fail = m => { throw new Error('parse error near line ' + (sig[p] ? sig[p].line : '?') + ': ' + m); };
  const eatK = v => { if (!isK(v)) fail('expected ' + v); return p++; };
  const eatO = v => { if (!isO(v)) fail('expected ' + v); return p++; };
  const name = () => { if (p >= n || sig[p].t !== 'name') fail('expected name'); return p++; };
  const BLOCK_END = new Set(['end', 'else', 'elseif', 'until']);
  const BINPRI = { or: [1, 1], and: [2, 2], '<': [3, 3], '>': [3, 3], '<=': [3, 3], '>=': [3, 3], '~=': [3, 3], '==': [3, 3], '..': [9, 8], '+': [10, 10], '-': [10, 10], '*': [11, 11], '/': [11, 11], '%': [11, 11], '//': [11, 11], '^': [14, 13] };

  function block() {
    const stmts = [], s = p;
    for (; ;) {
      if (p >= n || (sig[p].t === 'kw' && BLOCK_END.has(sig[p].v))) break;
      if (isO(';')) { p++; continue; }
      const st = statement(); stmts.push(st);
      if (st.k === 'Return') break;
    }
    return { stmts, s, e: p - 1 };
  }
  function funcBody(ftok) {
    eatO('('); const params = []; let vararg = false;
    if (!isO(')')) for (; ;) { if (isO('...')) { p++; vararg = true; break; } params.push(name()); if (isO(',')) { p++; continue; } break; }
    eatO(')'); const body = block(); eatK('end');
    const f = { k: 'FuncExpr', s: ftok, e: p - 1, params, vararg, body }; funcs.push(f); return f;
  }
  function statement() {
    const s = p, t = sig[p];
    if (t.t === 'kw') {
      switch (t.v) {
        case 'if': {
          p++; const clauses = []; let cond = expr(); eatK('then'); let body = block(); clauses.push({ cond, body }); let els = null;
          for (; ;) {
            if (isK('elseif')) { p++; cond = expr(); eatK('then'); body = block(); clauses.push({ cond, body }); }
            else if (isK('else')) { p++; els = block(); } else break;
          }
          eatK('end'); return { k: 'If', s, e: p - 1, clauses, els };
        }
        case 'while': { p++; const cond = expr(); eatK('do'); const body = block(); eatK('end'); return { k: 'While', s, e: p - 1, cond, body }; }
        case 'do': { p++; const body = block(); eatK('end'); return { k: 'Do', s, e: p - 1, body }; }
        case 'for': {
          p++; const v1 = name();
          if (isO('=')) { p++; const a = expr(); eatO(','); const b = expr(); let c = null; if (isO(',')) { p++; c = expr(); } eatK('do'); const body = block(); eatK('end'); return { k: 'NumFor', s, e: p - 1, vars: [v1], a, b, c, body }; }
          const vars = [v1]; while (isO(',')) { p++; vars.push(name()); } eatK('in'); const exprs = exprList(); eatK('do'); const body = block(); eatK('end');
          return { k: 'GenFor', s, e: p - 1, vars, exprs, body };
        }
        case 'repeat': { p++; const body = block(); eatK('until'); const cond = expr(); return { k: 'Repeat', s, e: p - 1, body, cond }; }
        case 'function': {
          p++; const nm = [name()]; while (isO('.')) { p++; nm.push(name()); } let method = false; if (isO(':')) { p++; nm.push(name()); method = true; }
          const f = funcBody(s); return { k: 'Function', s, e: p - 1, names: nm, method, func: f };
        }
        case 'local': {
          p++;
          if (isK('function')) { const ft = p; p++; const nm = name(); const f = funcBody(ft); return { k: 'LocalFunction', s, e: p - 1, nameTok: nm, func: f }; }
          const names = [name()]; while (isO(',')) { p++; names.push(name()); }
          let exprs = []; if (isO('=')) { p++; exprs = exprList(); }
          return { k: 'Local', s, e: p - 1, names, exprs };
        }
        case 'return': {
          p++; let exprs = [];
          if (p < n && !(sig[p].t === 'kw' && BLOCK_END.has(sig[p].v)) && !isO(';')) exprs = exprList();
          if (isO(';')) p++; return { k: 'Return', s, e: p - 1, exprs };
        }
        case 'break': p++; return { k: 'Break', s, e: p - 1 };
        case 'goto': { p++; const nm = name(); return { k: 'Goto', s, e: p - 1, nameTok: nm }; }
        default: break;
      }
    }
    if (isO('::')) { p++; const nm = name(); eatO('::'); return { k: 'Label', s, e: p - 1, nameTok: nm }; }
    const e1 = suffixed();
    if (isO('=') || isO(',')) { const targets = [e1]; while (isO(',')) { p++; targets.push(suffixed()); } eatO('='); const exprs = exprList(); return { k: 'Assign', s, e: p - 1, targets, exprs }; }
    if (e1.k !== 'Call') fail('expression statement must be a call');
    return { k: 'Call', s, e: p - 1, expr: e1 };
  }
  function exprList() { const l = [expr()]; while (isO(',')) { p++; l.push(expr()); } return l; }
  function expr(limit = 0) {
    let left; const s = p;
    if (isK('not') || isO('-') || isO('#') || isO('~')) { p++; const operand = expr(12); left = { k: 'Un', s, e: p - 1, operand }; }
    else left = simple();
    for (; ;) {
      const t = sig[p]; if (!t) break;
      const key = (t.t === 'op' || t.t === 'kw') ? t.v : null; const pr = key && BINPRI[key];
      if (!pr || pr[0] <= limit) break;
      p++; const right = expr(pr[1]); left = { k: 'Bin', s, e: p - 1, op: key, left, right };
    }
    return left;
  }
  function simple() {
    const t = sig[p], s = p;
    if (t.t === 'num' || t.t === 'str') { p++; return { k: 'Lit', s, e: s }; }
    if (t.t === 'kw' && (t.v === 'nil' || t.v === 'true' || t.v === 'false')) { p++; return { k: 'Lit', s, e: s }; }
    if (isO('...')) { p++; return { k: 'Vararg', s, e: s }; }
    if (isO('{')) return table();
    if (isK('function')) { p++; return funcBody(s); }
    return suffixed();
  }
  function table() {
    const s = p; eatO('{'); const items = [];
    while (!isO('}')) {
      if (isO('[')) { p++; const k = expr(); eatO(']'); eatO('='); items.push({ key: k, val: expr() }); }
      else if (sig[p].t === 'name' && sig[p + 1] && sig[p + 1].t === 'op' && sig[p + 1].v === '=') { const kt = p; p += 2; items.push({ keyTok: kt, val: expr() }); }
      else items.push({ val: expr() });
      if (isO(',') || isO(';')) p++; else break;
    }
    eatO('}'); return { k: 'Table', s, e: p - 1, items };
  }
  function callArgs() {
    if (isO('(')) { p++; let a = []; if (!isO(')')) a = exprList(); eatO(')'); return a; }
    if (isO('{')) return [table()];
    const s = p++; return [{ k: 'Lit', s, e: s }];
  }
  function suffixed() {
    const s = p; let e;
    if (sig[p] && sig[p].t === 'name') { e = { k: 'Name', s, e: p, tok: p }; p++; }
    else if (isO('(')) { p++; const inner = expr(); eatO(')'); e = { k: 'Paren', s, e: p - 1, inner }; }
    else fail('unexpected symbol');
    for (; ;) {
      if (isO('.')) { p++; const nm = name(); e = { k: 'Index', s, e: p - 1, obj: e, nameTok: nm }; }
      else if (isO('[')) { p++; const k = expr(); eatO(']'); e = { k: 'Index', s, e: p - 1, obj: e, key: k }; }
      else if (isO(':')) { p++; const nm = name(); const args = callArgs(); e = { k: 'Call', s, e: p - 1, fn: e, method: nm, args }; }
      else if (isO('(') || isO('{') || (sig[p] && sig[p].t === 'str')) { const args = callArgs(); e = { k: 'Call', s, e: p - 1, fn: e, args }; }
      else break;
    }
    return e;
  }
  const body = block();
  if (p < n) fail('unexpected token ' + sig[p].v);
  return { body, funcs };
}

/* ------------------------------------------------------------------ analysis (occurrences, frames, loops, gotos) */
function analyzeFunc(F, sig) {
  const occ = [], gotos = [], labels = [], loops = []; let seq = 0, closure = 0;
  const addOcc = (tok, role, frames, extra) => occ.push(Object.assign({ tok, name: sig[tok].v, role, seq: seq++, frames: frames.slice(), loops: loops.slice(), closure: closure > 0 }, extra || {}));
  function ex(e, frames) {
    if (!e) return;
    switch (e.k) {
      case 'Name': addOcc(e.tok, 'read', frames); break;
      case 'Index': ex(e.obj, frames); if (e.key) ex(e.key, frames); break;
      case 'Call': ex(e.fn, frames); e.args.forEach(a => ex(a, frames)); break;
      case 'Bin': ex(e.left, frames); ex(e.right, frames); break;
      case 'Un': ex(e.operand, frames); break;
      case 'Paren': ex(e.inner, frames); break;
      case 'Table': e.items.forEach(it => { if (it.key) ex(it.key, frames); ex(it.val, frames); }); break;
      case 'FuncExpr': closure++; blk(e.body, []); closure--; break;
      default: break;
    }
  }
  function blk(b, frames) {
    b.seqStart = seq;
    b.stmts.forEach((st, idx) => { frames.push({ block: b, idx, st }); st.seqStart = seq; stmt(st, frames); st.seqEnd = seq; frames.pop(); });
    b.seqEnd = seq;
  }
  function loopOpen(st, body) { const L = { st, body, startSeq: seq, endSeq: 0 }; loops.push(L); return L; }
  function loopClose(L) { L.endSeq = seq; loops.pop(); }
  function stmt(st, frames) {
    switch (st.k) {
      case 'Assign': {
        st.exprs.forEach(e => ex(e, frames));
        const simple = st.targets.length === 1 && st.exprs.length === 1;
        st.targets.forEach(t => { if (t.k === 'Name') addOcc(t.tok, 'def', frames, { simple, stmt: st }); else ex(t, frames); });
        break;
      }
      case 'Local': st.exprs.forEach(e => ex(e, frames)); st.names.forEach(t => addOcc(t, st.exprs.length ? 'def' : 'decl', frames, { simple: false, stmt: st })); break;
      case 'LocalFunction': addOcc(st.nameTok, 'def', frames, { simple: false, stmt: st }); ex(st.func, frames); break;
      case 'Function': if (st.names.length === 1) addOcc(st.s + 1, 'def', frames, { simple: false, stmt: st }); ex(st.func, frames); break;
      case 'Call': ex(st.expr, frames); break;
      case 'If': st.clauses.forEach(c => { ex(c.cond, frames); blk(c.body, frames); }); if (st.els) blk(st.els, frames); break;
      case 'While': { const L = loopOpen(st, st.body); ex(st.cond, frames); blk(st.body, frames); loopClose(L); break; }
      case 'Repeat': { const L = loopOpen(st, st.body); blk(st.body, frames); ex(st.cond, frames); loopClose(L); break; }
      case 'NumFor': { ex(st.a, frames); ex(st.b, frames); if (st.c) ex(st.c, frames); const L = loopOpen(st, st.body); st.vars.forEach(t => addOcc(t, 'def', frames, { simple: false, stmt: st })); blk(st.body, frames); loopClose(L); break; }
      case 'GenFor': { st.exprs.forEach(e => ex(e, frames)); const L = loopOpen(st, st.body); st.vars.forEach(t => addOcc(t, 'def', frames, { simple: false, stmt: st })); blk(st.body, frames); loopClose(L); break; }
      case 'Do': blk(st.body, frames); break;
      case 'Return': st.exprs.forEach(e => ex(e, frames)); break;
      case 'Goto': if (!closure) gotos.push({ st, label: sig[st.nameTok].v, frames: frames.slice() }); break;
      case 'Label': if (!closure) labels.push({ st, label: sig[st.nameTok].v, frames: frames.slice() }); break;
      default: break;
    }
  }
  blk(F.body, []);
  return { occ, gotos, labels };
}

/* ------------------------------------------------------------------ edit helpers */
function delEdit(src, sig, a, b) {
  const s = sig[a].s, e = sig[b].e, ls = lineStartOf(src, s), le = lineEndOf(src, e);
  if (!src.slice(ls, s).trim() && !src.slice(e, le).trim()) return { s: ls, e: le, text: '' };
  return { s, e, text: '' };
}
const stmtDel = (src, sig, st) => delEdit(src, sig, st.s, st.e);
const txt = (src, sig, a, b) => src.slice(sig[a].s, sig[b].e);
function walkBlocks(b, fn) {
  fn(b);
  for (const st of b.stmts) {
    if (st.k === 'If') { st.clauses.forEach(c => walkBlocks(c.body, fn)); if (st.els) walkBlocks(st.els, fn); }
    else if (st.body && st.k !== 'Function' && st.k !== 'LocalFunction') walkBlocks(st.body, fn);
  }
}
const isLoop = st => st.k === 'While' || st.k === 'Repeat' || st.k === 'NumFor' || st.k === 'GenFor';
const nameOf = (sig, e) => (e && e.k === 'Name' ? sig[e.tok].v : null);

/* ------------------------------------------------------------------ 1. prologue: decrypt strings, drop shim */
function stripPrologue(src, opts, rep) {
  const { sig } = prep(src); let ast;
  try { ast = parseLua(sig); } catch (e) { rep.warnings.push('Prologue skipped (parse error): ' + e.message); return { src, data: new Map() }; }
  const st = ast.body.stmts, keyName = opts.keyName || '__f77_shared_string';
  let di = -1;
  for (let i = 0; i < st.length; i++) if (st[i].k === 'Assign' && st[i].targets.length === 1 && nameOf(sig, st[i].targets[0]) === 'Data' && st[i].exprs[0].k === 'Table' && !st[i].exprs[0].items.length) { di = i; break; }
  if (di < 0) { rep.warnings.push('No "Data = {}" table found - strings were not decrypted (is this a 77Fuscator dump?)'); return { src, data: new Map() }; }
  let key = null, declIdx = -1;
  for (let j = 0; j < di; j++) {
    const s = st[j];
    if (s.k === 'Local' && s.names.length === 1 && sig[s.names[0]].v === keyName && s.exprs[0] && s.exprs[0].k === 'Lit') key = decodeLuaString(sig[s.exprs[0].s].v);
    if (s.k === 'Local' && !s.exprs.length && s.names.some(t => sig[t].v === 'Data')) declIdx = j;
  }
  if (key === null) rep.warnings.push('Shared key "' + keyName + '" not found; decrypted strings may be wrong');
  const env = new Map(); env.set(keyName, { t: 'str', v: key || '' }); env.set('StringTransform', { t: 'fn' });
  const data = new Map();
  const val = e => {
    if (e.k === 'Lit') { const t = sig[e.s]; if (t.t === 'str') return { t: 'str', v: decodeLuaString(t.v) }; if (t.t === 'num') return { t: 'num', v: Number(t.v) }; return null; }
    if (e.k === 'Name') return env.get(sig[e.tok].v) || null;
    return null;
  };
  let i = di + 1;
  for (; i < st.length; i++) {
    const s = st[i];
    if (!(s.k === 'Assign' && s.targets.length === 1 && s.exprs.length === 1)) break;
    const tg = s.targets[0], e = s.exprs[0];
    if (tg.k === 'Name') {
      const nm = sig[tg.tok].v;
      if (e.k === 'Call' && e.fn.k === 'Name' && !e.method && e.args.length === 3) {
        const f = env.get(sig[e.fn.tok].v);
        if (f && f.t === 'fn') {
          const a = e.args.map(val);
          if (a[0] && a[0].t === 'str' && a[1] && a[1].t === 'str' && a[2] && a[2].t === 'num') { env.set(nm, { t: 'str', v: f77Decrypt(a[0].v, a[1].v, a[2].v) }); rep.decrypted++; continue; }
        }
        break;
      }
      const v = val(e); if (v) { env.set(nm, v); continue; } break;
    }
    if (tg.k === 'Index' && nameOf(sig, tg.obj) === 'Data' && tg.key && tg.key.k === 'Lit' && e.k === 'Name') {
      const v = env.get(sig[e.tok].v); if (v && v.t === 'str') { data.set(Number(sig[tg.key.s].v), v.v); continue; } break;
    }
    break;
  }
  let decl = '';
  if (declIdx >= 0) {
    const keep = st[declIdx].names.map(t => sig[t].v).filter(x => !['Data', 'StringTransform', 'bitwiseCombiner'].includes(x));
    if (keep.length) decl = 'local ' + keep.join(', ') + '\n';
  }
  const rest = i < st.length ? src.slice(sig[st[i].s].s) : '';
  rep.stripped = i;
  return { src: decl + rest, data };
}

/* ------------------------------------------------------------------ 2. goto structuring */
function isTrap(sig, st) {
  if (st.k !== 'Repeat' || st.body.stmts.length !== 1) return false;
  const a = st.body.stmts[0];
  return a.k === 'Assign' && a.targets.length === 1 && a.exprs.length === 1 && a.targets[0].k === 'Name' && a.exprs[0].k === 'Lit' && sig[a.exprs[0].s].v === 'false' &&
    st.cond.k === 'Name' && sig[st.cond.tok].v === sig[a.targets[0].tok].v;
}
const condPure = (e) => { let ok = true; (function w(x) { if (!x || !ok) return; if (x.k === 'Call' || x.k === 'FuncExpr') { ok = false; return; } ['obj', 'key', 'left', 'right', 'operand', 'inner'].forEach(k => x[k] && w(x[k])); })(e); return ok; };

function collectFns(ast) { return [{ body: ast.body, top: true }, ...ast.funcs]; }

function gotoRound(src, opts, rep) {
  const { sig } = prep(src); let ast;
  try { ast = parseLua(sig); } catch (e) { rep.warnings.push('Goto pass skipped (parse error): ' + e.message); return src; }
  const fns = collectFns(ast).map(F => ({ F, an: analyzeFunc(F, sig) }));
  const T = (a, b) => txt(src, sig, a, b);

  // ---- group 1: anti-tamper traps
  if (!opts.keepTraps) {
    const edits = [];
    for (const { F, an } of fns) {
      walkBlocks(F.body, B => {
        B.stmts.forEach((st, m) => {
          if (st.k === 'Label' && m > 0 && isTrap(sig, B.stmts[m - 1])) {
            const L = sig[st.nameTok].v, gs = an.gotos.filter(g => g.label === L), idxs = new Set();
            let ok = true;
            for (const g of gs) { const f = g.frames.find(fr => fr.block === B); if (!f || f.idx >= m - 1) ok = false; else idxs.add(f.idx); }
            if (!ok) return;
            idxs.forEach(ix => edits.push(stmtDel(src, sig, B.stmts[ix])));
            edits.push(stmtDel(src, sig, B.stmts[m - 1]), stmtDel(src, sig, st)); rep.traps++;
          } else if (isTrap(sig, st) && !(B.stmts[m + 1] && B.stmts[m + 1].k === 'Label')) { edits.push(stmtDel(src, sig, st)); rep.traps++; }
          else if (st.k === 'If' && st.clauses.length === 1 && !st.els && st.clauses[0].body.stmts.length && st.clauses[0].body.stmts.every(s => isTrap(sig, s)) && condPure(st.clauses[0].cond)) { edits.push(stmtDel(src, sig, st)); rep.traps++; }
        });
      });
    }
    if (edits.length) return applyEdits(src, edits);
  }

  // ---- group 2: unreachable code / unused labels
  {
    const edits = []; let dead = 0;
    for (const { F, an } of fns) {
      const live = new Set();
      const dce = (b, reach) => {
        let r = reach;
        for (const st of b.stmts) {
          if (st.k === 'Label') { r = r || live.has(sig[st.nameTok].v); continue; }
          if (!r) { edits.push(stmtDel(src, sig, st)); dead++; continue; }
          switch (st.k) {
            case 'Goto': live.add(sig[st.nameTok].v); r = false; break;
            case 'Return': case 'Break': r = false; break;
            case 'If': { let all = !!st.els; for (const c of st.clauses) all = dce(c.body, true) && all ? true : (all && false); if (st.els) { const re = dce(st.els, true); all = all || false; if (!re && st.clauses.every(c => !c.body.reachEnd)) r = false; } break; }
            case 'Do': r = dce(st.body, true); break;
            default: if (st.body) dce(st.body, true); break;
          }
        }
        b.reachEnd = r; return r;
      };
      dce(F.body, true);
      const refd = new Set(an.gotos.map(g => g.label));
      for (const lb of an.labels) if (!refd.has(lb.label)) edits.push(stmtDel(src, sig, lb.st));
    }
    // 'If' end-reachability is conservative: never mark following code dead because of an If
    if (edits.length) { rep.dead += dead; return applyEdits(src, edits); }
  }

  // ---- group 3: loop-exit gotos -> break, end-of-function gotos -> return
  {
    const edits = [];
    for (const { F, an } of fns) {
      walkBlocks(F.body, B => {
        B.stmts.forEach((st, k) => {
          if (isLoop(st) && B.stmts[k + 1] && B.stmts[k + 1].k === 'Label') {
            const L = sig[B.stmts[k + 1].nameTok].v;
            for (const g of an.gotos) {
              if (g.label !== L) continue;
              const fi = g.frames.findIndex(fr => fr.st === st); if (fi < 0) continue;
              if (g.frames.slice(fi + 1).some(fr => isLoop(fr.st))) continue;
              edits.push({ s: sig[g.st.s].s, e: sig[g.st.e].e, text: 'break' }); rep.gotos++;
            }
          }
        });
      });
      const top = F.body.stmts; let endIdx = top.length; while (endIdx > 0 && top[endIdx - 1].k === 'Label') endIdx--;
      for (let q = endIdx; q < top.length; q++) {
        const L = sig[top[q].nameTok].v;
        for (const g of an.gotos) {
          if (g.label !== L) continue;
          const last = g.frames[g.frames.length - 1];
          const isLast = last.idx === last.block.stmts.length - 1;
          edits.push({ s: sig[g.st.s].s, e: sig[g.st.e].e, text: isLast ? 'return' : 'do return end' }); rep.gotos++;
        }
      }
    }
    if (edits.length) return applyEdits(src, edits);
  }

  // ---- group 4: value merges  (R = a and b or c)
  {
    const edits = [];
    for (const { F, an } of fns) {
      const used = new Set();
      walkBlocks(F.body, B => {
        B.stmts.forEach((st, m) => {
          if (st.k !== 'Label' || used.has(st)) return;
          const e = tryMerge(src, sig, an, B, m); if (e) { edits.push(e); used.add(st); rep.merges++; }
        });
      });
    }
    if (edits.length) return applyEdits(src, edits);
  }

  // ---- group 5: one-shot loops  while true do ... break end
  {
    const edits = [];
    for (const { F } of fns) {
      walkBlocks(F.body, B => {
        for (const st of B.stmts) {
          if (st.k !== 'While' || !(st.cond.k === 'Lit' && ['true'].includes(sig[st.cond.s].v) || (st.cond.k === 'Lit' && /^["'\d]/.test(sig[st.cond.s].v)))) continue;
          const body = st.body.stmts; if (!body.length) continue;
          const last = body[body.length - 1];
          const breaks = [];
          const scan = b => b.stmts.forEach(s => { if (s.k === 'Break') breaks.push({ s, top: b === st.body }); else if (s.k === 'If') { s.clauses.forEach(c => scan(c.body)); if (s.els) scan(s.els); } else if (s.k === 'Do') scan(s.body); });
          scan(st.body);
          const header = { a: st.s, b: st.cond.e + 1 };
          if (last.k === 'Return' && !breaks.length) { edits.push({ s: sig[header.a].s, e: sig[header.b].e, text: 'do' }); rep.loops++; continue; }
          if (last.k !== 'Break') continue;
          const ifBreaks = body.filter(s => s.k === 'If' && s.clauses.length === 1 && !s.els && s.clauses[0].body.stmts.length === 1 && s.clauses[0].body.stmts[0].k === 'Break');
          if (breaks.length !== ifBreaks.length + 1) continue;
          edits.push(delEdit(src, sig, last.s, last.e));
          if (!ifBreaks.length) { edits.push({ s: sig[header.a].s, e: sig[header.b].e, text: 'do' }); rep.loops++; continue; }
          edits.push(delEdit(src, sig, header.a, header.b));
          for (const ib of ifBreaks) {
            const c = ib.clauses[0].cond, ct = T(c.s, c.e);
            const atomic = c.k === 'Name' || c.k === 'Index' || c.k === 'Call';
            edits.push({ s: sig[ib.s].s, e: sig[ib.e].e, text: 'if not ' + (atomic ? ct : '(' + ct + ')') + ' then' });
          }
          if (ifBreaks.length > 1) edits.push({ s: sig[st.e].s, e: sig[st.e].e, text: Array(ifBreaks.length).fill('end').join('\n') });
          rep.loops++;
        }
      });
    }
    if (edits.length) return applyEdits(src, edits);
  }

  // ---- group 6: do return end (last in block) -> return
  {
    const edits = [];
    for (const { F } of fns) walkBlocks(F.body, B => {
      const l = B.stmts[B.stmts.length - 1];
      if (l && l.k === 'Do' && l.body.stmts.length === 1 && l.body.stmts[0].k === 'Return' && !l.body.stmts[0].exprs.length) edits.push({ s: sig[l.s].s, e: sig[l.e].e, text: 'return' });
    });
    if (edits.length) return applyEdits(src, edits);
  }
  return src;
}

function tryMerge(src, sig, an, B, m) {
  const label = B.stmts[m], L = sig[label.nameTok].v;
  const gs = an.gotos.filter(g => g.label === L);
  if (!gs.length) return null;
  const T = (a, b) => txt(src, sig, a, b);
  const isJump = s => s.k === 'If' && s.clauses.length === 1 && !s.els && s.clauses[0].body.stmts.length === 1 && s.clauses[0].body.stmts[0].k === 'Goto' &&
    sig[s.clauses[0].body.stmts[0].nameTok].v === L && s.clauses[0].cond.k === 'Name';
  const simpleAssign = s => s.k === 'Assign' && s.targets.length === 1 && s.exprs.length === 1 && s.targets[0].k === 'Name';
  // destination register
  let R = null; let jumps = 0;
  const findJ = b => b.stmts.forEach(s => { if (isJump(s)) { const r = sig[s.clauses[0].cond.tok].v; if (R === null) R = r; else if (R !== r) R = false; jumps++; } else if (s.k === 'If') { s.clauses.forEach(c => findJ(c.body)); } });
  // accept check for region statements
  const acceptable = s => {
    if (simpleAssign(s)) return true;
    if (isJump(s)) return true;
    if (s.k === 'If' && s.clauses.length === 1 && !s.els) return s.clauses[0].body.stmts.every(acceptable);
    return false;
  };
  let a = m; while (a > 0 && acceptable(B.stmts[a - 1])) a--;
  if (a === m) return null;
  const region = B.stmts.slice(a, m);
  region.forEach(s => { if (s.k === 'If') findJ({ stmts: [s] }); else if (isJump(s)) findJ({ stmts: [s] }); });
  if (!R || jumps !== gs.length) return null;
  // trim head defs that nobody consumes
  const readsName = (s, nm) => { let f = false; (function w(x) { if (!x || f) return; if (x.k === 'Name' && sig[x.tok].v === nm) f = true; ['obj', 'key', 'left', 'right', 'operand', 'inner', 'fn'].forEach(k => x[k] && w(x[k])); (x.args || []).forEach(w); })(s); return f; };
  const consumes = (s, nm) => {
    if (simpleAssign(s)) return readsName(s.exprs[0], nm);
    if (isJump(s)) return sig[s.clauses[0].cond.tok].v === nm;
    if (s.k === 'If') return readsName(s.clauses[0].cond, nm);
    return false;
  };
  let start = 0;
  while (start < region.length - 1 && simpleAssign(region[start]) && sig[region[start].targets[0].tok].v === R && !consumes(region[start + 1], R)) start++;
  const reg = region.slice(start);
  if (!reg.length) return null;

  // symbolic evaluation
  const UNDEF = { undef: true };
  const assigned = new Set(); let abort = false;
  const uses = new Map();
  const subst = (e, state) => {
    const names = []; (function w(x) {
      if (!x) return; if (x.k === 'FuncExpr') { abort = true; return; }
      if (x.k === 'Name') names.push(x);
      ['obj', 'key', 'left', 'right', 'operand', 'inner', 'fn'].forEach(k => x[k] && w(x[k])); (x.args || []).forEach(w); (x.items || []).forEach(it => { if (it.key) w(it.key); w(it.val); });
    })(e);
    names.sort((p, q) => p.tok - q.tok);
    let out = '', pos = sig[e.s].s;
    for (const nd of names) {
      const nm = sig[nd.tok].v; if (!state.has(nm)) continue;
      const v = state.get(nm); if (v === UNDEF) { abort = true; return ''; }
      uses.set(nm, (uses.get(nm) || 0) + 1);
      out += src.slice(pos, sig[nd.tok].s) + ((nd === e) || !needsWrap(v) ? v : '(' + v + ')'); pos = sig[nd.tok].e;
    }
    return out + src.slice(pos, sig[e.e].e);
  };
  const wrapAnd = x => (/(^|[^\w])or([^\w]|$)/.test(x) && hasTopOr(x) ? '(' + x + ')' : x);
  const hasTopOr = x => { const { sig: s2, A } = prep(x); for (let j = 0; j < s2.length; j++) { const t = s2[j]; if ((t.t === 'op' && '([{'.includes(t.v) && A.match[j] > j) || (t.t === 'kw' && ['function', 'if', 'for', 'while', 'repeat', 'do'].includes(t.v) && A.match[j] > j)) { j = A.match[j]; continue; } if (t.t === 'kw' && t.v === 'or') return true; } return false; };
  const state = new Map(); const alts = [];
  const run = (stmts, st) => {
    for (const s of stmts) {
      if (abort) return;
      if (simpleAssign(s)) { const nm = sig[s.targets[0].tok].v; const v = subst(s.exprs[0], st); if (abort) return; st.set(nm, v); assigned.add(nm); continue; }
      if (isJump(s)) { const cur = st.has(R) ? st.get(R) : R; if (cur === UNDEF) { abort = true; return; } alts.push(cur); st.set(R, UNDEF); continue; }
      if (s.k === 'If') {
        const c = s.clauses[0].cond; const self = c.k === 'Name' && sig[c.tok].v === R;
        const G = self ? (st.has(R) ? st.get(R) : R) : subst(c, st);
        if (G === UNDEF || abort) { abort = true; return; }
        const sub = new Map(st); const body = s.clauses[0].body.stmts;
        const lastJ = body.length && isJump(body[body.length - 1]);
        const pre = lastJ ? body.slice(0, -1) : body;
        if (pre.some(x => !simpleAssign(x))) { abort = true; return; }
        run(pre, sub); if (abort) return;
        const J = sub.get(R); if (J === undefined || J === UNDEF) { abort = true; return; }
        for (const nm of assigned) if (nm !== R && sub.get(nm) !== st.get(nm)) st.set(nm, UNDEF);
        if (lastJ) { alts.push(wrapAnd(G) + ' and ' + wrapAnd(J)); st.set(R, UNDEF); }
        else if (self) st.set(R, wrapAnd(G) + ' and ' + wrapAnd(J));
        else { abort = true; return; }
        continue;
      }
      abort = true; return;
    }
  };
  run(reg, state); if (abort) return null;
  const fall = state.get(R);
  const parts = alts.slice(); if (fall !== undefined && fall !== UNDEF) parts.push(fall);
  if (!parts.length) return null;
  for (const [nm, c] of uses) if (nm !== R && c > 1 && hasCalls(prep(state.get(nm) && typeof state.get(nm) === 'string' ? state.get(nm) : '').sig, 0, 1e9)) return null;
  // temporaries written in the region must be dead afterwards
  const fnOcc = an.occ;
  const regionEndSeq = label.seqEnd;
  for (const nm of assigned) {
    if (nm === R) continue;
    const later = fnOcc.filter(o => o.name === nm && o.seq >= regionEndSeq);
    if (fnOcc.some(o => o.name === nm && o.closure)) return null;
    if (!later.length) continue;
    const f = later[0];
    const okKill = f.role === 'def' && f.simple && f.frames.some(fr => fr.block === f.frames[f.frames.length - 1].block && B.stmts && (fr.block === B || an.labels.length >= 0 && B === fr.block));
    const ancestor = f.role === 'def' && f.simple && gsAncestor(f, an, B);
    if (!okKill && !ancestor) return null;
  }
  const first = reg[0];
  const final = parts.map(x => (hasTopOr(x) ? '(' + x + ')' : x)).join(' or ');
  return { s: sig[first.s].s, e: sig[label.e].e, text: R + ' = ' + (parts.length === 1 ? parts[0] : final) };
}
function gsAncestor(f, an, B) {
  // the next occurrence is an unconditional redefinition when its block is B or an ancestor of B
  const lastBlock = f.frames[f.frames.length - 1].block;
  if (lastBlock === B) return true;
  for (const lb of an.labels) { if (lb.frames.some(fr => fr.block === lastBlock)) return true; }
  return B.s !== undefined && lastBlock.s <= B.s && lastBlock.e >= B.e;
}

function gotoPass(src, opts, rep) {
  for (let i = 0; i < 80; i++) { const next = gotoRound(src, opts, rep); if (next === src) break; src = next; }
  return src;
}

// A few 77Fuscator builds place their final labels after the main loop. The
// generic structurer deliberately refuses ambiguous gotos, but two terminal
// forms are unambiguous and common: a jump to an infinite anti-tamper loop and
// a jump to EOF (successful exit). Rewrite only those exact forms so the final
// source is valid Luau without guessing at arbitrary control flow.
function repairTerminalGotos(src, rep) {
  const labelRe = /^\s*::([A-Za-z_]\w*)::\s*$/gm;
  const labels = [...src.matchAll(labelRe)].map(m => ({ name: m[1], at: m.index ?? 0 }));
  for (const { name } of labels) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refs = (src.match(new RegExp(`\\bgoto\\s+${escaped}\\b`, 'g')) || []).length;
    if (refs !== 1) continue;
    const terminalLoop = new RegExp(`(^[ \\t]*)::${escaped}::[ \\t]*\\n(?:[ \\t]*\\n)*([ \\t]*)while true do[ \\t]*\\n\\2end[ \\t]*(?:\\n|$)`, 'm');
    if (terminalLoop.test(src)) {
      src = src.replace(new RegExp(`^([ \\t]*)goto ${escaped}[ \\t]*$`, 'm'), '$1while true do\n$1end');
      src = src.replace(terminalLoop, '');
      rep.gotos++;
      continue;
    }
    const atEof = new RegExp(`\\n[ \\t]*::${escaped}::[ \\t]*(?:\\n[ \\t]*)*$`, 'm');
    if (atEof.test(src)) {
      src = src.replace(new RegExp(`^([ \\t]*)goto ${escaped}[ \\t]*$`, 'm'), '$1return');
      src = src.replace(atEof, '\n');
      rep.gotos++;
    }
  }
  return src;
}

/* ------------------------------------------------------------------ 3. register splitting */
function maxTemp(src) { let m = 0; src.replace(/\bt(\d+)\b/g, (x, d) => { m = Math.max(m, +d); return x; }); return m; }

function versionPass(src, rep) {
  const { sig } = prep(src); let ast;
  try { ast = parseLua(sig); } catch (e) { rep.warnings.push('Register splitting skipped (parse error): ' + e.message); return src; }
  const edits = []; let counter = maxTemp(src) + 1;
  for (const F of collectFns(ast)) {
    const an = analyzeFunc(F, sig);
    // Gotos make only the crossed region unsafe. The old implementation
    // skipped the entire function whenever it found one label, which left all
    // VM registers unsplit in otherwise linear prologues. That caused values
    // such as URL/HTTP method to be propagated from the last register write.
    // Keep the control-flow regions intact, but still split independent ranges.
    const controlBarriers = [...an.gotos, ...an.labels]
      .map(x => x.st?.seqStart)
      .filter(x => Number.isInteger(x));
    const regs = new Set(an.occ.filter(o => !o.closure && (o.role === 'decl' || o.role === 'def') && /^v\d+$/.test(o.name) && o.stmt && o.stmt.k === 'Local').map(o => o.name));
    const by = new Map();
    for (const o of an.occ) if (regs.has(o.name)) { if (!by.has(o.name)) by.set(o.name, []); by.get(o.name).push(o); }
    for (const [R, list] of by) {
      if (list.some(o => o.closure)) continue;
      // A register may be reused as a named function after its last value
      // (for example Register29 = "UICorner" followed by function Register29()).
      // That function declaration is a separate binding event. Treating it as
      // a non-simple value definition disables splitting for the whole register
      // and later cleanup can incorrectly propagate the last value everywhere.
      const defs = list.filter(o => o.role === 'def' &&
        !(o.stmt && (o.stmt.k === 'Function' || o.stmt.k === 'LocalFunction')));
      if (defs.some(d => !d.simple)) continue;
      for (const D of defs) {
        const fr = D.frames[D.frames.length - 1], S = fr.block;
        const k = defs.find(d => d.seq > D.seq && d.frames.length === D.frames.length && d.frames[d.frames.length - 1].block === S);
        const endSeq = k ? k.seq : S.seqEnd;
        if (defs.some(d => d !== D && d !== k && d.seq > D.seq && d.seq < endSeq)) continue;
        // Do not rename a version whose live range crosses a control-flow
        // target. Earlier versions in the same function remain eligible.
        if (controlBarriers.some(b => b > D.seq && b < endSeq)) continue;
        if (!k) {
          const later = list.filter(o => o.seq >= S.seqEnd);
          if (later.length) {
            const f = later[0];
            const ok = f.role === 'def' && f.simple && D.frames.some(x => x.block === f.frames[f.frames.length - 1].block);
            if (!ok) continue;
          }
        }
        let bad = false;
        for (const Lp of D.loops) {
          const fo = list.find(o => o.seq >= Lp.startSeq && o.seq < Lp.endSeq);
          if (!fo || !(fo.role === 'def' && fo.simple && fo.frames[fo.frames.length - 1].block === Lp.body)) { bad = true; break; }
        }
        if (bad) continue;
        const T = 't' + counter++;
        edits.push({ s: sig[D.tok].s, e: sig[D.tok].e, text: 'local ' + T });
        for (const o of list) if (o.role === 'read' && o.seq > D.seq && o.seq < endSeq) edits.push({ s: sig[o.tok].s, e: sig[o.tok].e, text: T });
        rep.versions++;
      }
    }
  }
  return applyEdits(src, edits);
}

/* ------------------------------------------------------------------ 4. hooks run inside the shared engine */
function foldData(src, data, rep) {
  if (!data.size) return src;
  const { sig, A } = prep(src); const edits = [];
  for (let i = 0; i < sig.length - 3; i++) {
    if (sig[i].t === 'name' && sig[i].v === 'Data' && !isField(sig, i) && sig[i + 1].v === '[' && sig[i + 2].t === 'num' && sig[i + 3].v === ']') {
      const n = Number(sig[i + 2].v);
      if (data.has(n)) { edits.push({ s: sig[i].s, e: sig[i + 3].e, text: luaQuote(data.get(n)) }); rep.folded++; }
    }
  }
  return applyEdits(src, edits);
}
function methodCalls(src, rep) {
  const { sig } = prep(src); const edits = [];
  for (let c = 3; c < sig.length; c++) {
    if (!(sig[c].t === 'op' && sig[c].v === '(' && sig[c - 1].t === 'name' && sig[c - 2].t === 'op' && sig[c - 2].v === '.')) continue;
    let o = c - 3; if (sig[o].t !== 'name') continue;
    while (o >= 2 && sig[o - 1].v === '.' && sig[o - 2].t === 'name') o -= 2;
    if (o > 0 && sig[o - 1].t === 'op' && (sig[o - 1].v === '.' || sig[o - 1].v === ':')) continue;
    const len = c - 3 - o + 1; let ok = true;
    for (let q = 0; q < len; q++) if (!sig[c + 1 + q] || sig[c + 1 + q].v !== sig[o + q].v) { ok = false; break; }
    if (!ok) continue;
    const after = sig[c + 1 + len]; if (!after || !(after.v === ',' || after.v === ')')) continue;
    edits.push({ s: sig[c - 2].s, e: sig[c - 2].e, text: ':' });
    edits.push({ s: sig[c + 1].s, e: after.v === ',' ? sig[c + 1 + len].e : sig[c + len].e, text: '' });
    rep.methods++;
  }
  return applyEdits(src, edits);
}

// Remove compiler-generated arrays when they only carry immutable literals.
// Mutable tables, computed values, and reassigned names are left untouched.
function inlineStaticArrayTables(src, rep) {
  const literal = value => /^(?:nil|true|false|-?(?:\d+(?:\.\d*)?|\.\d+)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')$/.test(value.trim());
  let lines = src.split('\n');
  for (let pass = 0; pass < 32; pass++) {
    const constants = new Map();
    for (const line of lines) {
      const constant = line.match(/^\s*local\s+([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/);
      if (constant && literal(constant[2])) constants.set(constant[1], constant[2].trim());
    }
    let changed = false;
    for (let i = 0; i < lines.length; i++) {
      const decl = lines[i].match(/^(\s*)local\s+([A-Za-z_]\w*)\s*=\s*\{\s*\}\s*$/);
      if (!decl) continue;
      const name = decl[2], entries = [], remove = new Set([i]);
      const stores = [];
      const baseIndent = decl[1].length;
      for (let k = i + 1; k < lines.length; k++) {
        const row = lines[k].match(new RegExp(`^(\\s*)${name}\\[(\\d+)\\]\\s*=\\s*(.+?)\\s*$`));
        if (!row || row[1].length !== baseIndent) continue;
        const value = row[3].trim();
        const resolved = literal(value) ? value : (constants.get(value) || (/^[A-Za-z_]\w*$/.test(value) ? value : null));
        if (Number(row[2]) !== entries.length + 1 || !resolved) break;
        entries.push(resolved); stores.push(k); remove.add(k);
      }
      if (!entries.length) continue;
      const lastStore = stores[stores.length - 1];
      const storeSet = new Set(stores);
      const prelude = lines.slice(i + 1, lastStore)
        .filter((_, offset) => !storeSet.has(i + 1 + offset)).join('\n');
      if (new RegExp(`\\b${name}\\b`).test(prelude)) continue;
      let scopeEnd = lines.length;
      for (let k = lastStore + 1; k < lines.length; k++) {
        const shadow = lines[k].match(/^(\s*)local\s+([A-Za-z_]\w*)\s*=\s*\{/);
        if (shadow && shadow[2] === name && shadow[1].length > baseIndent) { scopeEnd = k; break; }
      }
      const body = lines.slice(lastStore + 1, scopeEnd).join('\n');
      if (new RegExp(`\\b${name}\\s*=|\\b${name}\\s*\\[\\s*[^0-9]`).test(body)
        || new RegExp(`\\b${name}\\s*\\.`).test(body)) continue;
      const ctor = `{ ${entries.join(', ')} }`;
      let rewritten = body.replace(new RegExp(`\\b${name}\\[(\\d+)\\]`, 'g'), (all, n) => {
        const index = Number(n) - 1;
        return index >= 0 && index < entries.length ? entries[index] : all;
      });
      rewritten = rewritten.replace(new RegExp(`\\b${name}\\b`, 'g'), ctor);
      const keptPrelude = lines.slice(i, lastStore + 1).filter((_, index) => !remove.has(i + index));
      lines = [...lines.slice(0, i), ...keptPrelude, ...rewritten.split('\n'), ...lines.slice(scopeEnd)];
      rep.staticTables = (rep.staticTables || 0) + 1;
      changed = true;
      break;
    }
    if (!changed) break;
  }
  return lines.join('\n');
}
/* ------------------------------------------------------------------ driver */
function renameRegisters(src) {
  return mapCode(src, c => c
    .replace(/(?<![\w.:])Register(\d+)\b/g, 'v$1')
    .replace(/(?<![\w.:])Argument(\d*)\b/g, (m, d) => 'p' + (d || '1'))
    .replace(/(?<![\w.:])Number(\d*)\b/g, (m, d) => 'v' + (1000 + parseInt(d || '1', 10)))
    .replace(/(?<![\w.:])Index(\d*)\b/g, (m, d) => 'v' + (2000 + parseInt(d || '1', 10))));
}
function extractHeader(src) {
  const head = [];
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (t === '') { if (head.length) continue; else continue; }
    if (t.startsWith('--') && !/Possible XOR/.test(t)) { head.push(t); continue; }
    break;
  }
  return head;
}

function f77(input, opts = {}) {
  const t0 = Date.now();
  const rep = { warnings: [], decrypted: 0, folded: 0, traps: 0, dead: 0, gotos: 0, merges: 0, loops: 0, versions: 0, methods: 0, staticTables: 0, skippedFns: 0, stripped: 0 };
  let src = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const header = extractHeader(src);
  if (!header.some(h => /Arena Deobfuscations/i.test(h))) header.unshift('-- By Arena Deobfuscations');
  src = src.replace(/^[ \t]*--[ \t]*Possible XOR.*\n?/gm, '');
  src = renameRegisters(src);
  const pro = stripPrologue(src, opts, rep); src = pro.src;
  src = gotoPass(src, opts, rep);
  src = repairTerminalGotos(src, rep);
  const left = (src.match(/\bgoto\s+\w+/g) || []).length;
  if (left) rep.warnings.push(left + ' goto statement(s) could not be structured and were left as-is (not valid in Luau)');
  src = versionPass(src, rep);
  const res = core.decompile(src, Object.assign({}, opts, {
    keepVm: true,
    hooks: { mid: (s) => methodCalls(foldData(s, pro.data, rep), rep) },
  }));
  const hdr = [...header.filter((h, i, a) => a.indexOf(h) === i), TOOL_CREDIT].join('\n');
  const code = hdr + '\n\n' + inlineStaticArrayTables(res.code, rep);
  const ctx = res.ctx; rep.warnings.forEach(w => ctx.warnings.unshift(w));
  rep.ms = Date.now() - t0;
  return { code, ctx, rep };
}

function formatReport(file, r) {
  const L = [core.lib.formatReport(file, r.ctx)];
  const p = r.rep;
  L.push('77F: strings decrypted ' + p.decrypted + ' | Data[] folded ' + p.folded + ' | traps removed ' + p.traps + ' | dead stmts ' + p.dead + ' | gotos->break/return ' + p.gotos +
    ' | and/or merges ' + p.merges + ' | loops unwrapped ' + p.loops + ' | registers split ' + p.versions + ' | static tables inlined ' + p.staticTables + ' | obj:method() ' + p.methods + ' | time ' + p.ms + 'ms');
  return L.join('\n');
}

const HELP = `77Fuscator Decompiler v${VERSION}   (full credits: Arena Deobfuscations)
Usage: node f77-decompiler.js <input.lua|txt|dir> [more] [options]

  -o, --out <file|dir>   output file / directory (default: <name>.f77clean.lua)
  -r, --report [file]    print / save the report
      --keep-traps       keep anti-tamper "hang" loops instead of deleting them
      --key-name <name>  name of the shared key variable (default __f77_shared_string)
      --map a=b          force a rename (repeatable)
      --rules <file>     JSON rules (same format as clyde-decompiler)
      --no-rename        keep generated names
      --force-rules      apply function-name rules even to named functions
  -h, --help
`;

function main(argv) {
  const opts = { map: {} }, inputs = []; let out = null, report = false, reportFile = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { process.stdout.write(HELP); return 0; }
    else if (a === '-o' || a === '--out') out = argv[++i];
    else if (a === '-r' || a === '--report') { report = true; if (argv[i + 1] && !argv[i + 1].startsWith('-') && !fs.existsSync(argv[i + 1])) reportFile = argv[++i]; }
    else if (a === '--keep-traps') opts.keepTraps = true;
    else if (a === '--key-name') opts.keyName = argv[++i];
    else if (a === '--map') { const [k, v] = (argv[++i] || '').split('='); if (k && v) opts.map[k] = v; }
    else if (a === '--rules') opts.rules = JSON.parse(fs.readFileSync(argv[++i], 'utf8'));
    else if (a === '--no-rename') opts.rename = false;
    else if (a === '--force-rules') opts.forceRules = true;
    else inputs.push(a);
  }
  if (opts.rules && opts.rules.map) Object.assign(opts.map, opts.rules.map);
  if (!inputs.length) { process.stdout.write(HELP); return 1; }
  const files = [];
  for (const inp of inputs) {
    if (!fs.existsSync(inp)) { console.error('Not found: ' + inp); return 2; }
    if (fs.statSync(inp).isDirectory()) fs.readdirSync(inp).filter(f => /\.(lua|luau|txt)$/i.test(f) && !/clean/.test(f)).forEach(f => files.push(path.join(inp, f)));
    else files.push(inp);
  }
  const reports = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'latin1');
    let res;
    try { res = f77(text, opts); } catch (e) { console.error('Failed on ' + f + ': ' + e.stack); return 3; }
    let dest;
    if (out && files.length === 1 && !(fs.existsSync(out) && fs.statSync(out).isDirectory())) dest = out;
    else { const dir = out || path.dirname(f); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); dest = path.join(dir, path.basename(f).replace(/\.(lua|luau|txt)$/i, '') + '.f77clean.lua'); }
    fs.writeFileSync(dest, res.code, 'latin1'); console.error('Wrote ' + dest + '  (' + res.rep.ms + ' ms)');
    reports.push(formatReport(f, res));
  }
  if (report || reports.some(r => r.includes('WARN:'))) {
    const t = reports.join('\n\n') + '\n';
    if (reportFile) { fs.writeFileSync(reportFile, t); console.error('Report saved to ' + reportFile); } else console.error('\n' + t);
  }
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { f77, parseLua, decodeLuaString, f77Decrypt, VERSION };
