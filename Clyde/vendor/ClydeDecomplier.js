#!/usr/bin/env node
// Credit To MooNard
'use strict';
const fs = require('fs');
const path = require('path');

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in',
  'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const OPS3 = ['...', '..=', '//='];
const OPS2 = ['..', '==', '~=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '^=', '//', '::', '->'];
const OPS1 = '+-*/%^#<>=(){}[];:,.|&?~@';

function scanInterp(src, i) {
  const n = src.length; i++;
  while (i < n) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') return i + 1;
    if (c === '{') {
      let depth = 1; i++;
      while (i < n && depth > 0) {
        const d = src[i];
        if (d === '`') { const e = scanInterp(src, i); if (e < 0) return -1; i = e; continue; }
        if (d === '"' || d === "'") { i++; while (i < n && src[i] !== d) { if (src[i] === '\\') i++; i++; } i++; continue; }
        if (d === '{') depth++; else if (d === '}') depth--;
        i++;
      }
      continue;
    }
    i++;
  }
  return -1;
}

function lex(src) {
  const toks = [];
  let i = 0, line = 1;
  const n = src.length;
  const adv = (to) => { for (let k = i; k < to; k++) if (src.charCodeAt(k) === 10) line++; i = to; };
  const numRe = /0[xX][0-9a-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.(?!\.)[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?/y;
  const nameRe = /[A-Za-z_][A-Za-z0-9_]*/y;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i++; continue; }
    if (c === '-' && src[i + 1] === '-') {
      i += 2;
      const m = /^\[(=*)\[/.exec(src.slice(i, i + 40));
      if (m) {
        const close = ']' + m[1] + ']';
        const e = src.indexOf(close, i + m[0].length);
        adv(e < 0 ? n : e + close.length);
      } else { while (i < n && src[i] !== '\n') i++; }
      continue;
    }
    if (c === '`') {
      const s = i; const stop = scanInterp(src, i);
      if (stop < 0) throw new Error(`line ${line}: unfinished interpolated string`);
      adv(stop);
      toks.push({ type: 'string', value: src.slice(s, stop), start: s, end: stop, line });
      continue;
    }
    if (c === '"' || c === "'") {
      const s = i; i++;
      while (i < n && src[i] !== c) { if (src[i] === '\\') i++; if (src[i] === '\n') line++; i++; }
      if (i >= n) throw new Error(`line ${line}: unfinished string`);
      i++;
      toks.push({ type: 'string', value: src.slice(s, i), start: s, end: i, line });
      continue;
    }
    if (c === '[') {
      const m = /^\[(=*)\[/.exec(src.slice(i, i + 40));
      if (m) {
        const close = ']' + m[1] + ']';
        const e = src.indexOf(close, i + m[0].length);
        const s = i; const stop = e < 0 ? n : e + close.length;
        adv(stop);
        toks.push({ type: 'string', value: src.slice(s, stop), start: s, end: stop, line });
        continue;
      }
    }
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      numRe.lastIndex = i;
      const m = numRe.exec(src);
      toks.push({ type: 'number', value: m[0], start: i, end: i + m[0].length, line });
      i += m[0].length;
      continue;
    }
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_') {
      nameRe.lastIndex = i;
      const m = nameRe.exec(src);
      toks.push({ type: KEYWORDS.has(m[0]) ? 'kw' : 'name', value: m[0], start: i, end: i + m[0].length, line });
      i += m[0].length;
      continue;
    }
    let op = null;
    const s3 = src.substr(i, 3), s2 = src.substr(i, 2);
    if (OPS3.includes(s3)) op = s3; else if (OPS2.includes(s2)) op = s2; else if (OPS1.includes(c)) op = c;
    if (!op) throw new Error(`line ${line}: unexpected character '${c}'`);
    toks.push({ type: 'op', value: op, start: i, end: i + op.length, line });
    i += op.length;
  }
  toks.push({ type: 'eof', value: '<eof>', start: n, end: n, line });
  return toks;
}

const BINP = {
  'or': [1, 1], 'and': [2, 2],
  '<': [3, 3], '>': [3, 3], '<=': [3, 3], '>=': [3, 3], '~=': [3, 3], '==': [3, 3],
  '..': [5, 4], '+': [6, 6], '-': [6, 6], '*': [7, 7], '/': [7, 7], '%': [7, 7], '//': [7, 7], '^': [10, 9],
};
const COMPOUND = { '+=': '+', '-=': '-', '*=': '*', '/=': '/', '%=': '%', '^=': '^', '..=': '..', '//=': '//' };

class Parser {
  constructor(src) { this.src = src; this.toks = lex(src); this.p = 0; }
  get t() { return this.toks[this.p]; }
  la(k = 1) { return this.toks[Math.min(this.p + k, this.toks.length - 1)]; }
  isOp(v, t = this.t) { return t.type === 'op' && t.value === v; }
  isKw(v, t = this.t) { return t.type === 'kw' && t.value === v; }
  acceptOp(v) { if (this.isOp(v)) { this.p++; return true; } return false; }
  expectOp(v) { if (!this.acceptOp(v)) this.err(`'${v}' expected`); }
  expectKw(v) { if (this.isKw(v)) this.p++; else this.err(`'${v}' expected`); }
  name() { const t = this.t; if (t.type !== 'name') this.err('<name> expected'); this.p++; return t.value; }
  err(msg) { const t = this.t; throw new Error(`parse error line ${t.line}: ${msg} near '${t.value}'`); }
  blockEnd() { const t = this.t; return t.type === 'eof' || (t.type === 'kw' && (t.value === 'end' || t.value === 'else' || t.value === 'elseif' || t.value === 'until')); }

  parseChunk() { const body = this.block(); if (this.t.type !== 'eof') this.err('unexpected symbol'); return { type: 'Chunk', body }; }
  block() {
    const body = [];
    while (!this.blockEnd()) {
      if (this.acceptOp(';')) continue;
      const s = this.statement();
      body.push(s);
      if (s.type === 'Return') { this.acceptOp(';'); break; }
    }
    return body;
  }

  parseType() {
    const first = this.t;
    this.skipType1();
    while (this.isOp('|') || this.isOp('&')) { this.p++; this.skipType1(); }
    return this.src.slice(first.start, this.toks[this.p - 1].end);
  }
  skipType1() {
    const t = this.t;
    if (this.isOp('(')) { this.balanced('(', ')'); if (this.isOp('->')) { this.p++; this.parseType(); } }
    else if (this.isOp('{')) this.balanced('{', '}');
    else if (t.type === 'name' || t.type === 'string' || (t.type === 'kw' && ['nil', 'true', 'false'].includes(t.value))) {
      this.p++;
      if (t.type === 'name' && t.value === 'typeof' && this.isOp('(')) this.balanced('(', ')');
      while (this.isOp('.') && this.la().type === 'name') this.p += 2;
      if (this.isOp('<')) this.balanced('<', '>');
    } else this.err('type expected');
    while (this.isOp('?')) this.p++;
  }
  balanced(o, c) {
    let d = 0;
    do {
      if (this.t.type === 'eof') this.err('unbalanced brackets');
      if (this.isOp(o)) d++; else if (this.isOp(c)) d--;
      this.p++;
    } while (d > 0);
  }

  attrs() {
    const out = [];
    while (this.isOp('@')) {
      const st = this.t.start; this.p++;
      if (this.isOp('[')) this.balanced('[', ']'); else this.name();
      out.push(this.src.slice(st, this.toks[this.p - 1].end));
    }
    return out;
  }
  statement() {
    const t = this.t;
    if (this.isOp('@')) {
      const attrs = this.attrs(); const st = this.statement();
      if (!st.func) this.err('attribute must be followed by a function');
      st.func.attrs = attrs; return st;
    }
    if (t.type === 'kw') {
      switch (t.value) {
        case 'local': return this.localStat();
        case 'function': return this.functionStat();
        case 'if': return this.ifStat();
        case 'while': { this.p++; const cond = this.expr(); this.expectKw('do'); const body = this.block(); this.expectKw('end'); return { type: 'While', cond, body }; }
        case 'repeat': { this.p++; const body = this.block(); this.expectKw('until'); const cond = this.expr(); return { type: 'Repeat', body, cond }; }
        case 'for': return this.forStat();
        case 'do': { this.p++; const body = this.block(); this.expectKw('end'); return { type: 'Do', body }; }
        case 'return': { this.p++; const values = []; if (!this.blockEnd() && !this.isOp(';')) this.exprList(values); return { type: 'Return', values }; }
        case 'break': this.p++; return { type: 'Break' };
        default: break;
      }
    }
    if (t.type === 'name') {
      if (t.value === 'continue') {
        const nx = this.la();
        const lhsLike = nx.type === 'op' && ['=', '.', ':', '(', ',', '[', '{', '+=', '-=', '*=', '/=', '..=', '%=', '^=', '//='].includes(nx.value);
        if (!lhsLike && nx.type !== 'string') { this.p++; return { type: 'Continue' }; }
      }
      if (t.value === 'type' && this.isKw('function', this.la())) { const start = t.start; this.p++; this.functionStat(); return { type: 'Raw', text: this.src.slice(start, this.toks[this.p - 1].end) }; }
      if (t.value === 'export' && this.la().type === 'name' && this.la().value === 'type') return this.typeAlias(true);
      if (t.value === 'type' && this.la().type === 'name' && (this.isOp('=', this.la(2)) || this.isOp('<', this.la(2)))) return this.typeAlias(false);
    }
    if (this.isOp('::')) { this.p++; const name = this.name(); this.expectOp('::'); return { type: 'Label', name }; }
    const e = this.suffixedExpr();
    if (this.isOp('=') || this.isOp(',')) {
      const targets = [e];
      while (this.acceptOp(',')) targets.push(this.suffixedExpr());
      this.expectOp('=');
      const values = []; this.exprList(values);
      for (const x of targets) if (!['Name', 'Member', 'Index'].includes(x.type)) this.err('cannot assign to expression');
      return { type: 'Assign', targets, values };
    }
    if (this.t.type === 'op' && COMPOUND[this.t.value]) {
      const op = COMPOUND[this.t.value]; this.p++;
      const value = this.expr();
      return { type: 'CompoundAssign', target: e, op, value };
    }
    if (e.type !== 'Call' && e.type !== 'MethodCall') this.err('syntax error');
    return { type: 'CallStat', call: e };
  }
  typeAlias(exported) {
    const start = this.t.start;
    if (exported) this.p++;
    this.p++; this.name();
    if (this.isOp('<')) this.balanced('<', '>');
    this.expectOp('=');
    this.parseType();
    return { type: 'Raw', text: this.src.slice(start, this.toks[this.p - 1].end) };
  }
  localStat() {
    this.p++;
    if (this.isKw('function')) { this.p++; const name = this.name(); const func = this.funcBody(); return { type: 'LocalFunction', name, func }; }
    const names = [];
    do {
      const name = this.name(); let ty = null;
      if (this.acceptOp(':')) ty = this.parseType();
      if (this.isOp('<') && this.la().type === 'name' && this.isOp('>', this.la(2))) this.p += 3;
      names.push({ name, ty });
    } while (this.acceptOp(','));
    const values = [];
    if (this.acceptOp('=')) this.exprList(values);
    return { type: 'Local', names, values };
  }
  functionStat() {
    this.p++;
    const t0 = this.t;
    let target = { type: 'Name', name: this.name(), line: t0.line };
    let method = null;
    for (;;) {
      if (this.acceptOp('.')) target = { type: 'Member', obj: target, name: this.name() };
      else if (this.acceptOp(':')) { method = this.name(); break; }
      else break;
    }
    const func = this.funcBody();
    if (method) func.isMethod = true;
    return { type: 'Function', target, method, func };
  }
  funcBody() {
    let generics = '';
    if (this.isOp('<')) { const st = this.t.start; this.balanced('<', '>'); generics = this.src.slice(st, this.toks[this.p - 1].end); }
    this.expectOp('(');
    const params = []; let vararg = false;
    if (!this.isOp(')')) {
      do {
        if (this.isOp('...')) { this.p++; vararg = true; if (this.acceptOp(':')) this.parseType(); break; }
        const name = this.name(); let ty = null;
        if (this.acceptOp(':')) ty = this.parseType();
        params.push({ name, ty });
      } while (this.acceptOp(','));
    }
    this.expectOp(')');
    let ret = null;
    if (this.acceptOp(':')) ret = this.parseType();
    const body = this.block();
    this.expectKw('end');
    return { type: 'Func', params, vararg, body, ret, isMethod: false, generics };
  }
  ifStat() {
    const clauses = []; let elseBody = null;
    this.p++;
    let cond = this.expr(); this.expectKw('then');
    clauses.push({ type: 'Clause', cond, body: this.block() });
    for (;;) {
      if (this.isKw('elseif')) { this.p++; cond = this.expr(); this.expectKw('then'); clauses.push({ type: 'Clause', cond, body: this.block() }); }
      else if (this.isKw('else')) { this.p++; elseBody = this.block(); this.expectKw('end'); break; }
      else { this.expectKw('end'); break; }
    }
    return { type: 'If', clauses, elseBody };
  }
  forStat() {
    this.p++;
    const first = this.name(); let ty = null;
    if (this.acceptOp(':')) ty = this.parseType();
    if (this.isOp('=')) {
      this.p++;
      const start = this.expr(); this.expectOp(',');
      const stop = this.expr(); let step = null;
      if (this.acceptOp(',')) step = this.expr();
      this.expectKw('do'); const body = this.block(); this.expectKw('end');
      return { type: 'NumFor', var: { name: first, ty }, start, stop, step, body };
    }
    const vars = [{ name: first, ty }];
    while (this.acceptOp(',')) { const name = this.name(); let t2 = null; if (this.acceptOp(':')) t2 = this.parseType(); vars.push({ name, ty: t2 }); }
    this.expectKw('in');
    const values = []; this.exprList(values);
    this.expectKw('do'); const body = this.block(); this.expectKw('end');
    return { type: 'GenFor', vars, values, body };
  }

  expr() { return this.subexpr(0); }
  exprList(out) { do { out.push(this.expr()); } while (this.acceptOp(',')); return out; }
  subexpr(limit) {
    let left; const t = this.t;
    if ((t.type === 'kw' && t.value === 'not') || (t.type === 'op' && (t.value === '-' || t.value === '#'))) {
      this.p++; const e = this.subexpr(8); left = { type: 'Unary', op: t.value, e };
    } else left = this.simpleExpr();
    if (this.isOp('::')) { this.p++; this.parseType(); }
    for (;;) {
      const o = this.t;
      const op = (o.type === 'op' || o.type === 'kw') ? o.value : null;
      const pr = op && BINP[op];
      if (!pr || pr[0] <= limit) break;
      this.p++;
      const right = this.subexpr(pr[1]);
      left = { type: 'Binary', op, l: left, r: right };
      if (this.isOp('::')) { this.p++; this.parseType(); }
    }
    return left;
  }
  simpleExpr() {
    const t = this.t;
    switch (t.type) {
      case 'number': this.p++; return { type: 'Number', raw: t.value };
      case 'string': this.p++; return { type: 'String', raw: t.value };
      case 'kw':
        if (t.value === 'nil') { this.p++; return { type: 'Nil' }; }
        if (t.value === 'true' || t.value === 'false') { this.p++; return { type: 'Bool', value: t.value === 'true' }; }
        if (t.value === 'function') { this.p++; return this.funcBody(); }
        if (t.value === 'if') return this.ifExpr();
        break;
      case 'op':
        if (t.value === '...') { this.p++; return { type: 'Vararg' }; }
        if (t.value === '@') { const attrs = this.attrs(); this.expectKw('function'); const f = this.funcBody(); f.attrs = attrs; return f; }
        if (t.value === '{') return this.table();
        break;
      default: break;
    }
    return this.suffixedExpr();
  }
  ifExpr() {
    this.p++;
    const cond = this.expr(); this.expectKw('then');
    const a = this.expr(); let b;
    if (this.isKw('elseif')) b = this.ifExpr(); else { this.expectKw('else'); b = this.expr(); }
    return { type: 'IfExpr', cond, a, b };
  }
  primaryExpr() {
    const t = this.t;
    if (t.type === 'name') { this.p++; return { type: 'Name', name: t.value, line: t.line }; }
    if (this.isOp('(')) { this.p++; const e = this.expr(); this.expectOp(')'); return { type: 'Paren', e }; }
    return this.err('unexpected symbol');
  }
  suffixedExpr() {
    let e = this.primaryExpr();
    for (;;) {
      const t = this.t;
      if (t.type === 'op') {
        if (t.value === '.') { this.p++; e = { type: 'Member', obj: e, name: this.name() }; continue; }
        if (t.value === '[') { this.p++; const key = this.expr(); this.expectOp(']'); e = { type: 'Index', obj: e, key }; continue; }
        if (t.value === ':') { this.p++; const name = this.name(); const args = this.callArgs(); e = { type: 'MethodCall', obj: e, name, args }; continue; }
        if (t.value === '(' || t.value === '{') { const args = this.callArgs(); e = { type: 'Call', fn: e, args }; continue; }
      } else if (t.type === 'string') { const args = this.callArgs(); e = { type: 'Call', fn: e, args }; continue; }
      break;
    }
    return e;
  }
  callArgs() {
    const t = this.t;
    if (t.type === 'string') { this.p++; return [{ type: 'String', raw: t.value }]; }
    if (this.isOp('{')) return [this.table()];
    this.expectOp('(');
    const args = [];
    if (!this.isOp(')')) this.exprList(args);
    this.expectOp(')');
    return args;
  }
  table() {
    this.expectOp('{');
    const fields = [];
    while (!this.isOp('}')) {
      if (this.isOp('[')) { this.p++; const key = this.expr(); this.expectOp(']'); this.expectOp('='); fields.push({ kind: 'index', key, value: this.expr() }); }
      else if (this.t.type === 'name' && this.isOp('=', this.la())) { const name = this.t.value; this.p += 2; fields.push({ kind: 'named', name, value: this.expr() }); }
      else fields.push({ kind: 'pos', value: this.expr() });
      if (!this.acceptOp(',') && !this.acceptOp(';')) break;
    }
    this.expectOp('}');
    if (fields.length) fields[fields.length - 1].last = true;
    return { type: 'Table', fields };
  }
}

const MULTI = new Set(['Call', 'MethodCall', 'Vararg']);
const OBF = /^[vptl]\d+$/;
const TEMP = /^t\d+$/;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function walk(x, cb) {
  if (!x || typeof x !== 'object') return;
  if (Array.isArray(x)) { for (const y of x) walk(y, cb); return; }
  if (x.type && cb(x) === false) return;
  for (const k of Object.keys(x)) {
    if (k[0] === '_') continue;
    const v = x[k];
    if (v && typeof v === 'object') walk(v, cb);
  }
}
function mapAst(x, fn, parent = null, key = null, idx = null) {
  if (!x || typeof x !== 'object') return x;
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = mapAst(x[i], fn, parent, key, i); return x; }
  for (const k of Object.keys(x)) {
    if (k[0] === '_') continue;
    const v = x[k];
    if (v && typeof v === 'object') x[k] = mapAst(v, fn, x, k, null);
  }
  if (x.type) { const r = fn(x, parent, key, idx); if (r) return r; }
  return x;
}
function buildParents(root) {
  const m = new Map();
  (function rec(x, parent, key, idx) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach((y, i) => rec(y, parent, key, i)); return; }
    if (x.type || x.kind !== undefined) m.set(x, { p: parent, k: key, i: idx });
    for (const k of Object.keys(x)) {
      if (k[0] === '_') continue;
      const v = x[k];
      if (v && typeof v === 'object') rec(v, x, k, undefined);
    }
  })(root, null, null, undefined);
  return m;
}
function allBlocks(root) {
  const out = [];
  walk(root, (x) => { if (Array.isArray(x.body)) out.push(x.body); if (Array.isArray(x.elseBody)) out.push(x.elseBody); });
  return out;
}
function containsNode(root, target) {
  let f = false;
  walk(root, (x) => { if (f) return false; if (x === target) { f = true; return false; } return true; });
  return f;
}
function containsBinding(root, b) {
  let f = false;
  walk(root, (x) => { if (f) return false; if (x.type === 'Name' && x._b === b) { f = true; return false; } return true; });
  return f;
}
const isGetService = (x) => x.type === 'MethodCall' && x.name === 'GetService' && x.obj.type === 'Name' && x.obj.name === 'game';
function hasEffect(e) {
  let f = false;
  walk(e, (x) => {
    if (isGetService(x)) return false;
    if (x.type === 'Call' || x.type === 'MethodCall' || x.type === 'Func') f = true;
    return !f;
  });
  return f;
}
function isConst(e) {
  switch (e.type) {
    case 'Number': case 'String': case 'Bool': case 'Nil': return true;
    case 'Table': return e.fields.every((f) => (!f.key || isConst(f.key)) && isConst(f.value));
    case 'Unary': case 'Paren': return isConst(e.e);
    case 'Binary': return isConst(e.l) && isConst(e.r);
    default: return false;
  }
}
function isMultiSlot(p, k, i) {
  if (!p) return false;
  switch (p.type) {
    case 'Call': case 'MethodCall': return k === 'args' && i === p.args.length - 1;
    case 'Return': return i === p.values.length - 1;
    case 'GenFor': return k === 'values' && i === p.values.length - 1;
    case 'Local': return k === 'values' && i === p.values.length - 1 && p.names.length > p.values.length;
    case 'Assign': return k === 'values' && i === p.values.length - 1 && p.targets.length > p.values.length;
    case undefined: return p.kind === 'pos' && !!p.last;
    default: return false;
  }
}
const unq = (raw) => String(raw).replace(/^(\[=*\[|["'`])/, '').replace(/(\]=*\]|["'`])$/, '');

function analyze(chunk) {
  const bindings = []; const globals = new Map();
  let scope = null;
  const push = () => { scope = { vars: new Map(), parent: scope }; };
  const pop = () => { scope = scope.parent; };
  const lookup = (n) => { for (let s = scope; s; s = s.parent) { const b = s.vars.get(n); if (b) return b; } return null; };
  const declare = (name, kind, decl, setName) => {
    const b = { name, kind, decl, refs: [], writes: [], setName, top: scope.parent === null, id: bindings.length, scope };
    scope.vars.set(name, b); bindings.push(b); return b;
  };
  const use = (node, write) => {
    const b = lookup(node.name); node._b = b;
    if (b) (write ? b.writes : b.refs).push(node);
    else { let a = globals.get(node.name); if (!a) globals.set(node.name, a = []); a.push(node); }
  };
  function expr(e) {
    switch (e.type) {
      case 'Name': use(e, false); break;
      case 'Binary': expr(e.l); expr(e.r); break;
      case 'Unary': case 'Paren': expr(e.e); break;
      case 'Member': expr(e.obj); break;
      case 'Index': expr(e.obj); expr(e.key); break;
      case 'Call': expr(e.fn); e.args.forEach(expr); break;
      case 'MethodCall': expr(e.obj); e.args.forEach(expr); break;
      case 'IfExpr': expr(e.cond); expr(e.a); expr(e.b); break;
      case 'Table': for (const f of e.fields) { if (f.key) expr(f.key); expr(f.value); } break;
      case 'Func': func(e); break;
      default: break;
    }
  }
  function func(f) {
    push();
    if (f.isMethod) declare('self', 'param', f, () => {});
    f.params.forEach((p, i) => { const b = declare(p.name, 'param', p, (nn) => { p.name = nn; }); b.func = f; b.index = i; });
    stmts(f.body);
    pop();
  }
  function stmts(list) { for (const s of list) stmt(s); }
  function stmt(s) {
    switch (s.type) {
      case 'Local':
        s.values.forEach(expr);
        s._bs = s.names.map((nm, i) => {
          const b = declare(nm.name, 'local', s, (x) => { nm.name = x; });
          b.nm = nm; b.index = i;
          return b;
        });
        break;
      case 'LocalFunction': { const b = declare(s.name, 'func', s, (x) => { s.name = x; }); s._b = b; func(s.func); break; }
      case 'Function':
        if (s.target.type === 'Name' && !s.method) use(s.target, true); else expr(s.target);
        func(s.func); break;
      case 'Assign':
        s.values.forEach(expr);
        s.targets.forEach((t, i) => { if (t.type === 'Name') { use(t, true); t._wv = s.values[i] || null; t._as = s; } else expr(t); });
        break;
      case 'CompoundAssign':
        expr(s.value);
        if (s.target.type === 'Name') { use(s.target, false); s.target._b && s.target._b.writes.push(s.target); } else expr(s.target);
        break;
      case 'CallStat': expr(s.call); break;
      case 'If':
        for (const c of s.clauses) { expr(c.cond); push(); stmts(c.body); pop(); }
        if (s.elseBody) { push(); stmts(s.elseBody); pop(); }
        break;
      case 'While': expr(s.cond); push(); stmts(s.body); pop(); break;
      case 'Repeat': push(); stmts(s.body); expr(s.cond); pop(); break;
      case 'NumFor':
        expr(s.start); expr(s.stop); if (s.step) expr(s.step);
        push(); s._b = declare(s.var.name, 'for', s, (x) => { s.var.name = x; }); stmts(s.body); pop(); break;
      case 'GenFor':
        s.values.forEach(expr);
        push(); s._bs = s.vars.map((v, i) => { const b = declare(v.name, 'for', s, (x) => { v.name = x; }); b.index = i; return b; });
        stmts(s.body); pop(); break;
      case 'Do': push(); stmts(s.body); pop(); break;
      case 'Return': s.values.forEach(expr); break;
      default: break;
    }
  }
  push(); stmts(chunk.body); pop();
  return { bindings, globals };
}

function removeClyde(chunk, notes) {
  const ops = new Map(); const kill = new Set();
  for (const s of chunk.body) {
    if (s.type === 'LocalFunction' && /^__clyde_vm_/.test(s.name)) {
      kill.add(s.name);
      const last = s.func.body[s.func.body.length - 1];
      if (last && last.type === 'Return' && last.values.length === 1) {
        const v = last.values[0];
        if (v.type === 'Binary' && v.l.type === 'Name' && v.r.type === 'Name') ops.set(s.name, { op: v.op });
        else if (v.type === 'Unary') ops.set(s.name, { unary: v.op });
      }
    }
  }
  if (!kill.size) return 0;
  let replaced = 0;
  mapAst(chunk, (n) => {
    if (n.type === 'Call' && n.fn.type === 'Name' && ops.has(n.fn.name)) {
      const o = ops.get(n.fn.name);
      if (o.op && n.args.length === 2) { replaced++; return { type: 'Binary', op: o.op, l: n.args[0], r: n.args[1] }; }
      if (o.unary && n.args.length === 1) { replaced++; return { type: 'Unary', op: o.unary, e: n.args[0] }; }
    }
    return null;
  });
  const rest = chunk.body.filter((s) => !(s.type === 'LocalFunction' && kill.has(s.name)));
  let still = false;
  for (const s of rest) walk(s, (x) => { if (x.type === 'Name' && kill.has(x.name)) still = true; return !still; });
  if (still) notes.push('some __clyde_vm_ helpers are still referenced in unusual ways and were kept');
  else chunk.body = rest;
  notes.push(`Clyde VM removed: ${kill.size} helper function(s), ${replaced} wrapped operation(s) restored`);
  return replaced;
}

const WATERMARK = '-- Decompiler By MooNard';
const encodeBytes = (codes, q = '"') => q + codes.map((c) => {
  if (c === 92) return '\\\\';
  if (c === q.charCodeAt(0)) return '\\' + q;
  if (c === 10) return '\\n'; if (c === 13) return '\\r'; if (c === 9) return '\\t';
  if (c >= 32 && c <= 126) return String.fromCharCode(c);
  return '\\' + String(c).padStart(3, '0');
}).join('') + q;
function prettyStr(raw) {
  const q = raw[0];
  if ((q !== '"' && q !== "'") || raw.indexOf('\\') < 0) return raw;
  const inner = raw.slice(1, -1).replace(/\\(?:(\d{1,3})|x([0-9a-fA-F]{2})|[\s\S])/g, (m, dec, hex) => {
    const code = dec !== undefined ? parseInt(dec, 10) : (hex !== undefined ? parseInt(hex, 16) : -1);
    if (code < 32 || code > 126 || code === 34 || code === 39 || code === 92) return m;
    return String.fromCharCode(code);
  });
  return q + inner + q;
}
function foldConcat(l, r) {
  if (l.type !== 'String' || r.type !== 'String') return null;
  const q = l.raw[0];
  if ((q !== '"' && q !== "'") || r.raw[0] !== q) return null;
  const li = l.raw.slice(1, -1);
  if (/(?:^|[^\\])(?:\\\\)*\\\d{1,2}$/.test(li)) return null;
  return { type: 'String', raw: q + li + r.raw.slice(1, -1) + q };
}
const intLit = (e) => e.type === 'Number' && /^\d{1,15}$/.test(e.raw);
const negate = (e) => (e.type === 'Unary' && e.op === 'not' ? e.e : { type: 'Unary', op: 'not', e });

const SINGLE_FN = new Set(['tostring', 'tonumber', 'type', 'typeof', 'setmetatable', 'getmetatable', 'rawequal', 'tick', 'time',
  'string.format', 'string.rep', 'string.sub', 'string.lower', 'string.upper', 'string.len', 'string.char', 'string.reverse', 'table.concat',
  'math.floor', 'math.ceil', 'math.abs', 'math.max', 'math.min', 'math.sqrt', 'math.sin', 'math.cos', 'math.tan', 'math.random', 'math.clamp',
  'math.round', 'math.sign', 'math.log', 'math.exp', 'math.pow', 'math.fmod', 'math.deg', 'math.rad', 'os.time', 'os.clock',
  'Instance.new', 'Vector3.new', 'Vector2.new', 'CFrame.new', 'Color3.new', 'Color3.fromRGB', 'UDim2.new', 'UDim.new', 'Random.new']);
const SINGLE_METHOD = new Set(['GetService', 'FindFirstChild', 'FindFirstChildOfClass', 'FindFirstChildWhichIsA', 'WaitForChild', 'Clone',
  'GetChildren', 'GetDescendants', 'IsA', 'IsDescendantOf', 'Connect']);
function isSingleRet(e) {
  if (e.type === 'MethodCall') return SINGLE_METHOD.has(e.name);
  if (e.type !== 'Call') return false;
  const f = e.fn;
  if (f.type === 'Name') return !f._b && SINGLE_FN.has(f.name);
  return f.type === 'Member' && f.obj.type === 'Name' && !f.obj._b && SINGLE_FN.has(f.obj.name + '.' + f.name);
}

function simplify(chunk, opt) {
  analyze(chunk);
  mapAst(chunk, (n, p, k, i) => {
    switch (n.type) {
      case 'Binary':
        if (n.op === 'or' && n.r.type === 'Nil') return (MULTI.has(n.l.type) && !isSingleRet(n.l) && isMultiSlot(p, k, i)) ? { type: 'Paren', e: n.l } : n.l;
        if (opt.fold !== false) {
          if (n.op === '..') {
            const f = foldConcat(n.l, n.r); if (f) return f;
            if (n.r.type === 'Binary' && n.r.op === '..') { const g = foldConcat(n.l, n.r.l); if (g) return { type: 'Binary', op: '..', l: g, r: n.r.r }; }
          } else if (['+', '-', '*', '//', '%'].includes(n.op) && intLit(n.l) && intLit(n.r)) {
            const a = +n.l.raw, b = +n.r.raw; let v;
            if (n.op === '+') v = a + b; else if (n.op === '-') v = a - b; else if (n.op === '*') v = a * b;
            else if (b !== 0) v = n.op === '//' ? Math.floor(a / b) : a % b;
            if (v !== undefined && Number.isSafeInteger(v) && v >= 0) return { type: 'Number', raw: String(v) };
          }
        }
        break;
      case 'String':
        if (opt.fold !== false) { const r = prettyStr(n.raw); if (r !== n.raw) return { type: 'String', raw: r }; }
        break;
      case 'Call':
        if (opt.fold !== false && n.fn.type === 'Member' && n.fn.name === 'char' && n.fn.obj.type === 'Name' && n.fn.obj.name === 'string' && !n.fn.obj._b
          && n.args.length && n.args.every((a) => intLit(a) && +a.raw <= 255)) return { type: 'String', raw: encodeBytes(n.args.map((a) => +a.raw)) };
        break;
      case 'If':
        if (n.elseBody && n.elseBody.length === 1 && n.elseBody[0].type === 'If') { const inner = n.elseBody[0]; n.clauses.push(...inner.clauses); n.elseBody = inner.elseBody; }
        if (n.clauses.length === 1 && !n.clauses[0].body.length && n.elseBody && n.elseBody.length) { const c = n.clauses[0]; c.cond = negate(c.cond); c.body = n.elseBody; n.elseBody = null; }
        break;
      case 'Paren':
        if (n.e.type === 'Paren') return n.e;
        if (!MULTI.has(n.e.type) || isSingleRet(n.e)) return n.e;
        if (!isMultiSlot(p, k, i)) return n.e;
        break;
      case 'Unary':
        if (n.op === 'not' && n.e.type === 'Binary' && (n.e.op === '==' || n.e.op === '~=')) return { type: 'Binary', op: n.e.op === '==' ? '~=' : '==', l: n.e.l, r: n.e.r };
        break;
      case 'Index':
        if (n.key.type === 'String') { const m = /^(['"])([A-Za-z_]\w*)\1$/.exec(n.key.raw); if (m && !KEYWORDS.has(m[2])) return { type: 'Member', obj: n.obj, name: m[2] }; }
        break;
      case 'Func': case 'Chunk': {
        const b = n.body;
        if (b.length && b[b.length - 1].type === 'Return' && !b[b.length - 1].values.length) b.pop();
        if (n.type === 'Func' && n.vararg && !opt.keepVarargs) {
          let used = false;
          walk(n.body, (x) => { if (x.type === 'Func') return false; if (x.type === 'Vararg') used = true; return !used; });
          if (!used) n.vararg = false;
        }
        break;
      }
      default: break;
    }
    return null;
  });
}

const STDLIB = new Set(['game', 'workspace', 'script', 'math', 'string', 'table', 'os', 'task', 'pairs', 'ipairs', 'print', 'warn', 'error', 'assert',
  'pcall', 'xpcall', 'tostring', 'tonumber', 'type', 'typeof', 'select', 'next', 'require', 'tick', 'time', 'wait', 'spawn', 'delay', 'shared', 'plugin',
  'utf8', 'coroutine', 'debug', 'bit32', 'Random', 'Instance', 'Vector2', 'Vector3', 'CFrame', 'Color3', 'UDim', 'UDim2', 'Enum', 'TweenInfo', 'Rect',
  'Ray', 'BrickColor', 'rawget', 'rawset', 'rawequal', 'setmetatable', 'getmetatable', 'unpack', 'loadstring', '_G']);
const RESERVED = new Set([...STDLIB, 'settings', 'self', 'NumberRange', 'NumberSequence', 'ColorSequence']);

function fixForward(chunk, notes) {
  analyze(chunk);
  const body = chunk.body; const hoist = []; const prefix = new Set();
  for (let k = 0; k < body.length; k++) {
    const st = body[k];
    const fg = new Set();
    walk(st, (x) => {
      if (x.type === 'Func') { walk(x, (y) => { if (y.type === 'Name' && !y._b) fg.add(y.name); return true; }); return false; }
      return true;
    });
    if (st.type === 'Local' && st.values.length) {
      const flagged = st.names.filter((nm) => prefix.has(nm.name) && !STDLIB.has(nm.name));
      let selfRef = false;
      walk(st.values, (x) => { if (x.type === 'Name' && st.names.some((nm) => nm.name === x.name)) selfRef = true; return true; });
      if (flagged.length && flagged.length === st.names.length && !selfRef) {
        hoist.push(...flagged.map((nm) => nm.name));
        body[k] = { type: 'Assign', targets: st.names.map((nm) => ({ type: 'Name', name: nm.name })), values: st.values };
      }
    } else if (st.type === 'LocalFunction' && prefix.has(st.name) && !STDLIB.has(st.name)) {
      hoist.push(st.name);
      body[k] = { type: 'Function', target: { type: 'Name', name: st.name }, method: null, func: st.func };
    }
    fg.forEach((n) => prefix.add(n));
  }
  if (hoist.length) {
    body.unshift({ type: 'Local', names: hoist.map((name) => ({ name, ty: null })), values: [] });
    notes.push(`scope fixed: ${hoist.join(', ')} were used inside functions before their 'local' declaration; declaration moved to the top`);
  }
}

function regionRoots(s) {
  const tgt = (t, r) => { if (t.type === 'Member') r.push(t.obj); else if (t.type === 'Index') r.push(t.obj, t.key); };
  switch (s.type) {
    case 'Local': return s.values;
    case 'Assign': { const r = []; s.targets.forEach((t) => tgt(t, r)); return r.concat(s.values); }
    case 'CompoundAssign': { const r = []; tgt(s.target, r); r.push(s.value); return r; }
    case 'CallStat': return [s.call];
    case 'Return': return s.values;
    case 'If': return [s.clauses[0].cond];
    case 'NumFor': return [s.start, s.stop].concat(s.step ? [s.step] : []);
    case 'GenFor': return s.values;
    default: return [];
  }
}
function scanUse(stmt, b) {
  const st = { eff: false, effBefore: false, cond: 0, condAt: false, found: false, inFunc: false };
  const sc = (e) => {
    if (!e) return;
    switch (e.type) {
      case 'Name': if (e._b === b) { st.found = true; st.effBefore = st.eff; st.condAt = st.cond > 0; } return;
      case 'Binary': sc(e.l); if (e.op === 'and' || e.op === 'or') { st.cond++; sc(e.r); st.cond--; } else sc(e.r); return;
      case 'Unary': case 'Paren': sc(e.e); return;
      case 'Member': sc(e.obj); return;
      case 'Index': sc(e.obj); sc(e.key); return;
      case 'Call': sc(e.fn); e.args.forEach(sc); st.eff = true; return;
      case 'MethodCall': sc(e.obj); e.args.forEach(sc); if (!isGetService(e)) st.eff = true; return;
      case 'IfExpr': sc(e.cond); st.cond++; sc(e.a); sc(e.b); st.cond--; return;
      case 'Table': for (const f of e.fields) { if (f.key) sc(f.key); sc(f.value); } return;
      case 'Func': if (containsBinding(e, b)) st.inFunc = true; return;
      default: return;
    }
  };
  regionRoots(stmt).forEach(sc);
  return st;
}
function isStable(e) {
  switch (e.type) {
    case 'Number': case 'String': case 'Nil': case 'Bool': return true;
    case 'Name': return !!(e._b && e._b.writes.length === 0);
    case 'Binary': return isStable(e.l) && isStable(e.r);
    case 'Unary': case 'Paren': return isStable(e.e);
    default: return false;
  }
}
const pureLocal = (st) => st.type === 'Local' && st.values.every((v) => !hasEffect(v));

function inlinePass(chunk, opt) {
  let changed = false;
  for (const block of allBlocks(chunk)) {
    for (let i = block.length - 1; i >= 0; i--) {
      const s = block[i];
      if (s.type !== 'Local' || s.names.length !== 1 || s.values.length !== 1 || !s._bs) continue;
      const b = s._bs[0];
      if (b.writes.length || b.refs.length !== 1) continue;
      if (!opt.inlineAll && !TEMP.test(b.name)) continue;
      const init = s.values[0]; const r = b.refs[0];
      const impure = hasEffect(init); const stable = isStable(init);
      const free = new Set(); walk(init, (x) => { if (x.type === 'Name') free.add(x.name); return true; });
      let j = -1; let bad = false;
      for (let k = i + 1; k < block.length; k++) {
        const st = block[k];
        if (containsNode(st, r)) { if (regionRoots(st).some((rt) => containsNode(rt, r))) j = k; break; }
        if (!(stable || pureLocal(st))) { bad = true; break; }
        if (st.type === 'Local' && st.names.some((nm) => free.has(nm.name))) { bad = true; break; }
      }
      if (j < 0 || bad) continue;
      const sc = scanUse(block[j], b);
      if (!sc.found || sc.inFunc) continue;
      if (impure) { if (sc.effBefore || sc.condAt) continue; }
      else if (sc.effBefore && !stable) continue;
      mapAst(block[j], (n, p, k, idx) => (n === r ? ((MULTI.has(init.type) && isMultiSlot(p, k, idx)) ? { type: 'Paren', e: init } : init) : null));
      block.splice(i, 1);
      changed = true;
    }
  }
  return changed;
}

function isInert(s, dBs) {
  if (s.type === 'LocalFunction' || s.type === 'Function') return true;
  if (pureLocal(s)) { for (const b of dBs) if (containsBinding(s, b)) return false; return true; }
  return false;
}
function hoistPass(chunk) {
  let changed = false;
  for (const block of allBlocks(chunk)) {
    const placed = new Map();
    for (let i = 0; i < block.length; i++) {
      const d = block[i];
      if (d.type !== 'Local' || d.values.length || !d.names.length || !d._bs) continue;
      const dBs = new Set(d._bs);
      let ptr = i + 1;
      for (let j = i + 1; j < block.length; j++) {
        const s = block[j];
        if (!(s.type === 'Assign' && s.targets.every((t) => t.type === 'Name' && t._b && dBs.has(t._b)))) continue;
        const bs = s.targets.map((t) => t._b);
        if (new Set(bs).size !== bs.length) continue;
        if (s.values.some((v) => bs.some((b) => containsBinding(v, b)))) continue;
        let between = false;
        for (let k = i + 1; k < j && !between; k++) if (bs.some((b) => containsBinding(block[k], b))) between = true;
        const mk = () => ({ type: 'Local', names: bs.map((b) => b.nm), values: s.values });
        const detach = (loc) => { for (const b of bs) { d.names.splice(d.names.indexOf(b.nm), 1); dBs.delete(b); placed.set(b, loc); } };
        let inert = true;
        if (!s.values.every(isConst)) for (let k = ptr; k < j && inert; k++) if (!isInert(block[k], dBs)) inert = false;
        let scopeOk = inert;
        if (scopeOk) walk(s.values, (x) => {
          if (x.type === 'Name' && x._b) {
            const b2 = x._b; if (dBs.has(b2)) scopeOk = false;
            const where = placed.get(b2) || b2.decl; const idx = block.indexOf(where);
            if (idx >= ptr || (idx > i && idx >= 0 && !placed.has(b2))) scopeOk = false;
          }
          return scopeOk;
        });
        if (scopeOk) {
          const loc = mk();
          block.splice(j, 1); block.splice(ptr, 0, loc); ptr++;
          detach(loc); changed = true; continue;
        }
        if (!between) { const loc = mk(); block[j] = loc; detach(loc); changed = true; }
      }
    }
    for (let k = block.length - 1; k >= 0; k--) if (block[k].type === 'Local' && !block[k].names.length && !block[k].values.length) block.splice(k, 1);
  }
  return changed;
}

function cleanupPass(chunk) {
  let changed = false;
  for (const block of allBlocks(chunk)) {
    for (let i = block.length - 1; i >= 0; i--) {
      const s = block[i];
      if (s.type !== 'Local' || !s._bs) continue;
      if (!s.values.length) {
        const keep = s.names.filter((nm, k) => { const b = s._bs[k]; return !(OBF.test(nm.name) && !b.refs.length && !b.writes.length); });
        if (keep.length !== s.names.length) { s.names = keep; changed = true; if (!keep.length) block.splice(i, 1); }
      } else if (s.names.length === 1 && s.values.length === 1) {
        const b = s._bs[0];
        if (OBF.test(b.name) && !b.refs.length && !b.writes.length) {
          const v = s.values[0];
          if (!hasEffect(v)) { block.splice(i, 1); changed = true; }
          else if (v.type === 'Call' || v.type === 'MethodCall') { block[i] = { type: 'CallStat', call: v }; changed = true; }
        }
      }
    }
  }
  return changed;
}

function loopPass(chunk) {
  let changed = false;
  for (const block of allBlocks(chunk)) {
    for (let k = 1; k < block.length; k++) {
      const w = block[k], d = block[k - 1];
      if (w.type !== 'While' || d.type !== 'Local' || d.names.length !== 1 || d.values.length !== 1 || !d._bs) continue;
      const b = d._bs[0], c = w.cond;
      if (c.type !== 'Binary' || c.op !== '<=' || c.l.type !== 'Name' || c.l._b !== b) continue;
      const stop = c.r;
      if (!(stop.type === 'Number' || (stop.type === 'Name' && stop._b && !stop._b.writes.length))) continue;
      const last = w.body[w.body.length - 1]; if (!last) continue;
      let step = null;
      if (last.type === 'CompoundAssign' && last.op === '+' && last.target.type === 'Name' && last.target._b === b && last.value.type === 'Number') step = last.value;
      else if (last.type === 'Assign' && last.targets.length === 1 && last.values.length === 1 && last.targets[0].type === 'Name' && last.targets[0]._b === b) {
        const v = last.values[0]; if (v.type === 'Binary' && v.op === '+' && v.l.type === 'Name' && v.l._b === b && v.r.type === 'Number') step = v.r;
      }
      if (!step || !/^\d+$/.test(step.raw) || +step.raw === 0) continue;
      const inW = new Set(); walk(w, (x) => { if (x.type === 'Name' && x._b === b) inW.add(x); return true; });
      const own = new Set(); walk(last, (x) => { if (x.type === 'Name' && x._b === b) own.add(x); return true; });
      if ([...b.refs, ...b.writes].some((x) => !inW.has(x)) || b.writes.some((x) => !own.has(x))) continue;
      let bad = false;
      walk(w.body, (x) => { if (x.type === 'Continue' || (x.type === 'Func' && containsBinding(x, b))) bad = true; return !bad; });
      if (bad) continue;
      block.splice(k - 1, 2, { type: 'NumFor', var: { name: d.names[0].name, ty: d.names[0].ty }, start: d.values[0], stop, step: step.raw === '1' ? null : step, body: w.body.slice(0, -1) });
      k--; changed = true;
    }
  }
  return changed;
}

const METHOD_SERVICE = {
  GetPlayers: 'Players', GetPlayerByUserId: 'Players', GetPlayerFromCharacter: 'Players',
  JSONEncode: 'HttpService', JSONDecode: 'HttpService', GenerateGUID: 'HttpService', UrlEncode: 'HttpService', RequestAsync: 'HttpService', GetAsync: 'HttpService', PostAsync: 'HttpService',
  GetTagged: 'CollectionService', GetTags: 'CollectionService', HasTag: 'CollectionService',
  AddItem: 'Debris', BindAction: 'ContextActionService', UnbindAction: 'ContextActionService',
  IsKeyDown: 'UserInputService', GetMouseLocation: 'UserInputService', GetFocusedTextBox: 'UserInputService',
  GetRankInGroup: 'GroupService', PlayLocalSound: 'SoundService', SetCore: 'StarterGui', GetCore: 'StarterGui',
};
const MEMBER_SERVICE = {
  Heartbeat: 'RunService', RenderStepped: 'RunService', Stepped: 'RunService', LocalPlayer: 'Players', PlayerAdded: 'Players', PlayerRemoving: 'Players',
  InputBegan: 'UserInputService', InputEnded: 'UserInputService', InputChanged: 'UserInputService', TouchEnabled: 'UserInputService',
};
const lowerSmart = (s) => {
  if (/^[A-Z0-9_]+$/.test(s)) return s.toLowerCase();
  const m = /^([A-Z]+)([A-Z][a-z].*)$/.exec(s);
  if (m) return m[1].toLowerCase() + m[2];
  return s[0].toLowerCase() + s.slice(1);
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const phantom = (b) => b && b.kind === 'local' && b.decl.type === 'Local' && !b.decl.values.length && b.writes.length === 0 && b.refs.length > 0;
const unresolved = (n) => (!n._b && OBF.test(n.name)) || (n._b && OBF.test(n.name) && phantom(n._b));

function repairs(chunk, notes) {
  let info = analyze(chunk);
  for (const block of allBlocks(chunk)) {
    block.forEach((s, i) => {
      if (s.type !== 'Local' || s.names.length < 2 || s.values.length !== 1) return;
      const v = s.values[0];
      if (!(v.type === 'Call' && v.fn.type === 'Name' && v.fn.name === 'pcall' && !v.fn._b)) return;
      const okB = s._bs[0];
      for (let k = i + 1; k <= i + 2 && k < block.length; k++) {
        const st = block[k]; if (st.type !== 'If') continue;
        const c = st.clauses[0].cond; const cn = (c.type === 'Unary' && c.op === 'not') ? c.e : c;
        if (!(cn.type === 'Name' && cn._b === okB)) continue;
        let first = null;
        walk(st, (x) => {
          if (x.type === 'Name' && x !== cn && unresolved(x) && (first === null || first === x.name)) {
            first = x.name; notes.push(`guess: lost variable '${x.name}' (line ${x.line}) -> '${s.names[1].name}' (second result of pcall)`); x.name = s.names[1].name;
          }
          return true;
        });
        break;
      }
    });
  }
  info = analyze(chunk);
  const parents = buildParents(chunk);
  const svcFor = new Map();
  const nodesByName = new Map();
  walk(chunk, (x) => { if (x.type === 'Name' && !x._b && OBF.test(x.name)) { if (!nodesByName.has(x.name)) nodesByName.set(x.name, []); nodesByName.get(x.name).push(x); } return true; });
  for (const [nm, nodes] of nodesByName) {
    const set = new Set();
    for (const n of nodes) {
      const par = parents.get(n); if (!par || !par.p) continue;
      if (par.p.type === 'MethodCall' && par.p.obj === n && METHOD_SERVICE[par.p.name]) set.add(METHOD_SERVICE[par.p.name]);
      else if (par.p.type === 'Member' && par.p.obj === n && MEMBER_SERVICE[par.p.name]) set.add(MEMBER_SERVICE[par.p.name]);
      else set.add('?');
    }
    set.delete('?');
    if (set.size === 1) svcFor.set(nm, [...set][0]);
  }
  const inserts = [];
  for (const [nm, svc] of svcFor) {
    let target = null;
    for (const b of info.bindings) {
      if (!b.top || b.kind !== 'local') continue;
      const e = b.decl.values && b.decl.values[b.index] ? b.decl.values[b.index] : (b.writes[0] && b.writes[0]._wv);
      if (e && e.type === 'MethodCall' && e.name === 'GetService' && e.args[0] && e.args[0].type === 'String' && unq(e.args[0].raw) === svc) { target = b.name; break; }
    }
    if (!target) {
      target = lowerSmart(svc) + 'Service';
      if (!inserts.find((x) => x.name === target)) inserts.push({ name: target, svc });
    }
    for (const n of nodesByName.get(nm)) n.name = target;
    notes.push(`guess: undefined '${nm}' -> ${target} (inferred from the methods called on it: ${svc})`);
  }
  for (const ins of inserts.reverse()) {
    chunk.body.unshift({
      type: 'Local', names: [{ name: ins.name, ty: null }],
      values: [{ type: 'MethodCall', obj: { type: 'Name', name: 'game' }, name: 'GetService', args: [{ type: 'String', raw: JSON.stringify(ins.svc) }] }],
    });
  }
  info = analyze(chunk);
  for (const block of allBlocks(chunk)) {
    for (const d of block) {
      if (d.type !== 'Local' || d.values.length || !d._bs) continue;
      const ph = d._bs.filter((b) => phantom(b));
      if (ph.length !== 1) continue;
      const cands = block.filter((s) => s.type === 'Local' && s.names.length === 1 && s.values.length === 1 && s.values[0].type === 'Table' && !OBF.test(s.names[0].name));
      if (cands.length !== 1) continue;
      const to = cands[0].names[0].name;
      notes.push(`guess: lost variable '${ph[0].name}' -> '${to}' (the only table created in that function)`);
      for (const n of ph[0].refs) n.name = to;
    }
  }
}

function toVar(s) {
  if (!s) return null;
  s = String(s).replace(/^["'`]|["'`]$/g, '').replace(/[^A-Za-z0-9_]+/g, ' ').trim();
  if (!s) return null;
  let out = s.split(/\s+/).map((w, i) => (i ? cap(w) : w)).join('');
  out = lowerSmart(out);
  if (/^\d/.test(out)) out = '_' + out;
  return out;
}
const singular = (s) => {
  if (!s) return null;
  if (/ies$/.test(s)) return s.slice(0, -3) + 'y';
  if (/ss$/.test(s)) return null;
  if (/s$/.test(s) && s.length > 2) return s.slice(0, -1);
  return null;
};
const callName = (f) => (f.type === 'Name' ? f.name : (f.type === 'Member' && f.obj.type === 'Name' ? f.obj.name + '.' + f.name : null));
const stripE = (e) => { while (e && (e.type === 'Paren' || (e.type === 'Binary' && e.op === 'or'))) e = e.type === 'Paren' ? e.e : e.l; return e; };
const BUILTIN_NAMES = { 'os.clock': 'now', 'os.time': 'timestamp', 'string.format': 'text', 'tostring': 'text', 'tonumber': 'number', 'Vector3.new': 'vector', 'Vector2.new': 'vector', 'Color3.fromRGB': 'color', 'Color3.new': 'color', 'UDim2.new': 'size', 'UDim.new': 'size', 'CFrame.new': 'cframe', 'math.floor': 'floored', 'math.ceil': 'ceiled', 'math.abs': 'absolute', 'math.random': 'random', 'table.concat': 'text', 'string.sub': 'text', 'string.rep': 'text', 'task.spawn': 'thread', 'task.delay': 'thread', 'coroutine.create': 'thread', 'coroutine.wrap': 'thread' };
const EVENT_PARAMS = {
  PlayerAdded: ['player'], PlayerRemoving: ['player'], CharacterAdded: ['character'], CharacterRemoving: ['character'],
  Heartbeat: ['deltaTime'], RenderStepped: ['deltaTime'], Stepped: ['time', 'deltaTime'], Touched: ['otherPart'], TouchEnded: ['otherPart'],
  InputBegan: ['input', 'gameProcessed'], InputEnded: ['input', 'gameProcessed'], InputChanged: ['input', 'gameProcessed'],
  ChildAdded: ['child'], ChildRemoved: ['child'], DescendantAdded: ['descendant'], Changed: ['property'], OnServerEvent: ['player'],
  MouseButton1Click: [], Activated: ['input'], Died: [],
};
const MEMBER_HINT = { Character: 'player', UserId: 'player', DisplayName: 'player', Health: 'humanoid', MaxHealth: 'humanoid', Position: 'part', CFrame: 'part', Parent: 'instance', Magnitude: 'vector' };

function nameFromExpr(e0) {
  const e = stripE(e0); if (!e) return null;
  switch (e.type) {
    case 'Member': return toVar(e.name);
    case 'Name': return e._b && !OBF.test(e._b.name) ? e._b.name : (e._b ? null : (OBF.test(e.name) ? null : null));
    case 'String': return null;
    case 'Number': return null;
    case 'Unary': return e.op === '#' ? 'count' : null;
    case 'Call': {
      const f = e.fn; const cn = callName(f);
      if (cn === 'Instance.new' && e.args[0] && e.args[0].type === 'String') return toVar(unq(e.args[0].raw));
      if (f.type === 'Name') {
        const bf = f._b;
        if (bf && bf.kind === 'func') { const rn = retNameOf(bf); if (rn) return rn; if (/^create/i.test(bf.name) && e.args[0] && e.args[0].type === 'String') return toVar(unq(e.args[0].raw)); }
        if (!bf && /^create/i.test(f.name) && e.args[0] && e.args[0].type === 'String') return toVar(unq(e.args[0].raw));
      }
      if (cn && BUILTIN_NAMES[cn]) return BUILTIN_NAMES[cn];
      return null;
    }
    case 'MethodCall': {
      const m = e.name; const a0 = e.args[0] && e.args[0].type === 'String' ? unq(e.args[0].raw) : null;
      if (m === 'GetService' && a0) return toVar(a0) + 'Service';
      if (/^(FindFirstChild|WaitForChild|FindFirstDescendant|FindFirstAncestor|FindFirstChildOfClass|FindFirstChildWhichIsA)$/.test(m) && a0) return toVar(a0);
      if (m === 'Clone') return 'clone';
      if (m === 'GenerateGUID') return 'guid';
      if (m === 'JSONEncode') return 'json';
      if (m === 'JSONDecode') return 'decoded';
      if (/^Get[A-Z]/.test(m)) return toVar(m.slice(3));
      if (m === 'Connect' || m === 'Once') return 'connection';
      return null;
    }
    default: return null;
  }
}
function retNameOf(bf) {
  if (bf._ret !== undefined) return bf._ret;
  const func = bf.decl.func; const last = func.body[func.body.length - 1];
  let r = null;
  if (last && last.type === 'Return' && last.values.length === 1 && last.values[0].type === 'Name') {
    const rb = last.values[0]._b;
    if (rb && !OBF.test(rb.name)) r = rb.name;
  }
  bf._ret = r; return r;
}
function fnFeatures(func) {
  const f = { members: new Set(), methods: new Set(), strings: new Set(), calls: new Set(), vararg: func.vararg, creates: false };
  walk(func.body, (x) => {
    if (x.type === 'Member') f.members.add(x.name);
    if (x.type === 'MethodCall') f.methods.add(x.name);
    if (x.type === 'String') f.strings.add(unq(x.raw));
    if (x.type === 'Call') { const n = callName(x.fn); if (n) { f.calls.add(n); if (n === 'Instance.new' || /^create/i.test(n)) f.creates = true; } }
    return true;
  });
  const last = func.body[func.body.length - 1];
  f.ret = last && last.type === 'Return' && last.values.length === 1 ? last.values[0] : null;
  return f;
}
const FN_RULES = [
  [(f) => f.methods.has('Disconnect') && f.members.has('Connections'), 'disconnectAll'],
  [(f) => f.members.has('Connections') && f.calls.has('table.insert'), 'trackConnection'],
  [(f) => f.calls.has('print') && f.vararg && !f.ret, 'log'],
  [(f) => [...f.strings].some((s) => /%0?\d*d:%0?\d*d/.test(s)), 'formatTime'],
  [(f) => f.members.has('PlayerAdded'), 'bindPlayerEvents'],
  [(f) => f.members.has('CharacterAdded'), 'bindCharacterEvents'],
  [(f) => f.members.has('Initialized') && f.members.has('Heartbeat'), 'initialize'],
  [(f) => f.members.has('Initialized'), 'shutdown'],
  [(f) => f.members.has('Magnitude') && f.methods.has('GetPlayers'), 'getPlayersInRange'],
  [(f) => f.members.has('MaxDistance'), 'getNearbyPlayers'],
  [(f) => f.strings.has('UICorner'), 'addCorner'],
  [(f) => f.strings.has('UIStroke'), 'addStroke'],
  [(f) => f.strings.has('TextLabel') && !f.strings.has('TextButton'), 'createLabel'],
  [(f) => f.strings.has('TextButton'), 'createButton'],
];

function renamePass(chunk, notes) {
  const info = analyze(chunk); const parents = buildParents(chunk);
  const used = new Set([...KEYWORDS, ...RESERVED]);
  for (const k of info.globals.keys()) used.add(k);
  for (const b of info.bindings) if (!OBF.test(b.name)) used.add(b.name);
  const pick = (base) => {
    base = base || 'value'; if (KEYWORDS.has(base)) base += '_';
    let n = base, c = 2; while (used.has(n)) n = base + c++;
    used.add(n); return n;
  };
  const apply = (b, nn) => { if (nn !== b.name) { b.setName(nn); for (const r of b.refs) r.name = nn; for (const w of b.writes) w.name = nn; b.name = nn; } };
  const initOf = (b) => {
    if (b.decl.type === 'Local') {
      if (b.decl.values[b.index]) return b.decl.values[b.index];
      if (b.decl.values.length) return b.decl.values[b.decl.values.length - 1];
    }
    return b.writes[0] && b.writes[0]._wv ? b.writes[0]._wv : null;
  };
  const argParent = (n) => { let cur = n; let par = parents.get(cur); while (par && par.p && (par.p.type === 'Paren' || (par.p.type === 'Binary' && par.p.op === 'or' && par.p.l === cur))) { cur = par.p; par = parents.get(cur); } return par ? { node: cur, ...par } : null; };

  const guessLocal = (b) => {
    const init = initOf(b);
    if (b.decl.type === 'Local' && b.decl.values.length === 1 && b.decl.names.length > 1 && b.decl.values[0].type === 'Call' && callName(b.decl.values[0].fn) === 'pcall')
      return b.index === 0 ? 'success' : 'result';
    if (!init) return TEMP.test(b.name) ? 'temp' : 'value';
    const e = stripE(init);
    if (e.type === 'Table') {
      for (const r of b.refs) {
        const ap = argParent(r);
        if (ap && ap.p && ap.p.type === 'Call' && ap.k === 'args') {
          const cn = callName(ap.p.fn);
          if (cn === 'table.insert' && ap.i === 0) return 'list';
          if (cn && /create/i.test(cn) && ap.i === 1) return 'props';
          if (cn === 'ipairs' || cn === 'pairs') return 'list';
        }
      }
      return e.fields.length && e.fields.every((f) => f.kind !== 'pos') ? 'data' : 'list';
    }
    if (e.type === 'Func') return 'callback';
    if (e.type === 'Bool' || (e.type === 'Binary' && ['==', '~=', '<', '>', '<=', '>=', 'and'].includes(e.op))) return TEMP.test(b.name) ? 'flag' : 'flag';
    if (e.type === 'Number') return 'number';
    if (e.type === 'String') return 'text';
    return nameFromExpr(e) || (TEMP.test(b.name) ? 'temp' : 'value');
  };
  const guessParam = (b) => {
    const f = b.func;
    if (f) {
      const fp = parents.get(f);
      if (fp && fp.p && (fp.p.type === 'MethodCall') && fp.k === 'args' && (fp.p.name === 'Connect' || fp.p.name === 'Once') && fp.p.obj.type === 'Member') {
        const names = EVENT_PARAMS[fp.p.obj.name];
        if (names && names[b.index]) return names[b.index];
      }
    }
    for (const r of b.refs) {
      const ap = argParent(r); if (!ap || !ap.p) continue;
      const P = ap.p;
      if (P.type === 'Call' && ap.k === 'args') {
        const cn = callName(P.fn);
        if ((cn === 'pcall' || cn === 'xpcall' || cn === 'task.spawn' || cn === 'task.defer' || cn === 'task.delay') && ap.i === (cn === 'task.delay' ? 1 : 0)) return 'callback';
        if (cn === 'table.insert' && ap.i === 1) { const s = singular(nameFromExpr(P.args[0])); return s || 'item'; }
        if (cn && /create/i.test(cn)) { if (ap.i === 2) return 'parent'; if (ap.i === 1) return 'props'; }
        if (cn === 'ipairs' || cn === 'pairs') return 'list';
      }
      if (P.type === 'Call' && ap.k === 'fn') return 'callback';
      if (P.type === 'Member' && P.obj === ap.node && MEMBER_HINT[P.name]) return MEMBER_HINT[P.name];
      if (P.type === 'MethodCall' && P.obj === ap.node && /^(FindFirst|WaitForChild|GetChildren|GetDescendants|Clone|Destroy)/.test(P.name)) return 'instance';
      if (P.kind === 'named') return toVar(P.name);
      if (P.type === 'Assign' && ap.k === 'values') { const t = P.targets[ap.i]; if (t && t.type === 'Member') return toVar(t.name); }
    }
    return 'arg' + ((b.index || 0) + 1);
  };
  const guessFor = (b) => {
    const s = b.decl;
    if (s.type === 'NumFor') { for (const c of ['i', 'j', 'k', 'n']) if (!used.has(c)) return c; return 'i'; }
    const e = stripE(s.values[0]); let coll = null; let iter = null;
    if (e && e.type === 'Call' && e.fn.type === 'Name' && (e.fn.name === 'pairs' || e.fn.name === 'ipairs') && e.args[0]) {
      iter = e.fn.name; const a = stripE(e.args[0]); coll = nameFromExpr(a);
    }
    const sing = singular(coll);
    if (b.index === 0) return s.vars.length === 1 ? (sing || 'item') : (iter === 'ipairs' ? 'index' : 'key');
    if (b.index === 1) return sing || 'value';
    return 'extra';
  };

  for (const b of info.bindings) {
    if (b.kind === 'func' || !OBF.test(b.name)) continue;
    const g = b.kind === 'param' ? guessParam(b) : (b.kind === 'for' ? guessFor(b) : guessLocal(b));
    apply(b, pick(toVar(g)));
  }
  for (const b of info.bindings) {
    if (b.kind !== 'func' || !OBF.test(b.name)) continue;
    const func = b.decl.func; const f = fnFeatures(func);
    let nm = null;
    for (const [pred, name] of FN_RULES) { if (pred(f)) { nm = name; break; } }
    if (!nm) { const rn = retNameOf(b) ; if (rn) nm = (f.creates ? 'create' : 'get') + cap(rn); }
    apply(b, pick(nm || 'func'));
  }
}

const PREC = { 'or': 1, 'and': 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '~=': 3, '==': 3, '..': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '//': 7, '^': 10 };
const RIGHT = new Set(['..', '^']);
const PREFIX = new Set(['Name', 'Member', 'Index', 'Call', 'MethodCall', 'Paren']);

function makePrinter(opt) {
  const IND = opt.indent;
  const ind = (l) => IND.repeat(l);
  const prec = (e) => (e.type === 'Binary' ? PREC[e.op] : (e.type === 'Unary' ? 8 : (e.type === 'IfExpr' ? 0 : 99)));
  const prefix = (e, lvl) => { const s = ex(e, lvl); return PREFIX.has(e.type) ? s : '(' + s + ')'; };
  const params = (f) => f.params.map((p) => p.name + (p.ty ? ': ' + p.ty : '')).concat(f.vararg ? ['...'] : []).join(', ');
  function ex(e, lvl) {
    switch (e.type) {
      case 'Name': return e.name;
      case 'Nil': return 'nil';
      case 'Bool': return e.value ? 'true' : 'false';
      case 'Number': return e.raw;
      case 'String': return e.raw;
      case 'Vararg': return '...';
      case 'Func': {
        const head = at(e) + 'function' + (e.generics || '') + '(' + params(e) + ')' + (e.ret ? ': ' + e.ret : '');
        const body = block(e.body, lvl + 1);
        return body ? head + '\n' + body + '\n' + ind(lvl) + 'end' : head + ' end';
      }
      case 'Table': {
        if (!e.fields.length) return '{}';
        const items = e.fields.map((f) => (f.kind === 'named' ? f.name + ' = ' + ex(f.value, lvl + 1) : (f.kind === 'index' ? '[' + ex(f.key, lvl + 1) + '] = ' + ex(f.value, lvl + 1) : ex(f.value, lvl + 1))));
        const one = '{ ' + items.join(', ') + ' }';
        if (!one.includes('\n') && one.length <= 96) return one;
        return '{\n' + items.map((x) => ind(lvl + 1) + x + ',').join('\n') + '\n' + ind(lvl) + '}';
      }
      case 'Binary': {
        const p = PREC[e.op]; let l = ex(e.l, lvl), r = ex(e.r, lvl);
        const pl = prec(e.l), pr = prec(e.r);
        if (pl < p || (pl === p && RIGHT.has(e.op))) l = '(' + l + ')';
        if (pr < p || (pr === p && !RIGHT.has(e.op))) r = '(' + r + ')';
        return l + ' ' + e.op + ' ' + r;
      }
      case 'Unary': {
        let s = ex(e.e, lvl);
        if (prec(e.e) < 8 || (e.op === '-' && e.e.type === 'Unary' && e.e.op === '-')) s = '(' + s + ')';
        return e.op === 'not' ? 'not ' + s : e.op + s;
      }
      case 'Member': return prefix(e.obj, lvl) + '.' + e.name;
      case 'Index': return prefix(e.obj, lvl) + '[' + ex(e.key, lvl) + ']';
      case 'Call': return prefix(e.fn, lvl) + '(' + e.args.map((a) => ex(a, lvl)).join(', ') + ')';
      case 'MethodCall': return prefix(e.obj, lvl) + ':' + e.name + '(' + e.args.map((a) => ex(a, lvl)).join(', ') + ')';
      case 'Paren': return '(' + ex(e.e, lvl) + ')';
      case 'IfExpr': return 'if ' + ex(e.cond, lvl) + ' then ' + ex(e.a, lvl) + ' else ' + ex(e.b, lvl);
      default: throw new Error('cannot print ' + e.type);
    }
  }
  const at = (f) => (f.attrs && f.attrs.length ? f.attrs.join(' ') + ' ' : '');
  const list = (xs, lvl) => xs.map((x) => ex(x, lvl)).join(', ');
  function stmt(s, lvl) {
    const I = ind(lvl);
    switch (s.type) {
      case 'Local': {
        const names = s.names.map((n) => n.name + (n.ty ? ': ' + n.ty : '')).join(', ');
        return I + 'local ' + names + (s.values.length ? ' = ' + list(s.values, lvl) : '');
      }
      case 'LocalFunction': return I + at(s.func) + 'local function ' + s.name + fbody(s.func, lvl);
      case 'Function': return I + at(s.func) + 'function ' + ex(s.target, lvl) + (s.method ? ':' + s.method : '') + fbody(s.func, lvl);
      case 'Assign': return I + list(s.targets, lvl) + ' = ' + list(s.values, lvl);
      case 'CompoundAssign': return I + ex(s.target, lvl) + ' ' + s.op + '= ' + ex(s.value, lvl);
      case 'CallStat': { const t = ex(s.call, lvl); return I + (t[0] === '(' ? ';' : '') + t; }
      case 'If': {
        if (s.clauses.length === 1 && !s.elseBody && s.clauses[0].body.length === 1 && ['Return', 'Break', 'Continue'].includes(s.clauses[0].body[0].type)) {
          const t = stmt(s.clauses[0].body[0], 0);
          if (!t.includes('\n') && t.length < 60) return I + 'if ' + ex(s.clauses[0].cond, lvl) + ' then ' + t + ' end';
        }
        let out = '';
        s.clauses.forEach((c, i) => {
          out += (i ? I + 'elseif ' : I + 'if ') + ex(c.cond, lvl) + ' then\n';
          const b = block(c.body, lvl + 1); if (b) out += b + '\n';
        });
        if (s.elseBody) { out += I + 'else\n'; const b = block(s.elseBody, lvl + 1); if (b) out += b + '\n'; }
        return out + I + 'end';
      }
      case 'While': return I + 'while ' + ex(s.cond, lvl) + ' do\n' + bl(s.body, lvl) + I + 'end';
      case 'Repeat': return I + 'repeat\n' + bl(s.body, lvl) + I + 'until ' + ex(s.cond, lvl);
      case 'NumFor': return I + 'for ' + s.var.name + ' = ' + ex(s.start, lvl) + ', ' + ex(s.stop, lvl) + (s.step ? ', ' + ex(s.step, lvl) : '') + ' do\n' + bl(s.body, lvl) + I + 'end';
      case 'GenFor': return I + 'for ' + s.vars.map((v) => v.name).join(', ') + ' in ' + list(s.values, lvl) + ' do\n' + bl(s.body, lvl) + I + 'end';
      case 'Do': return I + 'do\n' + bl(s.body, lvl) + I + 'end';
      case 'Return': return I + 'return' + (s.values.length ? ' ' + list(s.values, lvl) : '');
      case 'Break': return I + 'break';
      case 'Continue': return I + 'continue';
      case 'Label': return I + '::' + s.name + '::';
      case 'Raw': return I + s.text;
      default: throw new Error('cannot print statement ' + s.type);
    }
  }
  const bl = (b, lvl) => { const t = block(b, lvl + 1); return t ? t + '\n' : ''; };
  function fbody(f, lvl) {
    const head = (f.generics || '') + '(' + params(f) + ')' + (f.ret ? ': ' + f.ret : '');
    const b = block(f.body, lvl + 1);
    return b ? head + '\n' + b + '\n' + ind(lvl) + 'end' : head + ' end';
  }
  function block(list_, lvl) {
    const out = []; let prevMulti = false, prevFn = false;
    list_.forEach((s, i) => {
      const t = stmt(s, lvl); const multi = t.includes('\n'); const isFn = s.type === 'LocalFunction' || s.type === 'Function';
      if (i > 0 && (isFn || prevFn || (lvl === 0 && (multi || prevMulti)))) out.push('');
      out.push(t); prevMulti = multi; prevFn = isFn;
    });
    return out.join('\n');
  }
  return { block, ex, stmt };
}

function decompile(src, opt = {}) {
  opt = Object.assign({ indent: '  ', rename: true, inline: true, guess: true, keepVm: false, inlineAll: false, keepVarargs: false, header: false, fold: true, loops: true }, opt);
  const notes = []; const warnings = [];
  src = src.replace(/^\uFEFF/, '').replace(/^#!.*\n/, '\n');
  const chunk = new Parser(src).parseChunk();

  if (!opt.keepVm) removeClyde(chunk, notes);
  simplify(chunk, opt);
  fixForward(chunk, notes);
  if (opt.guess) repairs(chunk, notes);
  for (let it = 0; it < 40; it++) {
    let ch = false;
    analyze(chunk); if (opt.inline && inlinePass(chunk, opt)) ch = true;
    analyze(chunk); if (hoistPass(chunk)) ch = true;
    analyze(chunk); if (cleanupPass(chunk)) ch = true;
    analyze(chunk); if (opt.loops && loopPass(chunk)) ch = true;
    simplify(chunk, opt);
    if (!ch) break;
  }
  simplify(chunk, opt); simplify(chunk, opt);
  if (opt.rename) renamePass(chunk, notes);

  const info = analyze(chunk);
  for (const [name, nodes] of info.globals) if (OBF.test(name)) warnings.push(`'${name}' is used (line ${nodes[0].line}) but never defined`);
  for (const b of info.bindings) if (phantom(b) && b.decl.type === 'Local') warnings.push(`'${b.name}' is read (line ${b.refs[0].line}) but never assigned (it is always nil)`);

  const printer = makePrinter(opt);
  let out = printer.block(chunk.body, 0) + '\n';
  if (opt.header) {
    const lines = ['-- Restored by luadecomp.js'];
    notes.forEach((n) => lines.push('--   * ' + n));
    if (warnings.length) { lines.push('-- WARNING: parts the original decompiler lost, fix them by hand:'); warnings.forEach((w) => lines.push('--   ! ' + w)); }
    out = lines.join('\n') + '\n\n' + out;
  }
  out = WATERMARK + '\n' + out;
  let valid = true, verr = '';
  try { new Parser(out).parseChunk(); } catch (e) { valid = false; verr = e.message; }
  return { code: out, notes, warnings, valid, error: verr };
}

function usage() {
  console.log(`luadecomp.js - Lua/Luau decompiler output restorer (Clyde VM remover)

Usage:
  node luadecomp.js <input.lua> [more files...] [options]
  cat in.lua | node luadecomp.js - -o out.lua

Options:
  -o, --out <file>     output file (default: <input>.restored.lua). Use "-" for stdout
  --indent <n|tab>     indentation: number of spaces or "tab"   (default 2)
  --no-rename          keep names such as v10 / p46
  --no-inline          do not merge temporaries (t60, t61 ...)
  --no-guess           disable guesses for lost variables (v0 -> service ...)
  --inline-all         also inline single-use named locals
  --keep-vm            do not remove Clyde VM helpers
  --keep-varargs       keep unused "..." parameters
  --no-fold            do not fold constants (string.char, "\\72\\101", "a".."b", 1+2)
  --no-loops           do not turn while-loops into numeric for-loops
  --header             add a comment header (what was restored + warnings) after the watermark
  -q, --quiet          only print errors
  -v, --version        print version
  -h, --help           this help`);
}

function main(argv) {
  const files = []; const opt = {}; let out = null; let quiet = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '-h': case '--help': usage(); return 0;
      case '-o': case '--out': out = argv[++i]; break;
      case '--indent': { const v = argv[++i]; opt.indent = v === 'tab' ? '\t' : ' '.repeat(Math.max(1, parseInt(v, 10) || 2)); break; }
      case '--no-rename': opt.rename = false; break;
      case '--no-inline': opt.inline = false; break;
      case '--no-guess': opt.guess = false; break;
      case '--inline-all': opt.inlineAll = true; break;
      case '--keep-vm': opt.keepVm = true; break;
      case '--keep-varargs': opt.keepVarargs = true; break;
      case '--no-fold': opt.fold = false; break;
      case '--no-loops': opt.loops = false; break;
      case '-v': case '--version': console.log('luadecomp.js 2.0'); return 0;
      case '--header': opt.header = true; break;
      case '--no-header': opt.header = false; break;
      case '-q': case '--quiet': quiet = true; break;
      default: files.push(a);
    }
  }
  if (!files.length) { usage(); return 1; }
  const expand = (f) => {
    let st; try { st = fs.statSync(f); } catch (e) { return [f]; }
    if (!st.isDirectory()) return [f];
    return fs.readdirSync(f).sort().flatMap((n) => {
      const full = path.join(f, n);
      if (fs.statSync(full).isDirectory()) return expand(full);
      return /\.(lua|luau|txt)$/i.test(n) && !/\.restored\./.test(n) ? [full] : [];
    });
  };
  files.splice(0, files.length, ...files.flatMap(expand));
  if (!files.length) { console.error('no input files found'); return 1; }
  let status = 0;
  for (const f of files) {
    let src;
    try { src = f === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(f, 'utf8'); }
    catch (e) { console.error(`cannot read ${f}: ${e.message}`); status = 1; continue; }
    let res;
    try { res = decompile(src, opt); }
    catch (e) { console.error(`[${f}] ${e.message}`); status = 1; continue; }
    let dest = out;
    if (!dest || files.length > 1) {
      if (f === '-') dest = '-';
      else { const p = path.parse(f); dest = path.join(p.dir, p.name + '.restored' + (p.ext || '.lua')); if (out && files.length > 1) dest = path.join(out, p.name + '.restored' + (p.ext || '.lua')); }
    }
    if (dest === '-') process.stdout.write(res.code);
    else { fs.mkdirSync(path.dirname(path.resolve(dest)), { recursive: true }); fs.writeFileSync(dest, res.code); }
    if (!quiet) {
      console.error(`[${f}] -> ${dest === '-' ? 'stdout' : dest}`);
      res.notes.forEach((n) => console.error('  - ' + n));
      res.warnings.forEach((w) => console.error('  ! ' + w));
      console.error(res.valid ? '  OK: output re-parsed successfully' : `  !! output failed re-parse: ${res.error}`);
    }
    if (!res.valid) status = 2;
  }
  return status;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { decompile, Parser, lex, WATERMARK };
