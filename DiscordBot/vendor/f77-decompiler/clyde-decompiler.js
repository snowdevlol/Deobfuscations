#!/usr/bin/env node
'use strict';
/*
 * Clyde Decompiler - Lua / Luau restorer & cleaner (Node.js, zero dependencies)
 *
 *  - removes Clyde VM helpers (__clyde_vm_*) and inlines their operators
 *  - removes decompiler artifacts: "(x or nil)", ";(", bare trailing returns, "..." params
 *  - inlines temporaries (t123), folds table constructors, merges declarations
 *  - hoists services / settings to the top, fixes forward references
 *  - restores readable names for functions, variables and parameters
 *  - repairs lost variables (pcall results, service objects, accumulators)
 *  - re-indents the result
 */
const fs = require('fs');
const path = require('path');

const VERSION = '1.0.0';

/* ------------------------------------------------------------------ constants */
const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const OPEN_KW = new Set(['function', 'if', 'for', 'while', 'repeat', 'do']);
const GEN = /^[tvp]\d+$/;
const GEN_T = /^t\d+$/;
const BIN = new Set(['+', '-', '*', '/', '%', '^', '..', '==', '~=', '<', '>', '<=', '>=', '//']);
const CONT = new Set(['+', '-', '*', '/', '%', '^', '..', '==', '~=', '<', '>', '<=', '>=', '//', '=', ',', '.', ':', '#']);
const RESERVED = new Set([...KEYWORDS, 'print', 'type', 'typeof', 'string', 'table', 'math', 'os', 'game', 'workspace', 'script', 'tostring', 'tonumber', 'pairs', 'ipairs', 'next', 'select', 'pcall', 'xpcall', 'error', 'assert', 'warn', 'require', 'task', 'wait', 'spawn', 'delay', 'tick', 'time', 'Instance', 'Enum', 'Vector3', 'Vector2', 'CFrame', 'Color3', 'UDim', 'UDim2', 'setmetatable', 'getmetatable', 'rawget', 'rawset', 'unpack', 'coroutine', 'utf8', 'bit32', 'debug', 'shared', 'settings', '_G', 'self', 'continue', 'value', 'result']);
RESERVED.delete('value'); RESERVED.delete('result');
const GLOBAL_OK = new Set(['game', 'workspace', 'Color3', 'Vector3', 'Vector2', 'UDim', 'UDim2', 'CFrame', 'Enum', 'Instance', 'os', 'math', 'string', 'table', 'tostring', 'tonumber', 'tick', 'time', 'Random', 'BrickColor', 'TweenInfo', 'NumberRange', 'NumberSequence', 'ColorSequence', 'Rect', 'Region3', 'Ray', 'script', 'shared', 'typeof', 'type', 'pairs', 'ipairs', 'next', 'select', 'setmetatable', 'getmetatable', 'Axes', 'Faces', 'PhysicalProperties']);
const META_OPS = { __add: ['+', 2], __sub: ['-', 2], __mul: ['*', 2], __div: ['/', 2], __mod: ['%', 2], __pow: ['^', 2], __concat: ['..', 2], __idiv: ['//', 2], __eq: ['==', 2], __lt: ['<', 2], __le: ['<=', 2], __unm: ['-', 1], __len: ['#', 1] };
const DEFAULT_OPS = { 68: '+', 69: '-', 70: '*', 71: '/', 72: '%', 73: '^', 74: '..' };

const METHOD_SERVICE = {
  GetPlayers: 'Players', GetPlayerByUserId: 'Players', GetPlayerFromCharacter: 'Players',
  JSONEncode: 'HttpService', JSONDecode: 'HttpService', GenerateGUID: 'HttpService', UrlEncode: 'HttpService',
  GetTagged: 'CollectionService', AddTag: 'CollectionService', HasTag: 'CollectionService', RemoveTag: 'CollectionService',
  IsKeyDown: 'UserInputService', GetMouseLocation: 'UserInputService', IsMouseButtonPressed: 'UserInputService',
  Create: 'TweenService', FireServer: null,
};

const EVENT_PARAMS = {
  Heartbeat: ['deltaTime'], RenderStepped: ['deltaTime'], Stepped: ['time', 'deltaTime'], PreRender: ['deltaTime'], PostSimulation: ['deltaTime'],
  PlayerAdded: ['player'], PlayerRemoving: ['player'], CharacterAdded: ['character'], CharacterRemoving: ['character'],
  ChildAdded: ['child'], ChildRemoved: ['child'], DescendantAdded: ['descendant'], DescendantRemoving: ['descendant'],
  InputBegan: ['input', 'gameProcessed'], InputEnded: ['input', 'gameProcessed'], InputChanged: ['input', 'gameProcessed'],
  Touched: ['hit'], Changed: ['value'],
};

