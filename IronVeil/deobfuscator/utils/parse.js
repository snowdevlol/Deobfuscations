'use strict';
// Evaluate only the arithmetic expressions emitted by IronVeil's key builder.
// Never evaluate JavaScript assembled from the untrusted input source.
function safeArithmetic(input) {
  if (typeof input !== 'string' || input.length > 512) return null;
  const tokens = [];
  const pattern = /\s*(?:(0[xX][\da-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|(\*\*|[()+\-*/%^]))/y;
  let offset = 0;
  while (offset < input.length) {
    if (!input.slice(offset).trim()) break;
    pattern.lastIndex = offset;
    const match = pattern.exec(input);
    if (!match) return null;
    offset = pattern.lastIndex;
    if (match[1]) tokens.push({ type: 'number', value: Number(match[1]) });
    else tokens.push({ type: 'operator', value: match[2] });
  }
  if (!tokens.length || tokens.length > 256 || tokens.some(t => t.type === 'number' && !Number.isFinite(t.value))) return null;
  let index = 0;
  const precedence = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3, '**': 3 };
  function primary() {
    const token = tokens[index++];
    if (!token) throw new Error('incomplete expression');
    if (token.type === 'number') return token.value;
    if (token.value === '+' || token.value === '-') {
      const value = primary();
      return token.value === '-' ? -value : value;
    }
    if (token.value === '(') {
      const value = expression(0);
      if (tokens[index++]?.value !== ')') throw new Error('unclosed expression');
      return value;
    }
    throw new Error('unsupported token');
  }
  function expression(minPrecedence) {
    let left = primary();
    while (index < tokens.length) {
      const op = tokens[index]?.value, p = precedence[op];
      if (p === undefined || p < minPrecedence) break;
      index++;
      const right = expression(p + (op === '^' || op === '**' ? 0 : 1));
      if (op === '+') left += right;
      else if (op === '-') left -= right;
      else if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else if (op === '%') left %= right;
      else left = left ** right;
      if (!Number.isFinite(left)) throw new Error('non-finite result');
    }
    return left;
  }
  try {
    const result = expression(0);
    return index === tokens.length && Number.isFinite(result) ? result : null;
  } catch { return null; }
}
function eL(e) {
  try {
    let s = e.replace(/\(function\(\)return\s+(-?\d+(?:\.\d+)?)\s+end\)\(\)/g, '$1');
    s = s.replace(/\(function\(\)local\s+\w+=(-?\d+)\s+local\s+\w+=(-?\d+)\s+return\s*\((\w+)\+(-?\d+)\)-\1\s+end\)\(\)/g, (_, a, b, v, c) => String((parseInt(a) + parseInt(c)) - parseInt(b)));
    s = s.replace(/\(function\(\)[^)]*?return\s*([^e][^\n]*?)\s*end\)\(\)/g, (_, r) => {
      const value = safeArithmetic(r);
      return value === null ? _ : String(value);
    });
    if (!/[a-zA-Z_]/.test(s.replace(/\d+/g, ''))) {
      const value = safeArithmetic(s);
      return value === null ? null : Math.round(value);
    }
    return null;
  } catch { return null; }
}
function* eS(s) {
  let i = 0, n = false, q = '', e = false, st = 0;
  while (i < s.length) {
    const c = s[i];
    if (n) {
      if (e) { e = false; }
      else if (c === '\\') { e = true; }
      else if (c === q) { yield s.slice(st + 1, i); n = false; }
      i++; continue;
    }
    if (c === '"' || c === "'") { n = true; q = c; st = i; }
    i++;
  }
}
function fF(s) {
  const f = [];
  for (const x of eS(s)) if (x.length >= 80 && /^[A-Za-z0-9+/=]+$/.test(x)) f.push(x);
  return f;
}
function fK(s) {
  const c = [];
  for (const m of s.matchAll(/,(\d{5,12})\)[^,]{1,400},(\d{5,12})\)~=(\d{5,12})/g))
    c.push({ payloadKey: parseInt(m[1]) >>> 0, payloadHashSeed: parseInt(m[2]) >>> 0, payloadHash: parseInt(m[3]) >>> 0 });
  if (c.length > 0) return c[0];
  for (const m of s.matchAll(/\((\d{5,12})\)[^~]{1,400}~=(\d{5,12})/g)) {
    const b = s.slice(Math.max(0, m.index - 300), m.index);
    const bm = [...b.matchAll(/,(\d{5,12})\)/g)];
    if (bm.length > 0) c.push({ payloadKey: parseInt(bm[bm.length - 1][1]) >>> 0, payloadHashSeed: parseInt(m[1]) >>> 0, payloadHash: parseInt(m[2]) >>> 0 });
  }
  return c[0] || null;
}
function pO(s) {
  if (!s.includes('ironveil')) throw new Error('');
  const f = fF(s);
  if (f.length === 0) throw new Error('');
  const k = fK(s);
  if (!k) throw new Error('');
  return { frags: f, ...k };
}
function eSa(s) {
  const c = new Set();
  const a = (r, v) => { if (v > 0 && v <= 65535 && !c.has(v)) { c.add(v); r.push(v); } };
  const d1 = [], d2 = [], df = [];
  for (const m of s.matchAll(/\[1\],\s*\w{1,3}\[1\],\s*\w{1,3},\s*(\d{1,5}),\s*\w{1,3}\[3\],\s*\w{1,3}\[5\]/g)) a(d1, parseInt(m[1]));
  for (const m of s.matchAll(/\[2\],\s*\w{1,3}\[2\],\s*\w{1,3},\s*(\d{1,5}),\s*\w{1,3}\[4\],\s*\w{1,3}\[6\]/g)) a(d2, parseInt(m[1]));
  for (const m of s.matchAll(/\[1\],\s*\w{1,3},\s*\w{1,3},\s*(\d{1,5})\)/g)) a(df, parseInt(m[1]));
  return { dec: d1, decB: d2, def: df };
}
module.exports = { parseObfuscated: pO, evalLuaNum: eL, extractSalts: eSa, safeArithmetic };
