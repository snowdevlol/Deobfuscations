'use strict';
// Experimental, read-only *candidate* recovery for one flattened VM shape.
// It never executes Lua and never automatically replaces an engine's result.
// Its instruction-pattern matches do not prove the control-flow links or the
// origin/equivalence of a separately supplied decompiler output.
const { decodePrometheus } = require('./codec');
let Parser, Luau;
try { Parser = require('tree-sitter'); Luau = require('tree-sitter-luau'); }
catch {
  const path = require('node:path'), modules = path.resolve(__dirname, '../DiscordBot/node_modules');
  Parser = require(path.join(modules, 'tree-sitter')); Luau = require(path.join(modules, 'tree-sitter-luau'));
}
const MAX_BYTES = 8 * 1024 * 1024;
const MOD45 = 2 ** 45;

function num(n) {
  if (!n) return undefined;
  if (n.type === 'number') { const v = Number(n.text); return Number.isSafeInteger(v) ? v : undefined; }
  if (n.type === 'parenthesized_expression') return num(n.namedChild(0));
  if (n.type === 'unary_expression' && n.text.startsWith('-')) {
    const x = num(n.childForFieldName('operand')); return x === undefined ? undefined : -x;
  }
  if (n.type !== 'binary_expression') return undefined;
  const a = num(n.childForFieldName('left')), b = num(n.childForFieldName('right'));
  const op = n.children.find(x => !x.isNamed)?.text;
  if (a === undefined || b === undefined) return undefined;
  const v = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b
    : op === '%' && b !== 0 ? a - Math.floor(a / b) * b : NaN;
  return Number.isSafeInteger(v) ? v : undefined;
}
function name(n) { return n?.type === 'identifier' ? n.text : undefined; }
function assign(n) {
  if (n?.type !== 'assignment_statement') return null;
  const left = n.namedChildren.find(c => c.type === 'variable_list');
  const right = n.namedChildren.find(c => c.type === 'expression_list');
  if (!left || !right || left.namedChildCount !== right.namedChildCount) return null;
  return { l: left.namedChildren, r: right.namedChildren };
}
function single(n) { const a = assign(n); return a?.l.length === 1 ? { l: a.l[0], r: a.r[0] } : null; }
function pair(n, op, left, right) {
  if (!n || typeof left !== 'string' || typeof right !== 'string' || n.type !== 'binary_expression' || n.children.find(c => !c.isNamed)?.text !== op) return false;
  return name(n.childForFieldName('left')) === left && name(n.childForFieldName('right')) === right;
}
function slot(n) {
  if (n?.type !== 'bracket_index_expression') return null;
  const t = name(n.childForFieldName('table')), inner = n.childForFieldName('field');
  if (!t || inner?.type !== 'bracket_index_expression') return null;
  const u = name(inner.childForFieldName('table')), i = num(inner.childForFieldName('field'));
  return u && Number.isSafeInteger(i) ? `${t}\0${u}\0${i}` : null;
}
function matchLcg(st) {
  for (let i = 0; i + 7 < st.length; i++) {
    const q = st.slice(i, i + 8).map(single); if (q.some(x => !x)) continue;
    const [a,b,c,d,e,f,g,h] = q, reg = x => name(x.l), key = slot(a.r);
    const mul = num(b.r), add = num(d.r);
    if (key && reg(a) && reg(b) && reg(c) && reg(e) && reg(g) && reg(d) === reg(a) && reg(f) === reg(c)
      && pair(c.r, '*', reg(a), reg(b)) && pair(e.r, '+', reg(c), reg(d))
      && num(f.r) === MOD45 && pair(g.r, '%', reg(e), reg(f))
      && slot(h.l) === key && name(h.r) === reg(g)
      && Number.isSafeInteger(mul) && mul >= 1 && mul <= 253 && mul % 4 === 1
      && Number.isSafeInteger(add) && add > 0 && add < MOD45 && add % 2 === 1) return { mul45: mul, add45: add };
  }
  return null;
}
function matchState8(st) {
  for (let i = 0; i + 8 < st.length; i++) {
    const q = st.slice(i, i + 9).map(single); if (q.some(x => !x)) continue;
    const [a,b,c,d,e,f,g,h,j] = q, reg = x => name(x.l), key = slot(a.r), mul = num(b.r);
    if (key && reg(a) && reg(b) && reg(c) && reg(e) && reg(d) === reg(a)
      && pair(c.r, '*', reg(a), reg(b)) && num(d.r) === 257 && pair(e.r, '%', reg(c), reg(d))
      && slot(f.l) === key && name(f.r) === reg(e) && num(g.r) === 1
      && slot(h.r) === key && pair(j.r, '~=', reg(h), reg(g))
      && Number.isSafeInteger(mul) && mul >= 1 && mul <= 256) return { mul8: mul };
  }
  return null;
}
function matchInit(st) {
  for (let i = 0; i + 15 < st.length; i++) {
    const q = st.slice(i, i + 16).map(assign); if (q.some(x => !x)) continue;
    const [a,b,c,d,e,f,g,h,j,k,l,m,n,o,p,r] = q;
    if (a.l.length !== 2 || b.l.length !== 1 || c.l.length !== 1 || d.l.length !== 1 || e.l.length !== 3
      || f.l.length !== 1 || g.l.length !== 1 || h.l.length !== 1 || j.l.length !== 2 || k.l.length !== 1
      || l.l.length !== 1 || m.l.length !== 1 || n.l.length !== 2 || o.l.length !== 1 || p.l.length !== 1 || r.l.length !== 3) continue;
    const v = x => name(x), mod = v(a.l[0]), one = v(a.l[1]), seed = name(d.r[0]?.childForFieldName('left'));
    const work = v(d.l[0]), v255 = v(e.l[0]), hold = v(e.l[1]), rem = v(h.l[0]), two = v(j.l[0]);
    const prev = num(p.r[0]), cache = o.l[0];
    if (num(a.r[0]) !== MOD45 || num(a.r[1]) !== 1 || !mod || !one || !seed
      || !pair(d.r[0], '%', seed, mod) || num(e.r[0]) !== 255 || name(e.r[1]) !== one
      || !slot(f.l[0]) || name(f.r[0]) !== work || v(g.l[0]) !== one || num(g.r[0]) !== 0
      || !pair(h.r[0], '%', seed, v255) || num(j.r[0]) !== 2
      || !pair(k.r[0], '+', rem, two) || !slot(l.l[0]) || name(l.r[0]) !== v(k.l[0])
      || m.r[0]?.type !== 'unary_expression' || !m.r[0].text.startsWith('#')
      || v(n.l[0]) !== two || num(n.r[1]) !== 1 || cache?.type !== 'bracket_index_expression'
      || name(cache.childForFieldName('field')) !== seed || name(o.r[0]) !== two || v(p.l[0]) !== two
      || !Number.isSafeInteger(prev) || prev < 0 || prev > 255
      || name(r.r[0]) !== v(m.l[0]) || !pair(r.r[2], '-', v(n.l[1]), hold)) continue;
    return { initial: prev };
  }
  return null;
}
function extractParameters(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > MAX_BYTES) throw new Error('original input limit');
  const parser = new Parser(); parser.setLanguage(Luau);
  const tree = parser.parse(source); if (tree.rootNode.hasError) throw new Error('original input syntax unsupported');
  const stack = [tree.rootNode], hits = { lcg: [], state8: [], init: [] };
  let visited = 0;
  while (stack.length) {
    const node = stack.pop(); if (++visited > 1200000) throw new Error('original node limit');
    if (node.type === 'block' && node.namedChildCount >= 8 && node.namedChildCount <= 80) {
      const children = node.namedChildren.filter(n => n.type !== 'empty_statement' && n.type !== 'comment');
      const a = matchLcg(children), b = matchState8(children), c = matchInit(children);
      if (a) hits.lcg.push(a); if (b) hits.state8.push(b); if (c) hits.init.push(c);
    }
    stack.push(...node.namedChildren);
  }
  if (Object.values(hits).some(values => values.length !== 1)) throw new Error('ambiguous or unsupported VM instruction patterns');
  return { ...hits.lcg[0], ...hits.state8[0], ...hits.init[0] };
}
// A lexer rather than a parser is used here because this diagnostic mode also
// accepts broken decompiler output. It treats comments and strings as atomic;
// it rejects unsupported backtick interpolation rather than editing inside it.
function lex(source) {
  const t = []; let i = 0;
  while (i < source.length) {
    if (/\s/.test(source[i])) { i++; continue; }
    if (source.startsWith('--', i)) {
      const m = /^--\[(=*)\[/.exec(source.slice(i, i + 100));
      if (m) { const end = source.indexOf(`]${m[1]}]`, i + m[0].length); if (end < 0) throw new Error('unterminated comment'); i = end + m[1].length + 2; }
      else { const end = source.indexOf('\n', i); i = end < 0 ? source.length : end; }
      continue;
    }
    const start = i, c = source[i]; let kind;
    if (c === '`') throw new Error('interpolation unsupported');
    if (c === '"' || c === "'") {
      kind = 'string'; i++;
      while (i < source.length && source[i] !== c) { if (source[i] === '\\') i++; i++; }
      if (i >= source.length) throw new Error('unterminated string'); i++;
    } else if (c === '[' && /^\[(=*)\[/.test(source.slice(i, i + 100))) {
      const m = /^\[(=*)\[/.exec(source.slice(i, i + 100)); kind = 'long';
      const end = source.indexOf(`]${m[1]}]`, i + m[0].length); if (end < 0) throw new Error('unterminated long string');
      i = end + m[1].length + 2;
    } else if (/[A-Za-z_]/.test(c)) {
      kind = 'name'; i++; while (i < source.length && /[A-Za-z_0-9]/.test(source[i])) i++;
    } else if (/[0-9]/.test(c)) {
      kind = 'number'; const m = /^(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/.exec(source.slice(i, i + 100)); i += m[0].length;
    } else { if (c.charCodeAt(0) > 127) throw new Error('non-ASCII token outside string'); kind = 'punct'; i++; }
    t.push({ kind, text: source.slice(start, i), start, end: i });
    if (t.length > 1200000) throw new Error('token limit');
  }
  return t;
}
function stringBytes(token, encoding = 'utf8') {
  if (token.kind === 'long') {
    const m = /^\[(=*)\[/.exec(token.text);
    const body = token.text.slice(m[0].length, -(m[1].length + 2))
      .replace(/^\r\n|^\n|^\r/, '').replace(/\r\n|\n\r|\r/g, '\n');
    return Buffer.from(body, encoding);
  }
  const raw = token.text.slice(1, -1), bytes = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== '\\') {
      const cp = raw.codePointAt(i);
      if (encoding === 'latin1') { if (cp > 255) throw new Error('invalid byte input'); bytes.push(cp); }
      else { bytes.push(...Buffer.from(String.fromCodePoint(cp))); if (cp > 0xffff) i++; }
      continue;
    }
    const c = raw[++i];
    if (c >= '0' && c <= '9') {
      let digits = c; while (digits.length < 3 && /[0-9]/.test(raw[i + 1] || '')) digits += raw[++i];
      const n = Number(digits); if (n > 255) throw new Error('invalid decimal escape'); bytes.push(n);
    } else if (c === 'x') {
      const h = raw.slice(i + 1, i + 3); if (!/^[0-9a-f]{2}$/i.test(h)) throw new Error('invalid hex escape'); bytes.push(parseInt(h, 16)); i += 2;
    } else if (c === 'z') { while (/\s/.test(raw[i + 1] || 'x')) i++; }
    else {
      const escapes = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, '\\': 92, '"': 34, "'": 39, '\n': 10 };
      if (!Object.hasOwn(escapes, c)) throw new Error('unsupported escape'); bytes.push(escapes[c]);
    }
  }
  return Buffer.from(bytes);
}
function luaString(buffer) {
  let chars;
  try { chars = [...new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer)]; }
  catch { chars = null; }
  let out = '"';
  if (chars) {
    for (const c of chars) {
      const n = c.codePointAt(0);
      if (c === '"' || c === '\\') out += `\\${c}`;
      else if (n === 10) out += '\\n'; else if (n === 13) out += '\\r'; else if (n === 9) out += '\\t';
      else if (n < 32 || n === 127) for (const byte of Buffer.from(c)) out += `\\${String(byte).padStart(3, '0')}`;
      else out += c;
    }
  } else {
    for (const byte of buffer) {
      if (byte === 34 || byte === 92) out += `\\${String.fromCharCode(byte)}`;
      else if (byte >= 32 && byte <= 126) out += String.fromCharCode(byte);
      else out += `\\${String(byte).padStart(3, '0')}`;
    }
  }
  return out + '"';
}
function recoverCandidate(source, parameters, options = {}) {
  const encoding = options.sourceEncoding || 'utf8';
  if (!['utf8', 'latin1'].includes(encoding)) throw new Error('unsupported input encoding');
  if (typeof source !== 'string' || Buffer.byteLength(source) > MAX_BYTES) throw new Error('decompiler output limit');
  // Intentionally narrow known broken stub shape, not a claim of matching all
  // Prometheus variants or proving variable binding in malformed output.
  // Leading line-comment banners are common after engine formatting.
  let bodyStart = 0;
  while (bodyStart < source.length && bodyStart < 8192) {
    while (bodyStart < source.length && /\s/.test(source[bodyStart])) bodyStart++;
    if (!source.startsWith('--', bodyStart) || source.startsWith('--[', bodyStart)) break;
    const end = source.indexOf('\n', bodyStart); if (end < 0) throw new Error('unsupported decompiler cache stub');
    bodyStart = end + 1;
  }
  const stub = /^\s*local\s+([A-Za-z_]\w*)\s*=\s*\{\s*\}\s*local\s+([A-Za-z_]\w*)\s*=\s*(?:\(\s*)?setmetatable\s*\(\s*\{\s*\}\s*,\s*\{\s*__index\s*=\s*\1\s*,\s*__metatable\s*=\s*nil\s*\}\s*\)(?:\s*\))?\s*local\s+function\s+([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*\)\s*local\s+([A-Za-z_]\w*)\s*=\s*\5\s*local\s+([A-Za-z_]\w*)\s*=\s*\1\s*if\s+not\s+\1\s*\[\s*\5\s*\]\s*then\s*\1\s*\[\s*\5\s*\]\s*=\s*""\s*return\s*end\s*return\s+\5\s*end/.exec(source.slice(bodyStart));
  if (!stub || new Set(stub.slice(1)).size !== 7) throw new Error('unsupported decompiler cache stub');
  const [, cache, proxy, fn] = stub, tokens = lex(source), edits = [], seeds = new Map();
  let decoded = 0, simplified = 0, fnRefs = 0, directCalls = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].kind !== 'name' || tokens[i].text !== fn) continue;
    fnRefs++;
    const z = tokens.slice(i, i + 6);
    if (z[1]?.text !== '(' || !['string', 'long'].includes(z[2]?.kind) || z[3]?.text !== ',' || z[4]?.kind !== 'number' || !/^\d+$/.test(z[4].text) || z[5]?.text !== ')') continue;
    if (i && ['function', '.', ':'].includes(tokens[i - 1].text)) continue;
    const seed = Number(z[4].text), cipher = stringBytes(z[2], encoding);
    if (!Number.isSafeInteger(seed)) throw new Error('invalid seed');
    const old = seeds.get(seed); if (old && !old.equals(cipher)) throw new Error('conflicting seed'); seeds.set(seed, cipher);
    const plain = decodePrometheus(cipher, { ...parameters, seed });
    const wrapped = i >= 3 && tokens[i-3].text === proxy && tokens[i-2].text === '[' && tokens[i-1].text === '('
      && tokens[i+6]?.text === ')' && tokens[i+7]?.text === ']';
    const plainWrapped = i >= 2 && tokens[i-2].text === proxy && tokens[i-1].text === '[' && tokens[i+6]?.text === ']';
    if (wrapped || plainWrapped) { edits.push({ start: tokens[i-(wrapped ? 3 : 2)].start, end: tokens[i+(wrapped ? 7 : 6)].end, text: luaString(plain) }); simplified++; }
    else edits.push({ start: z[2].start, end: z[2].end, text: luaString(plain) });
    decoded++; directCalls++;
  }
  if (!decoded) throw new Error('no literal calls');
  const functionAt = source.indexOf('local function', bodyStart);
  if (functionAt < 0 || functionAt >= bodyStart + stub[0].length) throw new Error('unsupported stub formatting');
  let plainName = '__ude_plaintext', seedName = '__ude_seed';
  while ([cache, proxy, fn].includes(plainName)) plainName += '_';
  while ([cache, proxy, fn, plainName].includes(seedName)) seedName += '_';
  edits.push({ start: functionAt, end: bodyStart + stub[0].length, text: `local function ${fn}(${plainName}, ${seedName})\n  if not ${cache}[${seedName}] then ${cache}[${seedName}] = ${plainName} end\n  return ${seedName}\nend` });
  // If the decompiler emitted raw non-UTF-8 bytes, preserve unmodified Lua
  // string bytes too: rewrite only affected literals as byte-safe Lua literals.
  // Comments may be transcoded; this remains a heuristic reading candidate.
  if (encoding === 'latin1') {
    const covered = edits.slice().sort((a, b) => a.start - b.start);
    let index = 0;
    for (const token of tokens) {
      if (!['string', 'long'].includes(token.kind) || !/[^\x00-\x7f]/.test(token.text)) continue;
      while (index < covered.length && covered[index].end <= token.start) index++;
      if (index < covered.length && covered[index].start < token.end) continue;
      edits.push({ start: token.start, end: token.end, text: luaString(stringBytes(token, encoding)) });
    }
  }
  edits.sort((a,b) => a.start - b.start);
  let at = 0, chunks = [];
  for (const edit of edits) { if (edit.start < at) throw new Error('overlapping edits'); chunks.push(source.slice(at, edit.start), edit.text); at = edit.end; }
  chunks.push(source.slice(at));
  const prefix = '-- HEURISTIC RECOVERY CANDIDATE: source/VM linkage and behavior are NOT proven.\n-- May be syntactically invalid or incomplete; do not execute as recovered source.\n';
  const output = prefix + chunks.join(''); if (Buffer.byteLength(output) > MAX_BYTES) throw new Error('candidate output limit');
  return { source: output, report: { decoded, simplified, unexaminedFunctionReferences: Math.max(0, fnRefs - directCalls - 1), encrypted: 'unknown', mode: 'unverified-candidate' } };
}
module.exports = { extractParameters, recoverCandidate };