const FUNC_RULES = [
  [/PlayerAdded[\s\S]*PlayerRemoving/, 'bindPlayerEvents'],
  [/CharacterAdded/, 'bindCharacterEvents'],
  [/GenerateGUID/, 'buildSessionReport'],
  [/GetDescendants\s*\(/, 'getWorkspaceStats'],
  [/Initialized\s*=\s*true/, 'startSystem'],
  [/Initialized\s*=\s*false/, 'stopSystem'],
  [/"ScreenGui"/, 'createInterface'],
  [/"Status: "/, 'updateStatusLabels'],
  [/%02d:%02d/, 'formatTime'],
  [/"UICorner"/, 'addCorner'],
  [/"UIStroke"/, 'addStroke'],
  [/"TextButton"/, 'createButton'],
  [/"TextLabel"/, 'createLabel'],
  [/"ImageLabel"/, 'createImage'],
  [/Disconnect\s*\(/, 'disconnectAll'],
  [/table\.insert\([^)]*Connections/, 'trackConnection'],
  [/print\(\s*"\[System\]"/, 'debugLog'],
  [/FindFirstChildOfClass\(\s*"Humanoid"\s*\)/, 'getHumanoid'],
  [/FindFirstChild\(\s*"HumanoidRootPart"\s*\)/, 'getRootPart'],
  [/DisplayName\s*=/, 'getPlayerData'],
  [/table\.sort\([\s\S]*Distance/, 'getPlayersInRange'],
  [/MaxDistance/, 'getNearbyPlayers'],
];

/* ------------------------------------------------------------------ lexer */
function lex(src) {
  const toks = []; const n = src.length; let i = 0, line = 1;
  const NUM = /0[xX][0-9a-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?/y;
  const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
  const add = (t, s, e) => {
    const text = src.slice(s, e); let nl = 0;
    for (let k = 0; k < text.length; k++) if (text.charCodeAt(k) === 10) nl++;
    toks.push({ t, v: text, s, e, line, eline: line + nl }); line += nl; i = e;
  };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '-' && src[i + 1] === '-') {
      let j = i + 2; const m = src[j] === '[' ? /^\[(=*)\[/.exec(src.slice(j, j + 40)) : null;
      if (m) { const close = ']' + m[1] + ']'; const k = src.indexOf(close, j + m[0].length); j = k < 0 ? n : k + close.length; }
      else { while (j < n && src[j] !== '\n') j++; }
      add('comment', i, j); continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < n) { const d = src[j]; if (d === '\\') { j += 2; continue; } if (d === c) { j++; break; } if (d === '\n' && c !== '`') break; j++; }
      add('str', i, Math.min(j, n)); continue;
    }
    if (c === '[') {
      const m = /^\[(=*)\[/.exec(src.slice(i, i + 40));
      if (m) { const close = ']' + m[1] + ']'; const k = src.indexOf(close, i + m[0].length); add('str', i, k < 0 ? n : k + close.length); continue; }
    }
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      NUM.lastIndex = i; const m = NUM.exec(src);
      if (m) { add('num', i, i + m[0].length); continue; }
    }
    if (/[A-Za-z_]/.test(c)) { NAME.lastIndex = i; const m = NAME.exec(src); add(KEYWORDS.has(m[0]) ? 'kw' : 'name', i, i + m[0].length); continue; }
    const three = src.substr(i, 3), two = src.substr(i, 2);
    if (three === '...' || three === '..=') { add('op', i, i + 3); continue; }
    if (['..', '==', '~=', '<=', '>=', '::', '//', '+=', '-=', '*=', '/=', '%=', '^=', '->'].includes(two)) { add('op', i, i + 2); continue; }
    add('op', i, i + 1);
  }
  return toks;
}

function analyze(sig) {
  const n = sig.length;
  const match = new Array(n).fill(-1), blockOf = new Array(n).fill(-1), funcOf = new Array(n).fill(-1), brk = new Array(n).fill('');
  const bs = [], bk = [], fst = []; let pending = 0;
  for (let i = 0; i < n; i++) {
    const t = sig[i], v = t.v;
    blockOf[i] = bs.length ? bs[bs.length - 1].i : -1;
    funcOf[i] = fst.length ? fst[fst.length - 1] : -1;
    brk[i] = bk.length ? sig[bk[bk.length - 1]].v : '';
    if (t.t === 'kw') {
      if (v === 'function' || v === 'if' || v === 'repeat' || v === 'for' || v === 'while') {
        bs.push({ i, k: v }); if (v === 'function') fst.push(i); if (v === 'for' || v === 'while') pending++;
      } else if (v === 'do') { if (pending > 0) pending--; else bs.push({ i, k: 'do' }); }
      else if (v === 'end' || v === 'until') {
        const o = bs.pop();
        if (o) { match[o.i] = i; match[i] = o.i; if (o.k === 'function') fst.pop(); }
      }
    } else if (t.t === 'op') {
      if (v === '(' || v === '[' || v === '{') bk.push(i);
      else if (v === ')' || v === ']' || v === '}') { const o = bk.pop(); if (o !== undefined) { match[o] = i; match[i] = o; } }
    }
  }
  return { match, blockOf, funcOf, brk };
}

function prep(src) {
  const toks = lex(src);
  const sig = toks.filter(t => t.t !== 'comment');
  return { toks, sig, A: analyze(sig) };
}

/* ------------------------------------------------------------------ helpers */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isOpenTok = t => (t.t === 'op' && (t.v === '(' || t.v === '[' || t.v === '{')) || (t.t === 'kw' && OPEN_KW.has(t.v));
const isField = (sig, i) => i > 0 && sig[i - 1].t === 'op' && (sig[i - 1].v === '.' || sig[i - 1].v === ':');
function isKey(sig, A, i) {
  const p = sig[i - 1], nx = sig[i + 1];
  return A.brk[i] === '{' && nx && nx.t === 'op' && nx.v === '=' && p && p.t === 'op' && (p.v === '{' || p.v === ',' || p.v === ';');
}
const isName = (sig, A, i, v) => sig[i].t === 'name' && (v === undefined || sig[i].v === v) && !isField(sig, i) && !isKey(sig, A, i);
const lineStartOf = (src, pos) => src.lastIndexOf('\n', pos - 1) + 1;
const lineEndOf = (src, pos) => { const k = src.indexOf('\n', pos); return k < 0 ? src.length : k + 1; };

function applyEdits(src, edits) {
  edits.sort((a, b) => a.s - b.s || a.e - b.e);
  let out = '', pos = 0;
  for (const e of edits) { if (e.s < pos) continue; out += src.slice(pos, e.s) + e.text; pos = e.e; }
  return out + src.slice(pos);
}

function mapCode(src, fn) {
  const toks = lex(src); let out = '', pos = 0;
  for (const t of toks) if (t.t === 'str' || t.t === 'comment') { out += fn(src.slice(pos, t.s)) + t.v; pos = t.e; }
  return out + fn(src.slice(pos));
}

function exprEnd(sig, A, a) {
  let j = a;
  for (; ;) {
    const t = sig[j];
    if (isOpenTok(t) && A.match[j] > j) j = A.match[j];
    const nx = sig[j + 1];
    if (!nx) return j;
    if (nx.line > sig[j].eline) {
      const cur = sig[j], isc = x => (x.t === 'op' && CONT.has(x.v)) || (x.t === 'kw' && (x.v === 'and' || x.v === 'or' || x.v === 'not'));
      if (isc(cur) || isc(nx)) { j++; continue; }
      return j;
    }
    j++;
  }
}

function splitArgs(src, sig, A, from, to) {
  const out = []; if (from > to) return out;
  let st = from, j = from;
  while (j <= to) {
    const t = sig[j];
    if (isOpenTok(t) && A.match[j] > j) j = A.match[j];
    else if (t.t === 'op' && t.v === ',') { if (st <= j - 1) out.push(src.slice(sig[st].s, sig[j - 1].e)); st = j + 1; }
    j++;
  }
  if (st <= to) out.push(src.slice(sig[st].s, sig[to].e));
  return out;
}

function hasTopOp(x) {
  const { sig, A } = prep(x);
  for (let j = 0; j < sig.length; j++) {
    const t = sig[j];
    if (isOpenTok(t) && A.match[j] > j) { j = A.match[j]; continue; }
    if (t.t === 'op' && (BIN.has(t.v) || t.v === '#')) return true;
    if (t.t === 'kw' && (t.v === 'and' || t.v === 'or' || t.v === 'not')) return true;
  }
  return false;
}
const needsWrap = x => hasTopOp(x) && !/^-?\d[\d.]*$/.test(x.trim());

function hasCalls(sig, a, b) {
  for (let k = a + 1; k <= b; k++) {
    if (sig[k].t === 'op' && sig[k].v === '(') { const p = sig[k - 1]; if (p.t === 'name' || p.v === ')' || p.v === ']') return true; }
  }
  return false;
}

function balancedSingle(text) {
  const { sig, A } = prep(text);
  return sig.every((t, i) => !(isOpenTok(t) || (t.t === 'op' && (t.v === ')' || t.v === ']' || t.v === '}'))) || A.match[i] >= 0);
}
function usesName(text, name) {
  const { sig, A } = prep(text);
  return sig.some((t, i) => isName(sig, A, i, name));
}
const firstTokOnLine = (sig, u) => { let j = u; while (j > 0 && sig[j - 1].line === sig[u].line) j--; return j; };

/* ------------------------------------------------------------------ 1. Clyde VM */
function learnOps(src, prefix, ctx) {
  const ops = new Map(); const { sig, A } = prep(src);
  const re = new RegExp('^' + esc(prefix) + 'op\\d+$');
  for (let i = 0; i < sig.length - 4; i++) {
    if (sig[i].v !== 'local' || sig[i + 1].v !== 'function' || sig[i + 2].t !== 'name' || !re.test(sig[i + 2].v)) continue;
    const f = i + 1, name = sig[i + 2].v, end = A.match[f]; if (end < 0) continue;
    const p = i + 3; let op = null, nargs = 2;
    const a = sig[end - 1], b = sig[end - 2], c = sig[end - 3], d = sig[end - 4];
    if (d && d.v === 'return' && b.t === 'op' && BIN.has(b.v) && c.t === 'name' && a.t === 'name') { op = b.v; nargs = 2; }
    else if (c && c.v === 'return' && (b.v === '-' || b.v === '#' || b.v === 'not')) { op = b.v; nargs = 1; }
    else {
      const body = src.slice(sig[p].e, sig[end].s); const m = /"(__\w+)"/.exec(body);
      if (m && META_OPS[m[1]]) { op = META_OPS[m[1]][0]; nargs = META_OPS[m[1]][1]; }
    }
    if (op) ops.set(name, { op, nargs });
  }
  const callRe = new RegExp(esc(prefix) + 'op(\\d+)', 'g'); let m;
  while ((m = callRe.exec(src))) {
    const nm = prefix + 'op' + m[1];
    if (!ops.has(nm) && DEFAULT_OPS[m[1]]) { ops.set(nm, { op: DEFAULT_OPS[m[1]], nargs: 2 }); ctx.warnings.push('Operator helper ' + nm + ' is not defined in the file; guessed "' + DEFAULT_OPS[m[1]] + '"'); }
  }
  return ops;
}

function inlineOps(src, ops, ctx) {
  if (!ops.size) return src;
  const { sig, A } = prep(src); const edits = [];
  for (let i = 0; i < sig.length - 2; i++) {
    const t = sig[i];
    if (t.t !== 'name' || !ops.has(t.v) || sig[i + 1].v !== '(' || isField(sig, i)) continue;
    const close = A.match[i + 1]; if (close < 0) continue;
    const o = ops.get(t.v);
    const args = splitArgs(src, sig, A, i + 2, close - 1);
    if (args.length !== o.nargs) continue;
    const a = args.map(x => inlineOps(x, ops, ctx).trim());
    const w = x => (needsWrap(x) ? '(' + x + ')' : x);
    let text = o.nargs === 2 ? w(a[0]) + ' ' + o.op + ' ' + w(a[1]) : o.op + (o.op === 'not' ? ' ' : '') + w(a[0]);
    const prev = sig[i - 1], next = sig[close + 1];
    const okPrev = !prev || (prev.t === 'op' && ['=', '(', ',', '{'].includes(prev.v)) || (prev.t === 'kw' && prev.v === 'return');
    const okNext = !next || next.line > sig[close].eline || (next.t === 'op' && [',', ')', '}', ';'].includes(next.v));
    if (!(okPrev && okNext)) text = '(' + text + ')';
    edits.push({ s: t.s, e: sig[close].e, text }); ctx.stats.vmOps++;
    i = close;
  }
  return applyEdits(src, edits);
}

function removeVmHelpers(src, prefix, ctx) {
  const { sig, A } = prep(src); const edits = [];
  for (let i = 0; i < sig.length - 3; i++) {
    if (!(sig[i].t === 'kw' && sig[i].v === 'local' && A.blockOf[i] === -1)) continue;
    let name = null, endIdx = -1;
    if (sig[i + 1].v === 'function') { name = sig[i + 2].v; endIdx = A.match[i + 1]; }
    else if (sig[i + 1].t === 'name' && sig[i + 2].v === '=') { name = sig[i + 1].v; endIdx = sig[i + 3].v === 'function' ? A.match[i + 3] : exprEnd(sig, A, i + 3); }
    if (name && name.startsWith(prefix) && endIdx > 0) {
      edits.push({ s: lineStartOf(src, sig[i].s), e: lineEndOf(src, sig[endIdx].e), text: '' });
      ctx.stats.vmHelpers++; i = endIdx;
    }
  }
  let out = applyEdits(src, edits);
  const left = out.match(new RegExp(esc(prefix) + '\\w+', 'g'));
  if (left) ctx.warnings.push('Unresolved VM references left: ' + [...new Set(left)].join(', '));
  return out;
}

/* ------------------------------------------------------------------ 2. decompiler artifacts */
function stripParens(src) {
  for (let round = 0; round < 4; round++) {
    const { sig } = prep(src); const edits = [];
    for (let i = 0; i < sig.length - 2; i++) {
      if (!(sig[i].t === 'op' && sig[i].v === '(') || sig[i + 1].t !== 'name') continue;
      let j = i + 2;
      while (sig[j] && sig[j].v === '.' && sig[j + 1] && sig[j + 1].t === 'name') j += 2;
      if (!sig[j] || sig[j].v !== ')') continue;
      const prev = sig[i - 1];
      const lineStart = !prev || prev.eline < sig[i].line;
      if (!lineStart && prev && (prev.t === 'name' || prev.t === 'str' || (prev.t === 'op' && [')', ']', '}'].includes(prev.v)))) continue;
      edits.push({ s: sig[i].s, e: sig[i].e, text: '' }, { s: sig[j].s, e: sig[j].e, text: '' });
      i = j;
    }
    if (!edits.length) break;
    src = applyEdits(src, edits);
  }
  return src;
}

function cleanArtifacts(src) {
  src = mapCode(src, c => c
    .replace(/(?<![\w)\]}"']\s*)\(\s*([A-Za-z_][\w.]*)\s+or\s+nil\s*\)/g, (m, x) => (x === 'false' || x === 'nil' ? m : x))
    .replace(/(\bif|\belseif|\breturn|\bnot|\bwhile|\buntil|[(,={])(\s*)([A-Za-z_][\w.]*)\s+or\s+nil\b(?!\s*(?:and|or)\b)/g, (m, p, s, x) => (x === 'false' || x === 'nil' ? m : p + s + x)));
  src = stripParens(src);
  return src.replace(/^([ \t]*);[ \t]*(?=[A-Za-z_])/gm, '$1');
}

function removeTrailingReturns(src) {
  const { sig, A } = prep(src); const edits = [];
  const kill = t => {
    const ls = lineStartOf(src, t.s), le = lineEndOf(src, t.e);
    if (!src.slice(ls, t.s).trim() && !src.slice(t.e, le).trim()) edits.push({ s: ls, e: le, text: '' });
    else edits.push({ s: t.s, e: t.e, text: '' });
  };
  for (let i = 0; i < sig.length; i++) {
    if (!(sig[i].t === 'kw' && sig[i].v === 'return')) continue;
    const nx = sig[i + 1];
    if (!nx) { if (A.blockOf[i] === -1) kill(sig[i]); continue; }
    if (nx.t === 'kw' && nx.v === 'end' && A.match[i + 1] >= 0 && sig[A.match[i + 1]].v === 'function') kill(sig[i]);
  }
  return applyEdits(src, edits);
}

/* ------------------------------------------------------------------ 3. temporaries */
const MULTI_RE = /^(pcall|xpcall|select|unpack|table\.unpack|string\.gsub|string\.find|string\.match|coroutine\.\w+)\(/;

function inlineTemps(src, ctx) {
  for (let pass = 0; pass < 300; pass++) {
    const { sig, A } = prep(src); const n = sig.length;
    const occ = new Map();
    for (let i = 0; i < n; i++) if (sig[i].t === 'name' && GEN_T.test(sig[i].v) && isName(sig, A, i)) { if (!occ.has(sig[i].v)) occ.set(sig[i].v, []); occ.get(sig[i].v).push(i); }
    const touched = new Set(); const edits = [];
    for (let i = 0; i < n - 3; i++) {
      if (!(sig[i].t === 'kw' && sig[i].v === 'local' && sig[i + 1].t === 'name' && GEN_T.test(sig[i + 1].v) && sig[i + 2].t === 'op' && sig[i + 2].v === '=')) continue;
      if (i > 0 && sig[i - 1].eline >= sig[i].line) continue;
      const name = sig[i + 1].v, list = occ.get(name);
      if (!list || list.length !== 2 || list[0] !== i + 1) continue;
      const e = exprEnd(sig, A, i + 3);
      if (sig[e].eline !== sig[i].line || (sig[e + 1] && sig[e + 1].line === sig[i].line)) continue;
      let bad = false;
      for (let k = i + 3; k <= e; k++) if ((sig[k].t === 'kw' && sig[k].v === 'function') || sig[k].v === '...') { bad = true; break; }
      if (bad) continue;
      const u = list[1];
      if (u <= e || A.funcOf[u] !== A.funcOf[i]) continue;
      const declLine = sig[i].line, useLine = sig[u].line;
      if (useLine <= declLine || useLine - declLine > 16) continue;
      let clash = false; for (let l = declLine; l <= useLine; l++) if (touched.has(l)) clash = true; if (clash) continue;
      const first = firstTokOnLine(sig, u);
      if (sig[first].t === 'kw' && ['while', 'until', 'elseif', 'else'].includes(sig[first].v)) continue;
      if (first === u && sig[u + 1] && sig[u + 1].t === 'op' && (sig[u + 1].v === '=' || sig[u + 1].v === ',')) continue;
      const bare = e === i + 3 && sig[e].t === 'name';
      const calls = hasCalls(sig, i + 3, e);
      let ok = true, k = e + 1;
      while (k < n && sig[k].line < useLine) {
        const ls = k, L = sig[k].line; let le = k; while (le + 1 < n && sig[le + 1].line === L) le++;
        const tempDecl = sig[ls].t === 'kw' && sig[ls].v === 'local' && sig[ls + 1] && GEN.test(sig[ls + 1].v) && sig[ls + 2] && sig[ls + 2].v === '=';
        let allowed = false;
        if (tempDecl) allowed = !(calls && hasCalls(sig, ls + 3, le));
        else if (bare && sig[ls].t === 'name') {
          let q = ls; while (q + 2 <= le && sig[q + 1].v === '.' && sig[q + 2].t === 'name') q += 2;
          if (sig[q + 1] && sig[q + 1].t === 'op' && sig[q + 1].v === '=' && sig[ls].v !== sig[e].v) allowed = true;
        }
        if (!allowed) { ok = false; break; }
        k = le + 1;
      }
      if (!ok) continue;
      if (calls) {
        const st = []; let completed = 0, shortc = false;
        for (let q = first; q < u; q++) {
          const t = sig[q];
          if (t.t === 'kw' && (t.v === 'and' || t.v === 'or')) shortc = true;
          if (t.t === 'op' && t.v === '(') st.push(q > 0 && (sig[q - 1].t === 'name' || sig[q - 1].v === ')' || sig[q - 1].v === ']'));
          else if (t.t === 'op' && t.v === ')') { if (st.pop()) completed++; }
        }
        if (completed > 0 || shortc) continue;
      }
      let text = src.slice(sig[i + 3].s, sig[e].e);
      const prev = sig[u - 1], next = sig[u + 1];
      const eol = !next || next.line > sig[u].eline;
      let wrap = false;
      if (hasTopOp(text)) {
        const okPrev = prev && ((prev.t === 'op' && ['=', '(', ',', '{'].includes(prev.v)) || (prev.t === 'kw' && prev.v === 'return'));
        const okNext = eol || (next.t === 'op' && [',', ')', '}', ';'].includes(next.v));
        wrap = !(okPrev && okNext);
      } else if (MULTI_RE.test(text)) {
        wrap = (eol || (next.t === 'op' && next.v === ')')) && prev && ((prev.t === 'op' && (prev.v === '(' || prev.v === ',')) || (prev.t === 'kw' && prev.v === 'return'));
      }
      if (wrap) text = '(' + text + ')';
      const lineLen = lineEndOf(src, sig[u].e) - lineStartOf(src, sig[u].s);
      if (lineLen - name.length + text.length > 150 && text.length > 20) continue;
      edits.push({ s: sig[u].s, e: sig[u].e, text }, { s: lineStartOf(src, sig[i].s), e: lineEndOf(src, sig[e].e), text: '' });
      for (let l = declLine; l <= useLine; l++) touched.add(l);
      ctx.stats.inlined++;
    }
    if (!edits.length) break;
    src = applyEdits(src, edits);
  }
  return src;
}

function inlineAliases(src, ctx) {
  for (let pass = 0; pass < 100; pass++) {
    const { sig, A } = prep(src); const n = sig.length; const occ = new Map();
    for (let i = 0; i < n; i++) if (sig[i].t === 'name' && GEN_T.test(sig[i].v) && isName(sig, A, i)) { if (!occ.has(sig[i].v)) occ.set(sig[i].v, []); occ.get(sig[i].v).push(i); }
    const edits = []; const used = new Set();
    for (let i = 0; i < n - 4; i++) {
      if (!(sig[i].t === 'kw' && sig[i].v === 'local' && sig[i + 1].t === 'name' && GEN_T.test(sig[i + 1].v) && sig[i + 2].v === '=' && sig[i + 3].t === 'name')) continue;
      if (sig[i + 4] && sig[i + 4].line === sig[i].line) continue;
      if (i > 0 && sig[i - 1].eline >= sig[i].line) continue;
      const list = occ.get(sig[i + 1].v); if (!list || list.length < 3) continue;
      const uses = list.slice(1), target = sig[i + 3].v;
      const block = A.blockOf[i], end = block < 0 ? n - 1 : A.match[block];
      if (uses.some(u => u <= i + 3 || u > end || (sig[u + 1] && sig[u + 1].t === 'op' && sig[u + 1].v === '='))) continue;
      let bad = false;
      for (let k = i + 4; k <= uses[uses.length - 1]; k++) if (sig[k].t === 'name' && sig[k].v === target && sig[k + 1] && sig[k + 1].t === 'op' && (sig[k + 1].v === '=' || sig[k + 1].v === ',') && !isField(sig, k)) bad = true;
      if (bad) continue;
      const ls = sig[i].line; if (used.has(ls)) continue; used.add(ls);
      for (const u of uses) edits.push({ s: sig[u].s, e: sig[u].e, text: target });
      edits.push({ s: lineStartOf(src, sig[i].s), e: lineEndOf(src, sig[i + 3].e), text: '' });
      ctx.stats.inlined++;
    }
    if (!edits.length) break;
    src = applyEdits(src, edits);
  }
  return src;
}

function splitTableBody(body) {
  const { sig, A } = prep(body);
  if (!sig.length || sig[0].v !== '{' || A.match[0] !== sig.length - 1) return null;
  if (sig.some(t => t.t === 'op' && t.v === ';')) return null;
  return splitArgs(body, sig, A, 1, sig.length - 2);
}

function foldTables(src, ctx) {
  const lines = src.split('\n'); let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)local\s+([A-Za-z_]\w*)\s*=\s*(\{.*\})\s*$/.exec(lines[i]);
    if (!m) continue;
    const ind = m[1], name = m[2], body = m[3];
    if (/\bfunction\b/.test(body) || !balancedSingle(body)) continue;
    const fields = splitTableBody(body); if (!fields) continue;
    const keys = new Set(); for (const f of fields) { const k = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(f); if (k) keys.add(k[1]); }
    const re = new RegExp('^\\s*' + name + '\\.([A-Za-z_]\\w*)\\s*=(?!=)\\s*(.+?)\\s*$');
    let j = i + 1, added = 0;
    while (j < lines.length) {
      const am = re.exec(lines[j]); if (!am) break;
      const k = am[1], expr = am[2];
      if (keys.has(k) || /\bfunction\b/.test(expr) || !balancedSingle(expr) || usesName(expr, name)) break;
      fields.push(k + ' = ' + expr); keys.add(k); added++; j++;
    }
    if (!added) continue;
    const one = ind + 'local ' + name + ' = { ' + fields.join(', ') + ' }';
    const repl = one.length <= 110 ? [one] : [ind + 'local ' + name + ' = {', ...fields.map(f => ind + '  ' + f + ','), ind + '}'];
    lines.splice(i, added + 1, ...repl); changed = true; ctx.stats.folded++;
    i += repl.length - 1;
  }
  return changed ? lines.join('\n') : src;
}

/* ------------------------------------------------------------------ 4. declarations */
function tidyDecls(src, ctx) {
  for (let iter = 0; iter < 400; iter++) {
    const { sig, A } = prep(src); const n = sig.length;
    const occ = new Map();
    for (let i = 0; i < n; i++) if (sig[i].t === 'name' && GEN.test(sig[i].v) && isName(sig, A, i)) { if (!occ.has(sig[i].v)) occ.set(sig[i].v, []); occ.get(sig[i].v).push(i); }
    const fors = [];
    for (let i = 0; i < n; i++) if (sig[i].t === 'kw' && sig[i].v === 'for' && A.match[i] > 0) {
      let j = i + 1; const names = new Set();
      while (j < n && !(sig[j].v === 'in' || sig[j].v === '=')) { if (sig[j].t === 'name') names.add(sig[j].v); j++; }
      fors.push({ s: i, e: A.match[i], names });
    }
    const edits = [];
    for (let i = 0; i < n; i++) {
      if (!(sig[i].t === 'kw' && sig[i].v === 'local')) continue;
      let j = i + 1; const idxs = [];
      while (j < n && sig[j].t === 'name') { idxs.push(j); j++; if (sig[j] && sig[j].v === ',' && sig[j + 1] && sig[j + 1].t === 'name') j++; else break; }
      if (!idxs.length) continue;
      if (sig[j] && (sig[j].v === '=' || (sig[j].line === sig[i].line && sig[j].v !== ';'))) continue;
      const keep = []; let changed = false; const local = [];
      for (const k of idxs) {
        const nm = sig[k].v;
        if (!GEN.test(nm)) { keep.push(nm); continue; }
        const occs = (occ.get(nm) || []).filter(x => x !== k);
        if (!occs.length) { changed = true; continue; }
        if (occs.every(x => fors.some(f => f.names.has(nm) && x >= f.s && x <= f.e))) { changed = true; continue; }
        const first = occs[0], nx = sig[first + 1];
        let conv = false;
        if (nx && nx.t === 'op' && nx.v === '=' && sig[first - 1] && sig[first - 1].eline < sig[first].line) {
          const C = A.blockOf[first], Cend = C === -1 ? n - 1 : A.match[C];
          const last = occs[occs.length - 1];
          if (Cend >= last && (C === A.blockOf[k] || C > k) && A.funcOf[first] === A.funcOf[k]) {
            let branchOk = true;
            if (C !== -1 && sig[C].v === 'if') for (let x = first; x < last; x++) if (A.blockOf[x] === C && sig[x].t === 'kw' && (sig[x].v === 'else' || sig[x].v === 'elseif')) branchOk = false;
            const re = exprEnd(sig, A, first + 2);
            for (let x = first + 2; x <= re; x++) if (sig[x].t === 'name' && sig[x].v === nm) branchOk = false;
            if (branchOk) conv = true;
          }
        }
        if (conv) { local.push(first); changed = true; continue; }
        keep.push(nm);
      }
      if (!changed) continue;
      for (const f of local) edits.push({ s: sig[f].s, e: sig[f].s, text: 'local ' });
      const lastTok = idxs[idxs.length - 1];
      if (!keep.length) edits.push({ s: lineStartOf(src, sig[i].s), e: lineEndOf(src, sig[lastTok].e), text: '' });
      else edits.push({ s: sig[i].s, e: sig[lastTok].e, text: 'local ' + keep.join(', ') });
      i = lastTok;
    }
    if (!edits.length) break;
    src = applyEdits(src, edits);
  }
  return src;
}

function dropUnused(src, ctx) {
  for (let pass = 0; pass < 50; pass++) {
    const { sig, A } = prep(src); const n = sig.length; const occ = new Map();
    for (let i = 0; i < n; i++) if (sig[i].t === 'name' && GEN.test(sig[i].v) && isName(sig, A, i)) { if (!occ.has(sig[i].v)) occ.set(sig[i].v, []); occ.get(sig[i].v).push(i); }
    const edits = [];
    for (let i = 0; i < n - 3; i++) {
      if (!(sig[i].t === 'kw' && sig[i].v === 'local' && sig[i + 1].t === 'name' && GEN.test(sig[i + 1].v) && sig[i + 2].t === 'op' && sig[i + 2].v === '=')) continue;
      const list = occ.get(sig[i + 1].v); if (!list || list.length !== 1) continue;
      if (i > 0 && sig[i - 1].eline >= sig[i].line) continue;
      const e = exprEnd(sig, A, i + 3); const text = src.slice(sig[i + 3].s, sig[e].e);
      const isCall = sig[i + 3].t === 'name' && sig[e].v === ')' && A.match[e] > 0 && (() => { const p = sig[A.match[e] - 1]; return p && (p.t === 'name' || p.v === ')' || p.v === ']'); })() && !hasTopOp(text);
      if (isCall) { edits.push({ s: sig[i].s, e: sig[i + 3].s, text: '' }); ctx.stats.dropped++; }
      else if (sig[e].eline === sig[i].line && !hasCalls(sig, i + 3, e) && !/\bfunction\b/.test(text)) { edits.push({ s: lineStartOf(src, sig[i].s), e: lineEndOf(src, sig[e].e), text: '' }); ctx.stats.dropped++; }
      i = e;
    }
    if (!edits.length) break;
    src = applyEdits(src, edits);
  }
  return src;
}

/* ------------------------------------------------------------------ 5. top level restructure */
function restructureTop(src, ctx, opts) {
  const { sig, A } = prep(src); const n = sig.length;
  if (!n) return src;
  const isc = (p, c) => (p.t === 'op' && CONT.has(p.v)) || (p.t === 'kw' && (p.v === 'and' || p.v === 'or' || p.v === 'not')) ||
    (c.t === 'op' && ['..', '+', '-', '*', '/', '%', '^', '==', '~=', '<', '>', '<=', '>=', '.', ':'].includes(c.v)) || (c.t === 'kw' && (c.v === 'and' || c.v === 'or'));
  const starts = [];
  for (let i = 0; i < n; i++) {
    if (A.blockOf[i] !== -1 || A.brk[i] !== '') continue;
    if (i === 0) { starts.push(i); continue; }
    if (sig[i].line > sig[i - 1].eline && !isc(sig[i - 1], sig[i])) starts.push(i);
  }
  const stmts = [];
  for (let k = 0; k < starts.length; k++) {
    const a = starts[k], b = (k + 1 < starts.length ? starts[k + 1] : n) - 1;
    const from = k === 0 ? 0 : sig[a - 1].e, to = k + 1 < starts.length ? sig[b].e : src.length;
    stmts.push({ a, b, text: src.slice(from, to).trim() });
  }
  for (const st of stmts) {
    const t = sig[st.a], nx = sig[st.a + 1]; st.single = sig[st.b].eline === sig[st.a].line; st.kind = 'other';
    if (t.t === 'kw' && t.v === 'local') {
      if (nx && nx.v === 'function') { st.kind = 'func'; st.names = [sig[st.a + 2].v]; continue; }
      let j = st.a + 1; const names = [];
      while (j <= st.b && sig[j].t === 'name') { names.push(sig[j].v); j++; if (sig[j] && sig[j].v === ',' && j <= st.b) j++; else break; }
      if (!names.length) continue;
      if (j <= st.b && sig[j].v === '=') { st.kind = 'localinit'; st.names = names; st.rhs = j + 1; }
      else if (j > st.b) { st.kind = 'fwd'; st.names = names; }
    } else if (t.t === 'kw' && t.v === 'function') { st.kind = 'func'; st.names = []; }
    else if (t.t === 'name') {
      if (nx && nx.t === 'op' && nx.v === '=') { st.kind = 'assign'; st.name = t.v; st.rhs = st.a + 2; continue; }
      let j = st.a; while (sig[j + 1] && sig[j + 1].v === '.' && sig[j + 2] && sig[j + 2].t === 'name') j += 2;
      if (j > st.a && sig[j + 1] && sig[j + 1].t === 'op' && sig[j + 1].v === '=' && j + 1 <= st.b) { st.kind = 'attach'; st.base = t.v; st.rhs = j + 2; }
    }
  }
  if (opts.hoist === false) return stmts.map(s => s.text).join('\n\n');
  const fwdNames = new Set(); for (const s of stmts) if (s.kind === 'fwd') s.names.forEach(x => fwdNames.add(x));
  const assignCount = new Map();
  for (let i = 0; i < n; i++) if (sig[i].t === 'name' && sig[i + 1] && sig[i + 1].t === 'op' && sig[i + 1].v === '=' && (i === 0 || sig[i - 1].eline < sig[i].line) && !isField(sig, i)) assignCount.set(sig[i].v, (assignCount.get(sig[i].v) || 0) + 1);
  const pureRhs = (st, pure) => {
    if (!st.single) return false;
    for (let k = st.rhs; k <= st.b; k++) {
      const t = sig[k];
      if ((t.t === 'kw' && t.v === 'function') || (t.t === 'op' && t.v === '...')) return false;
      if (t.t === 'name' && !isField(sig, k) && !isKey(sig, A, k) && !(GLOBAL_OK.has(t.v) || pure.has(t.v))) return false;
    }
    return true;
  };
  const pure = new Set(), hoisted = new Set();
  for (const st of stmts) {
    if (st.kind === 'assign' && fwdNames.has(st.name) && assignCount.get(st.name) === 1 && pureRhs(st, pure)) { st.hoist = st.convert = true; pure.add(st.name); hoisted.add(st.name); }
    else if (st.kind === 'localinit' && st.names.length === 1 && pureRhs(st, pure)) { st.hoist = true; pure.add(st.names[0]); }
    else if (st.kind === 'attach' && pure.has(st.base) && pureRhs(st, pure)) st.hoist = true;
  }
  for (const st of stmts) if (st.kind === 'fwd') {
    const keep = st.names.filter(x => !hoisted.has(x));
    st.text = keep.length ? 'local ' + keep.join(', ') : null;
  }
  const head = stmts.filter(s => s.hoist).map(s => (s.convert ? 'local ' + s.text : s.text));
  const rest = stmts.filter(s => !s.hoist && s.text !== null);
  if (head.length) ctx.stats.hoisted += head.length;
  // forward reference warnings
  for (let k = 0; k < stmts.length; k++) {
    const st = stmts[k]; if (st.hoist || !(st.kind === 'func' || st.kind === 'localinit')) continue;
    for (const nm of st.names || []) for (let q = 0; q < k; q++) {
      const s2 = stmts[q]; if (s2.kind === 'fwd') continue;
      for (let x = s2.a; x <= s2.b; x++) if (isName(sig, A, x, nm)) { ctx.warnings.push('"' + nm + '" is used before it is defined (forward reference)'); q = k; break; }
    }
  }
  const out = []; if (head.length) out.push(head.join('\n'));
  let prev = null;
  for (const st of rest) {
    if (prev !== null) { const multi = prev.includes('\n') || st.text.includes('\n'); out.push(multi ? '' : null); }
    out.push(st.text); prev = st.text;
  }
  // join: group head, blank separation rules
  let res = '';
  if (head.length) res = head.join('\n') + (rest.length ? '\n\n' : '');
  for (let i = 0; i < rest.length; i++) {
    if (i > 0) res += (rest[i - 1].text.includes('\n') || rest[i].text.includes('\n')) ? '\n\n' : '\n';
    res += rest[i].text;
  }
  return res + '\n';
}

/* ------------------------------------------------------------------ 6. lost variables */
function fixUndefined(src, ctx) {
  const { sig, A } = prep(src); const n = sig.length;
  const defined = new Set(), assigned = new Set(), declList = new Map();
  for (let i = 0; i < n; i++) {
    const t = sig[i];
    if (t.t === 'kw' && t.v === 'local') {
      if (sig[i + 1] && sig[i + 1].v === 'function') { if (sig[i + 2]) defined.add(sig[i + 2].v); continue; }
      let j = i + 1; const ks = [];
      while (sig[j] && sig[j].t === 'name') { ks.push(j); j++; if (sig[j] && sig[j].v === ',' && sig[j + 1] && sig[j + 1].t === 'name') j++; else break; }
      const init = sig[j] && sig[j].v === '=';
      for (const k of ks) { if (init) { defined.add(sig[k].v); assigned.add(sig[k].v); } else declList.set(k, { stmt: i, last: ks[ks.length - 1] }); }
    } else if (t.t === 'kw' && t.v === 'function') {
      let p = i + 1; if (sig[p] && sig[p].t === 'name') { defined.add(sig[p].v); p++; }
      if (sig[p] && sig[p].v === '(') for (let k = p + 1; k < A.match[p]; k++) if (sig[k].t === 'name') { defined.add(sig[k].v); assigned.add(sig[k].v); }
    } else if (t.t === 'kw' && t.v === 'for') {
      let j = i + 1; while (j < n && !(sig[j].v === 'in' || sig[j].v === '=')) { if (sig[j].t === 'name') { defined.add(sig[j].v); assigned.add(sig[j].v); } j++; }
    } else if (t.t === 'name' && sig[i + 1] && sig[i + 1].t === 'op' && sig[i + 1].v === '=' && !isField(sig, i) && !isKey(sig, A, i)) { defined.add(t.v); assigned.add(t.v); }
  }
  const all = new Map();
  for (let i = 0; i < n; i++) if (sig[i].t === 'name' && GEN.test(sig[i].v) && isName(sig, A, i)) { if (!all.has(sig[i].v)) all.set(sig[i].v, []); all.get(sig[i].v).push(i); }
  const edits = []; const mapped = new Map();
  const dummy = () => 'v' + (99000000 + Math.floor(Math.random() * 900000));
  const applyMap = (U, to) => {
    for (const x of all.get(U)) {
      if (declList.has(x)) edits.push({ s: sig[x].s, e: sig[x].e, text: dummy() });
      else edits.push({ s: sig[x].s, e: sig[x].e, text: to });
    }
    mapped.set(U, to);
  };
  for (const [U, list] of all) {
    const inDecl = list.some(x => declList.has(x));
    const undef = !defined.has(U) && !inDecl;
    const unassigned = inDecl && !assigned.has(U) && !defined.has(U);
    if (!undef && !unassigned) continue;
    const reads = list.filter(x => !declList.has(x)); if (!reads.length) continue;
    let done = false;
    // (a) service object from its methods
    for (const x of reads) {
      const m = sig[x + 1] && sig[x + 1].v === ':' && sig[x + 2] && METHOD_SERVICE[sig[x + 2].v];
      if (!m) continue;
      for (let k = 4; k < n; k++) if (sig[k].v === 'GetService' && sig[k - 1].v === ':' && sig[k - 2].v === 'game' && sig[k - 3].v === '=' && sig[k - 4].t === 'name' && sig[k + 2] && sig[k + 2].v.slice(1, -1) === m) { applyMap(U, sig[k - 4].v); done = true; break; }
      if (done) break;
    }
    // (b) second result of a pcall just above
    if (!done) {
      const x0 = reads[0];
      for (let s = x0 - 1; s >= 0 && !done; s--) {
        if (!(sig[s].t === 'kw' && sig[s].v === 'local' && sig[s + 1].t === 'name' && sig[s + 2].v === ',' && sig[s + 3].t === 'name' && sig[s + 4].v === '=' && /^x?pcall$/.test(sig[s + 5].v))) continue;
        const end = exprEnd(sig, A, s + 5);
        if (x0 > end && sig[x0].line - sig[end].eline <= 8 && A.funcOf[x0] === A.funcOf[s] && reads.every(r => r > end && sig[r].line - sig[end].eline <= 10)) { applyMap(U, sig[s + 3].v); done = true; }
        break;
      }
    }
    // (c) the only table local of the enclosing function
    if (!done && undef) {
      let f = A.funcOf[reads[0]];
      while (f !== -1 && !done) {
        const cands = [];
        for (let x = f + 1; x < A.match[f]; x++) if (A.funcOf[x] === f && sig[x].v === 'local' && sig[x].t === 'kw' && sig[x + 1].t === 'name' && sig[x + 2].v === '=' && sig[x + 3].v === '{') cands.push(sig[x + 1].v);
        if (cands.length === 1) { applyMap(U, cands[0]); done = true; } else f = A.funcOf[f];
      }
    }
    // (d) accumulator that lost its initialisation
    if (!done && unassigned) {
      const arith = reads.some(x => (sig[x + 1] && sig[x + 1].t === 'op' && ['+', '-', '*', '/'].includes(sig[x + 1].v)) || (sig[x - 1] && sig[x - 1].t === 'op' && ['+', '-', '*', '/'].includes(sig[x - 1].v)));
      if (arith) {
        const dk = [...declList.keys()].find(k => sig[k].v === U), d = declList.get(dk);
        const ls = lineStartOf(src, sig[d.stmt].s), ind = /^[ \t]*/.exec(src.slice(ls))[0];
        edits.push({ s: ls, e: ls, text: ind + 'local ' + U + ' = 0\n' });
        edits.push({ s: sig[dk].s, e: sig[dk].e, text: dummy() });
        ctx.warnings.push('"' + U + '" was declared but never assigned (the decompiler lost its store); initialised to 0 - verify the logic');
        done = true;
      }
    }
    if (!done) ctx.warnings.push('Variable "' + U + '" is ' + (undef ? 'undefined' : 'never assigned') + ' in the input (lost by the decompiler); fix manually or pass --map ' + U + '=name');
  }
  if (!edits.length) return src;
  for (const [u, to] of mapped) ctx.notes.push('Recovered lost variable ' + u + ' -> ' + to);
  return applyEdits(src, edits);
}

/* ------------------------------------------------------------------ 7. renaming */
const camel = s => {
  s = String(s).replace(/[^A-Za-z0-9]+(.)?/g, (m, c) => (c ? c.toUpperCase() : '')).replace(/^[0-9]+/, '');
  if (!s) return '';
  return s.replace(/^([A-Z]+)(?=[A-Z][a-z])/, m => m.toLowerCase()).replace(/^[A-Z]/, c => c.toLowerCase());
};
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const singular = s => s.replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
const lastWord = k => { const w = (k.match(/[A-Z][a-z0-9]*|[a-z0-9]+/g) || [k]).map(x => x.replace(/\d+$/, '')).filter(Boolean); return (w.length ? w[w.length - 1] : k).toLowerCase(); };

function deriveName(rhs) {
  rhs = rhs.trim(); let m;
  if (/floor\s*\(/.test(rhs)) { if (/%\s*60\b/.test(rhs)) return 'seconds'; if (/\/\s*3600\b/.test(rhs)) return 'hours'; if (/\/\s*60\b/.test(rhs)) return 'minutes'; }
  if (rhs[0] === '#') { const inner = deriveName(rhs.slice(1)); return inner ? singular(inner) + 'Count' : 'count'; }
  if (/\.Magnitude\s*$/.test(rhs)) return 'distance';
  if ((m = /^(?:Instance\.new|create\w*)\(\s*"([^"]+)"/.exec(rhs))) return camel(m[1]);
  if ((m = /:(?:FindFirstChild|WaitForChild|FindFirstChildOfClass|FindFirstChildWhichIsA|FindFirstAncestor|GetService)\(\s*"([^"]+)"/.exec(rhs))) return camel(m[1]);
  if (/^os\.(clock|time)\(\)$/.test(rhs) || rhs === 'tick()') return 'now';
  if ((m = /^([A-Za-z_]\w*)\.new\(/.exec(rhs))) return camel(m[1]);
  if ((m = /^([A-Za-z_]\w*)\(([\s\S]*)\)$/.exec(rhs))) {
    const fn = m[1];
    if (fn === 'tostring') return 'text'; if (fn === 'tonumber') return 'number';
    const pm = /^(get|create|make|build|new|find|fetch|load|read|calc|calculate|compute|parse|init|add)([A-Z]\w*)$/.exec(fn);
    if (pm) {
      const rest = camel(pm[2]);
      if (/^(create|make|build|add)$/.test(pm[1])) { const sm = /"([A-Za-z][A-Za-z0-9]*)/.exec(m[2]); if (sm && !/^(Frame|TextLabel|TextButton)$/.test(sm[1])) return camel(sm[1]) + cap(rest); }
      return rest;
    }
    return null;
  }
  if ((m = /[:.](?:Get|Generate)([A-Z]\w*)\([^()]*\)$/.exec(rhs))) return camel(m[1]);
  if ((m = /\.([A-Za-z_]\w*)$/.exec(rhs))) return camel(m[1]);
  if (/^[A-Za-z_]\w*$/.test(rhs) && !GEN.test(rhs) && !KEYWORDS.has(rhs)) return rhs;
  return null;
}

function renamePass(src, ctx, opts) {
  const { sig, A } = prep(src); const n = sig.length;
  const map = new Map(Object.entries(opts.map || {}));
  const occ = new Map(), used = new Map(), assignedR = new Map();
  for (let i = 0; i < n; i++) {
    if (sig[i].t !== 'name' || isField(sig, i) || isKey(sig, A, i)) continue;
    const m = GEN.test(sig[i].v) ? occ : used;
    if (!m.has(sig[i].v)) m.set(sig[i].v, []); m.get(sig[i].v).push(i);
  }
  const scopeOf = (name, fIdx) => {
    if (fIdx !== undefined) { const o = A.funcOf[fIdx]; return o < 0 ? [0, n - 1] : [o, A.match[o]]; }
    let best = Infinity; for (const x of occ.get(name) || []) { const f = A.funcOf[x]; if (f < 0) return [0, n - 1]; if (f < best) best = f; }
    return best === Infinity ? [0, n - 1] : [best, A.match[best]];
  };
  const conflicts = (b, [s, e]) => {
    if (RESERVED.has(b) || KEYWORDS.has(b)) return true;
    for (const x of used.get(b) || []) if (x >= s && x <= e) return true;
    for (const [a, c] of assignedR.get(b) || []) if (!(c < s || a > e)) return true;
    for (const [, v] of map) if (v === b && false) return true;
    return false;
  };
  const pick = (base, scope) => {
    if (!base) return null; base = base.replace(/[^A-Za-z0-9_]/g, ''); if (!base || /^[0-9]/.test(base)) return null;
    let nm = base, k = 2; while (conflicts(nm, scope)) nm = base + k++;
    if (!assignedR.has(nm)) assignedR.set(nm, []); assignedR.get(nm).push(scope); return nm;
  };
  const sub = text => text.replace(/\b[tvp]\d+\b/g, x => map.get(x) || x);
  const setName = (old, base, scope) => { if (map.has(old)) return; const nm = pick(base, scope || scopeOf(old)); if (nm) { map.set(old, nm); ctx.renames.push([old, nm]); } };

  // functions
  const funcs = [];
  for (let f = 0; f < n; f++) {
    if (!(sig[f].t === 'kw' && sig[f].v === 'function') || A.match[f] < f) continue;
    let p = f + 1, nameIdx = -1;
    if (sig[p] && sig[p].t === 'name') { nameIdx = p; p++; }
    else if (f >= 2 && sig[f - 1].t === 'op' && sig[f - 1].v === '=' && sig[f - 2].t === 'name' && !isField(sig, f - 2)) nameIdx = f - 2;
    if (!sig[p] || sig[p].v !== '(' || A.match[p] < 0) continue;
    const params = []; for (let k = p + 1; k < A.match[p]; k++) if (sig[k].t === 'name') params.push(sig[k].v);
    funcs.push({ f, end: A.match[f], p, close: A.match[p], nameIdx, name: nameIdx >= 0 ? sig[nameIdx].v : null, params });
  }
  const userRules = (opts.rules && opts.rules.functions || []).map(r => [new RegExp(r.match, 's'), r.name]);
  for (const fn of funcs) {
    if (!fn.name || !(GEN.test(fn.name) || opts.forceRules)) continue;
    const body = sub(src.slice(sig[fn.close].e, sig[fn.end].e));
    for (const [re, nm] of [...userRules, ...FUNC_RULES]) if (re.test(body)) { if (GEN.test(fn.name)) setName(fn.name, nm, scopeOf(fn.name, fn.f)); else { const o = pick(nm, scopeOf(fn.name, fn.f)); if (o) { map.set(fn.name, o); ctx.renames.push([fn.name, o]); } } break; }
  }

  // variables
  const defs = new Map(); const forHints = new Map();
  for (let i = 0; i < n; i++) {
    const t = sig[i];
    if (t.t === 'kw' && t.v === 'local' && sig[i + 1].t === 'name') {
      let j = i + 1; const ks = [];
      while (sig[j] && sig[j].t === 'name') { ks.push(sig[j].v); j++; if (sig[j] && sig[j].v === ',' && sig[j + 1] && sig[j + 1].t === 'name') j++; else break; }
      if (sig[j] && sig[j].v === '=') {
        const e = exprEnd(sig, A, j + 1), rhs = src.slice(sig[j + 1].s, sig[e].e);
        if (ks.length === 1) { if (!defs.has(ks[0])) defs.set(ks[0], { rhs, at: i }); }
        else if (/^x?pcall\(/.test(rhs) && ks.length === 2) { defs.set(ks[0], { special: 'success', other: ks[1] }); defs.set(ks[1], { special: 'result', first: ks[0] }); }
      }
    } else if (t.t === 'name' && GEN.test(t.v) && sig[i + 1] && sig[i + 1].t === 'op' && sig[i + 1].v === '=' && (i === 0 || sig[i - 1].eline < t.line) && !isField(sig, i)) {
      if (!defs.has(t.v)) { const e = exprEnd(sig, A, i + 2); defs.set(t.v, { rhs: src.slice(sig[i + 2].s, sig[e].e), at: i }); }
    } else if (t.t === 'kw' && t.v === 'for') {
      let j = i + 1; const ks = []; while (j < n && !(sig[j].v === 'in' || sig[j].v === '=')) { if (sig[j].t === 'name') ks.push(sig[j].v); j++; }
      if (sig[j] && sig[j].v === 'in') {
        let e = j + 1; while (e < n && !(sig[e].t === 'kw' && sig[e].v === 'do')) e++;
        const it = sub(src.slice(sig[j + 1].s, sig[e - 1].e)); const im = /^(i?pairs)\(([\s\S]*)\)$/.exec(it);
        const inner = im ? deriveName(im[2].replace(/\s+or\s+\{\}\s*$/, '')) : null;
        const item = inner ? singular(inner) : 'item';
        const isI = im && im[1] === 'ipairs';
        const names = isI ? ['index', item] : ['key', item === 'item' ? 'value' : item];
        ks.forEach((k, ix) => { if (GEN.test(k)) { const cnt = (occ.get(k) || []).length; forHints.set(k, cnt <= 1 ? '_' : names[ix] || 'item'); } });
      } else if (sig[j]) ks.forEach((k, ix) => { if (GEN.test(k)) forHints.set(k, ix === 0 ? 'i' : 'step'); });
    }
  }
  const paramSet = new Set(); funcs.forEach(fn => fn.params.forEach(p => paramSet.add(p)));
  const retd = new Set(); for (let i = 0; i < n - 1; i++) if (sig[i].v === 'return' && sig[i + 1].t === 'name') retd.add(sig[i + 1].v);
  const order = [...occ.keys()].sort((a, b) => occ.get(a)[0] - occ.get(b)[0]);
  for (const nm of order) {
    if (map.has(nm) || paramSet.has(nm) || nm[0] === 'p') continue;
    const fnm = funcs.find(f => f.name === nm); if (fnm) continue;
    if (forHints.has(nm)) { const h = forHints.get(nm); if (h === '_') { map.set(nm, '_'); ctx.renames.push([nm, '_']); } else setName(nm, h); continue; }
    const d = defs.get(nm); if (!d) continue;
    let base = null;
    if (d.special === 'success') base = 'success';
    else if (d.special === 'result') { const notUsed = (occ.get(d.first) || []).some(x => sig[x - 1] && sig[x - 1].v === 'not'); base = notUsed ? 'err' : 'result'; }
    else {
      const rhs = sub(d.rhs);
      if (rhs[0] === '{') {
        if (retd.has(nm)) base = 'result';
        else for (const x of occ.get(nm) || []) {
          if (sig[x - 1] && sig[x - 1].v === ',' && sig[x - 2] && sig[x - 2].t === 'str' && sig[x - 3] && sig[x - 3].v === '(' && sig[x - 4] && /^(createInstance|new)$/.test(sig[x - 4].v)) { base = camel(sig[x - 2].v.slice(1, -1)) + 'Props'; break; }
          if (sig[x - 1] && sig[x - 1].v === '=' && sig[x - 2] && sig[x - 3] && sig[x - 3].v === '.' && sig[x - 2].t === 'name') { base = camel(sig[x - 2].v); break; }
        }
        if (!base) base = 'data';
      } else base = deriveName(rhs);
    }
    if (base) setName(nm, base);
  }
  // parameters
  for (const fn of funcs) {
    const bodyText = sub(src.slice(sig[fn.close].e, sig[fn.end].e));
    const ev = fn.f >= 4 && sig[fn.f - 1].v === '(' && /^(Connect|Once)$/.test(sig[fn.f - 2].v) && sig[fn.f - 3].v === ':' ? EVENT_PARAMS[sig[fn.f - 4].v] : null;
    fn.params.forEach((p, ix) => {
      if (map.has(p) || !GEN.test(p)) return;
      let base = ev && ev[ix] ? ev[ix] : null;
      if (!base) base = paramHint(p, bodyText, sig, A, fn);
      setName(p, base || 'arg' + (ix + 1));
    });
  }
  for (const nm of order) if (!map.has(nm) && ctx.keepGeneric !== true) { /* leave unknown generic names untouched */ }

  const edits = [];
  for (let i = 0; i < n; i++) if (sig[i].t === 'name' && !isField(sig, i) && !isKey(sig, A, i) && map.has(sig[i].v)) edits.push({ s: sig[i].s, e: sig[i].e, text: map.get(sig[i].v) });
  return applyEdits(src, edits);
}

function paramHint(p, bt, sig, A, fn) {
  const P = esc(p); let m;
  if (new RegExp('\\b' + P + '\\s*[.:](Character|UserId|DisplayName|Backpack|PlayerGui|Team)\\b').test(bt)) return 'player';
  if (new RegExp('\\b' + P + '\\s*:\\s*(FindFirstChild|FindFirstChildOfClass|IsA|WaitForChild|GetChildren|GetDescendants|Destroy|Clone|IsDescendantOf)\\b').test(bt) || new RegExp('\\b' + P + '\\.Parent\\b').test(bt)) return 'instance';
  if (new RegExp('\\b' + P + '\\s*[.:](Connected|Disconnect)\\b').test(bt)) return 'connection';
  if (new RegExp('pcall\\(\\s*' + P + '\\b').test(bt)) return 'callback';
  if (new RegExp('\\b' + P + '\\s*[%/]\\s*60\\b').test(bt)) return 'seconds';
  if (new RegExp('Instance\\.new\\(\\s*' + P + '\\b').test(bt)) return 'className';
  if ((m = new RegExp('table\\.insert\\(\\s*[\\w.]*?(\\w+)\\s*,\\s*' + P + '\\s*\\)').exec(bt))) return singular(camel(m[1]));
  for (let x = fn.close + 1; x < fn.end; x++) {
    if (sig[x].v !== p || isField(sig, x)) continue;
    let d = 0, k = x - 1, idx = 0;
    for (; k > fn.close; k--) { const t = sig[k]; if (t.t === 'op' && (t.v === ')' || t.v === ']' || t.v === '}')) d++; else if (t.t === 'op' && (t.v === '(' || t.v === '[' || t.v === '{')) { if (d === 0) break; d--; } else if (d === 0 && t.t === 'op' && t.v === ',') idx++; }
    if (k > fn.close && sig[k].v === '(' && sig[k - 1] && /^(createInstance|new)$/.test(sig[k - 1].v) && idx === 2 && sig[x - 1].v === ',' && /^[,)]$/.test(sig[x + 1].v)) return 'parent';
  }
  if ((m = new RegExp('\\b([A-Z]\\w*)\\s*=(?!=)\\s*[^\\n,{}]*\\b' + P + '\\b').exec(bt))) return lastWord(m[1]);
  return null;
}

/* ------------------------------------------------------------------ 8. final polish */
function stripVarargs(src) {
  const { sig, A } = prep(src); const edits = [];
  for (let f = 0; f < sig.length; f++) {
    if (!(sig[f].t === 'kw' && sig[f].v === 'function') || A.match[f] < f) continue;
    let p = f + 1; if (sig[p] && sig[p].t === 'name') p++;
    if (!sig[p] || sig[p].v !== '(' || A.match[p] < 0) continue;
    const close = A.match[p]; if (sig[close - 1].v !== '...') continue;
    let used = false;
    for (let k = close + 1; k < A.match[f]; k++) {
      if (sig[k].t === 'kw' && sig[k].v === 'function') { let q = k + 1; if (sig[q] && sig[q].t === 'name') q++; if (sig[q] && sig[q].v === '(' && A.match[q] > 0) k = A.match[q]; continue; }
      if (sig[k].v === '...') { used = true; break; }
    }
    if (used) continue;
    if (close - 2 > p && sig[close - 2].v === ',') edits.push({ s: sig[close - 2].s, e: sig[close - 1].e, text: '' });
    else edits.push({ s: sig[close - 1].s, e: sig[close - 1].e, text: '' });
  }
  return applyEdits(src, edits);
}

function reindent(src) {
  const toks = lex(src); const sigT = toks.filter(t => t.t !== 'comment'); const lines = src.split('\n');
  const byLine = new Map(), verbatim = new Set(); let pending = 0;
  for (const t of toks) if (t.eline > t.line) for (let l = t.line + 1; l <= t.eline; l++) verbatim.add(l);
  for (const t of sigT) {
    t.role = null;
    if (t.t === 'kw') {
      if (['function', 'if', 'repeat', 'for', 'while'].includes(t.v)) { t.role = 'open'; if (t.v === 'for' || t.v === 'while') pending++; }
      else if (t.v === 'do') { if (pending > 0) pending--; else t.role = 'open'; }
      else if (t.v === 'end' || t.v === 'until') t.role = 'close';
      else if (t.v === 'else' || t.v === 'elseif') t.role = 'mid';
    } else if (t.t === 'op') { if (t.v === '(' || t.v === '[' || t.v === '{') t.role = 'open'; else if (t.v === ')' || t.v === ']' || t.v === '}') t.role = 'close'; }
    if (!byLine.has(t.line)) byLine.set(t.line, []); byLine.get(t.line).push(t);
  }
  const stack = [], out = [], IND = '  ';
  for (let l = 1; l <= lines.length; l++) {
    const raw = lines[l - 1];
    if (verbatim.has(l)) { out.push(raw.replace(/\s+$/, '')); continue; }
    const tk = byLine.get(l) || [];
    if (!tk.length) { const txt = raw.trim(); out.push(txt ? IND.repeat(new Set(stack).size) + txt : ''); continue; }
    let lead = 0; while (lead < tk.length && tk[lead].role === 'close') lead++;
    for (let q = 0; q < lead; q++) stack.pop();
    const level = tk[0].role === 'mid' ? new Set(stack.slice(0, -1)).size : new Set(stack).size;
    out.push(IND.repeat(level) + raw.trim());
    for (let q = lead; q < tk.length; q++) { if (tk[q].role === 'open') stack.push(l); else if (tk[q].role === 'close') stack.pop(); }
  }
  return out.join('\n');
}

const finalize = src => src.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\s*$/, '\n');

/* ------------------------------------------------------------------ driver */
function decompile(input, opts = {}) {
  const ctx = { warnings: [], notes: [], renames: [], stats: { vmOps: 0, vmHelpers: 0, inlined: 0, folded: 0, dropped: 0, hoisted: 0 } };
  const prefix = opts.vmPrefix || '__clyde_vm_';
  let src = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const before = src.length;
  if (!opts.keepVm) {
    const ops = learnOps(src, prefix, ctx);
    src = inlineOps(src, ops, ctx);
    src = removeVmHelpers(src, prefix, ctx);
  }
  src = cleanArtifacts(src);
  if (opts.inline !== false) {
    for (let r = 0; r < 8; r++) {
      const prev = src;
      src = inlineAliases(src, ctx); src = inlineTemps(src, ctx); src = foldTables(src, ctx); src = cleanArtifacts(src);
      if (src === prev) break;
    }
  }
  if (opts.hooks && opts.hooks.mid) src = opts.hooks.mid(src, ctx);
  for (let r = 0; r < 4; r++) { const prev = src; src = tidyDecls(src, ctx); src = dropUnused(src, ctx); if (src === prev) break; }
  src = removeTrailingReturns(src);
  src = restructureTop(src, ctx, opts);
  const fixed = fixUndefined(src, ctx); if (fixed !== src) { src = fixed; src = tidyDecls(src, ctx); }
  if (opts.rename !== false) src = renamePass(src, ctx, opts);
  src = stripVarargs(src);
  src = finalize(reindent(src));
  if (opts.comments && ctx.warnings.length) src = ctx.warnings.map(w => '-- [decompiler] ' + w).join('\n') + '\n\n' + src;
  ctx.stats.before = before; ctx.stats.after = src.length;
  return { code: src, ctx };
}

function formatReport(file, ctx) {
  const s = ctx.stats, L = [];
  L.push('== ' + file);
  L.push('VM operators inlined : ' + s.vmOps + ' | VM helpers removed: ' + s.vmHelpers);
  L.push('Temps inlined        : ' + s.inlined + ' | tables folded: ' + s.folded + ' | dead locals dropped: ' + s.dropped + ' | hoisted: ' + s.hoisted);
  L.push('Size                 : ' + s.before + ' -> ' + s.after + ' bytes');
  if (ctx.renames.length) { L.push('Renamed (' + ctx.renames.length + '):'); L.push('  ' + ctx.renames.map(r => r[0] + '->' + r[1]).join(', ')); }
  ctx.notes.forEach(x => L.push('NOTE: ' + x));
  ctx.warnings.forEach(x => L.push('WARN: ' + x));
  return L.join('\n');
}

/* ------------------------------------------------------------------ CLI */
const HELP = `Clyde Decompiler v${VERSION}
Usage: node clyde-decompiler.js <input.lua|dir|-> [more inputs] [options]

  -o, --out <file|dir>   output file (single input) or directory (default: <name>.clean.lua)
  -r, --report [file]    print / save a report (renames, warnings, stats)
      --rules <file>     JSON rules: {"functions":[{"match":"regex","name":"newName"}],"map":{"v12":"name"}}
      --map a=b          force a rename (repeatable)
      --vm-prefix <p>    VM helper prefix (default __clyde_vm_)
      --keep-vm          keep VM helpers and operators untouched
      --no-inline        do not inline temporaries
      --no-hoist         do not hoist services / settings to the top
      --no-rename        keep generated names (v12, t5, p3)
      --force-rules      apply function-name rules even to already named functions
      --comments         embed warnings as comments at the top of the output
  -h, --help             show this help
`;

function main(argv) {
  const opts = { map: {} }, inputs = []; let out = null, report = false, reportFile = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { process.stdout.write(HELP); return 0; }
    else if (a === '-o' || a === '--out') out = argv[++i];
    else if (a === '-r' || a === '--report') { report = true; if (argv[i + 1] && !argv[i + 1].startsWith('-') && !fs.existsSync(argv[i + 1])) reportFile = argv[++i]; }
    else if (a === '--rules') opts.rules = JSON.parse(fs.readFileSync(argv[++i], 'utf8'));
    else if (a === '--map') { const [k, v] = (argv[++i] || '').split('='); if (k && v) opts.map[k] = v; }
    else if (a === '--vm-prefix') opts.vmPrefix = argv[++i];
    else if (a === '--keep-vm') opts.keepVm = true;
    else if (a === '--no-inline') opts.inline = false;
    else if (a === '--no-hoist') opts.hoist = false;
    else if (a === '--no-rename') opts.rename = false;
    else if (a === '--force-rules') opts.forceRules = true;
    else if (a === '--comments') opts.comments = true;
    else inputs.push(a);
  }
  if (opts.rules && opts.rules.map) Object.assign(opts.map, opts.rules.map);
  if (!inputs.length) { process.stdout.write(HELP); return 1; }
  const files = [];
  for (const inp of inputs) {
    if (inp === '-') { files.push('-'); continue; }
    if (!fs.existsSync(inp)) { console.error('Not found: ' + inp); return 2; }
    if (fs.statSync(inp).isDirectory()) fs.readdirSync(inp).filter(f => /\.(lua|luau|txt)$/i.test(f) && !/\.clean\./.test(f)).forEach(f => files.push(path.join(inp, f)));
    else files.push(inp);
  }
  const reports = [];
  for (const f of files) {
    const text = f === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(f, 'utf8');
    let res;
    try { res = decompile(text, opts); } catch (e) { console.error('Failed on ' + f + ': ' + e.message); return 3; }
    let dest;
    if (f === '-') dest = out || '-';
    else if (out && files.length === 1 && !(fs.existsSync(out) && fs.statSync(out).isDirectory())) dest = out;
    else { const dir = out || path.dirname(f); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); dest = path.join(dir, path.basename(f).replace(/\.(lua|luau|txt)$/i, '') + '.clean.lua'); }
    if (dest === '-') process.stdout.write(res.code); else { fs.writeFileSync(dest, res.code); console.error('Wrote ' + dest); }
    reports.push(formatReport(f, res.ctx));
  }
  if (report || reports.some(r => r.includes('WARN:'))) {
    const txt = reports.join('\n\n') + '\n';
    if (reportFile) { fs.writeFileSync(reportFile, txt); console.error('Report saved to ' + reportFile); } else console.error('\n' + txt);
  }
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = {
  decompile, lex, analyze, VERSION,
  lib: { prep, applyEdits, lineStartOf, lineEndOf, needsWrap, hasTopOp, hasCalls, esc, camel, isField, isKey, isName, mapCode, formatReport, finalize, reindent },
};
