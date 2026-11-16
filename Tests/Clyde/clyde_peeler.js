'use strict';
/*
 * Clyde Protection — static loader peeler + VM constant-pool decryptor
 * --------------------------------------------------------------------
 * Works fully statically (the protected script is never executed).
 *
 * What it undoes (verified against Clyde build 8F80994C):
 *   Stage 1  custom base64 (per-build shuffled alphabet) + LZ77 + XOR  -> stage 2
 *   Stage 2  custom base64 + rolling-XOR passes + offset skip          -> stage 3
 *   Stage 3  custom base64 + S-Box substitution + rolling XOR          -> stage 4 (inner Clyde VM)
 *   Stage 4  inner Clyde VM chunk: the constant pool (-998/-999
 *            encrypted entries) is statically decrypted so every real
 *            string (service names, function names, messages) is recovered.
 *
 * The peeler derives every parameter (alphabets, XOR keys, S-Box, offsets)
 * from the script itself, so it is not tied to one build.
 *
 * Usage (Node.js >= 16, also works on Termux):
 *   node clyde_peeler.js protected.lua                # peel loader layers
 *   node clyde_peeler.js protected.lua --strings      # also dump VM strings
 *   node clyde_peeler.js protected.lua -o out.lua
 *
 * License: MIT
 */

var ID = '[A-Za-z_][A-Za-z0-9_]*';

// ---------------------------------------------------------------- utilities

function unescapeLua(raw) {
  var out = '';
  for (var i = 0; i < raw.length; i++) {
    var c = raw[i];
    if (c !== '\\') { out += c; continue; }
    var n = raw[++i];
    if (n === 'n') out += '\n';
    else if (n === 't') out += '\t';
    else if (n === 'r') out += '\r';
    else if (n === '"') out += '"';
    else if (n === "'") out += "'";
    else if (n === '\\') out += '\\';
    else if (/[0-9]/.test(n)) {
      var num = n;
      while (num.length < 3 && /[0-9]/.test(raw[i + 1])) num += raw[++i];
      out += String.fromCharCode(parseInt(num, 10));
    } else out += n;
  }
  return out;
}

// Tiny recursive-descent arithmetic evaluator (no eval / no code generation).
function evalNumExpr(expr) {
  if (!/^[\d\sxXbBa-fA-F_+\-*/()]*$/.test(expr)) return null;
  var s = expr.replace(/(\d)_(\d)/g, '$1$2');
  var i = 0;
  function ws() { while (i < s.length && /\s/.test(s[i])) i++; }
  function primary() {
    ws();
    if (s[i] === '(') { i++; var v = add(); ws(); if (s[i] === ')') i++; return v; }
    var m = /^(0[bB][01]+|0[xX][0-9a-fA-F]+|\d+)/.exec(s.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    var t = m[0].toLowerCase();
    if (t[0] === '0' && t[1] === 'x') return parseInt(t.slice(2), 16);
    if (t[0] === '0' && t[1] === 'b') return parseInt(t.slice(2), 2);
    return parseInt(t, 10);
  }
  function mul() {
    var v = primary();
    for (;;) {
      ws();
      if (s[i] === '*') { i++; v *= primary(); }
      else if (s[i] === '/') { i++; v /= primary(); }
      else return v;
    }
  }
  function add() {
    var v = mul();
    for (;;) {
      ws();
      if (s[i] === '+') { i++; v += mul(); }
      else if (s[i] === '-') { i++; v -= mul(); }
      else return v;
    }
  }
  var r = add();
  return Number.isFinite(r) ? r : null;
}

// Extract every NAME="..." string literal (decoded), in source order.
function extractStrings(src) {
  var out = [];
  var re = new RegExp('(local\\s+)?(' + ID + ')\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"', 'g');
  var m;
  while ((m = re.exec(src)) !== null) out.push({ name: m[2], value: unescapeLua(m[3]) });
  return out;
}

// Extract every local NAME={...} numeric table (values evaluated).
function extractNumTables(src) {
  var out = [];
  var re = new RegExp('local\\s+(' + ID + ')\\s*=\\s*\\{', 'g');
  var m;
  while ((m = re.exec(src)) !== null) {
    var start = m.index + m[0].length - 1;
    var depth = 0, i = start;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (!depth) break; }
    }
    var body = src.slice(start + 1, i);
    var vals = body.split(',').map(function (s) { return evalNumExpr(s.trim()); })
      .filter(function (v) { return v !== null && Number.isFinite(v); });
    if (vals.length) out.push({ name: m[1], values: vals });
  }
  return out;
}

// Find the order in which data strings are concatenated, either
//   local X = a .. b .. c          or
//   local X = {a,b,c} + concat(X)
function findConcatOrder(src) {
  var m = src.match(new RegExp('local\\s+(' + ID + ')\\s*=\\s*(' + ID + '(?:\\.\\.\\s*' + ID + ')+)'));
  if (m) return m[2].split('..').map(function (s) { return s.trim(); });
  var tm = src.match(new RegExp('local\\s+(' + ID + ')\\s*=\\s*\\{\\s*(' + ID + '(?:\\s*,\\s*' + ID + ')+)\\s*\\}'));
  if (tm && new RegExp('concat\\w*\\(\\s*' + tm[1] + '\\)').test(src)) {
    return tm[2].split(',').map(function (s) { return s.trim(); });
  }
  return null;
}

// Build the shuffled base64 alphabet(s): loops of the form
//   ACC = ACC .. char(F(T[i], C))     -- F is the obfuscated bxor
// Tables and XOR constants are captured in source order.
function buildAlphabets(src) {
  var alphabets = [];
  var re = new RegExp('for\\s+' + ID + '\\s*=\\s*1\\s*,\\s*#(' + ID + ')\\s+do([\\s\\S]*?)\\bend\\b', 'g');
  var m;
  while ((m = re.exec(src)) !== null) {
    var inner = m[2];
    var xc = inner.match(new RegExp('\\[\\s*' + ID + '\\s*\\]\\s*,\\s*(0[xX][0-9a-fA-F]+|\\d+)\\s*\\)'));
    if (!xc) continue;
    var xk = evalNumExpr(xc[1]);
    if (xk === null) continue;
    alphabets.push({ table: m[1], xor: xk, at: m.index });
  }
  return alphabets;
}

function base64DecodeCustom(enc, map) {
  var bytes = [];
  for (var i = 0; i < enc.length; i += 4) {
    var a = map[enc[i]], b = map[enc[i + 1]];
    var c = enc[i + 2] === '=' ? undefined : map[enc[i + 2]];
    var d = enc[i + 3] === '=' ? undefined : map[enc[i + 3]];
    if (a === undefined || b === undefined) continue;
    bytes.push(((a << 2) | (b >> 4)) & 0xFF);
    if (c !== undefined) bytes.push((((b << 4) | (c >> 2)) & 0xFF));
    if (d !== undefined) bytes.push((((c << 6) | d) & 0xFF));
  }
  return bytes;
}

function buildAlphabetMap(src, tables) {
  var alphabets = buildAlphabets(src);
  if (!alphabets.length) return null;
  var alpha = '';
  for (var i = 0; i < alphabets.length; i++) {
    var a = alphabets[i];
    var tv = tables[a.table];
    if (!tv) return null;
    for (var j = 0; j < tv.length; j++) alpha += String.fromCharCode((tv[j] ^ a.xor) & 0xFF);
  }
  var map = {};
  for (var k = 0; k < alpha.length; k++) map[alpha[k]] = k;
  return map;
}

function dataFromConcat(src) {
  var byName = {};
  extractStrings(src).forEach(function (s) { if (!(s.name in byName)) byName[s.name] = s.value; });
  var order = findConcatOrder(src);
  if (!order) return null;
  var data = '';
  for (var i = 0; i < order.length; i++) {
    if (!(order[i] in byName)) return null;
    data += byName[order[i]];
  }
  return data.length >= 512 ? data : null;
}

// ------------------------------------------------------- loader template A
// custom base64 -> subtract rolling key -> LZ77 (flag byte, BE dist:len)
function peelTemplateA(src) {
  var data = dataFromConcat(src);
  if (!data) return null;

  var tables = {};
  extractNumTables(src).forEach(function (t) { tables[t.name] = t.values; });
  var map = buildAlphabetMap(src, tables);
  if (!map) return null;

  // rolling base64 key: K = F(K, T[i]) over a numeric table, then 0 -> 1
  var key = 0;
  var keyTabM = src.match(new RegExp('(' + ID + ')=(' + ID + ')\\(\\1,(' + ID + ')\\[' + ID + '\\]\\)'));
  if (keyTabM && tables[keyTabM[3]]) {
    var tv = tables[keyTabM[3]];
    for (var j = 0; j < tv.length; j++) key = (key ^ tv[j]) & 0xFF;
  }
  if (!key) key = 1;

  var bytes = [];
  for (var p = 0; p < data.length; p += 4) {
    var a = map[data[p]] || 0, b = map[data[p + 1]] || 0;
    var c = data[p + 2] === '=' ? 0 : (map[data[p + 2]] || 0);
    var e = data[p + 3] === '=' ? 0 : (map[data[p + 3]] || 0);
    bytes.push(((((a << 2) | (b >> 4)) & 0xFF) - key + 256) & 0xFF);
    if (data[p + 2] !== '=') bytes.push(((((b << 4) | (c >> 2)) & 0xFF) - key + 256) & 0xFF);
    if (data[p + 3] !== '=') bytes.push(((((c << 6) | e) & 0xFF) - key + 256) & 0xFF);
  }

  // LZ77: flag byte; set bit = literal, clear bit = 2-byte big-endian back-ref
  var out = new Uint8Array(bytes.length * 2);
  var olen = 0;
  var q = 0;
  while (q < bytes.length) {
    var flags = bytes[q++];
    for (var bit = 0; bit < 8; bit++) {
      if (q >= bytes.length) break;
      if ((flags >> bit) & 1) out[olen++] = bytes[q++];
      else {
        var v = (bytes[q] << 8) | bytes[q + 1]; q += 2;
        var dist = (v >> 4) + 1, len = (v & 0xF) + 3, st = olen - dist;
        if (st < 0) return null;
        for (var jj = 0; jj < len; jj++) { out[olen] = out[st + jj]; olen++; }
      }
    }
  }
  var sizeM = src.match(/~=\s*(\d{4,})\s+then/);
  if (sizeM && olen !== parseInt(sizeM[1], 10)) return null;
  var CHUNK = 4096, parts = [];
  for (var c0 = 0; c0 < olen; c0 += CHUNK) {
    parts.push(String.fromCharCode.apply(null, out.subarray(c0, Math.min(c0 + CHUNK, olen))));
  }
  var payload = parts.join('');
  if (!/^[\s;]*local /.test(payload)) return null;
  return payload;
}

// ------------------------------------------------------- loader template B
// custom base64 -> subtract const -> N rolling-XOR passes -> offset skip
function peelTemplateB(src) {
  var data = dataFromConcat(src);
  if (!data) return null;

  var tables = {};
  extractNumTables(src).forEach(function (t) { tables[t.name] = t.values; });
  var map = buildAlphabetMap(src, tables);
  if (!map) return null;

  var bytes = base64DecodeCustom(data, map);

  // subtract constant: arr[i] = F(arr[i] - K + 256, 0xFF)
  var subM = src.match(new RegExp('\\[' + ID + '\\]\\s*=\\s*' + ID + '\\(\\s*' + ID + '\\[' + ID + '\\]\\s*-\\s*(' + ID + ')\\s*\\+\\s*256'));
  if (subM) {
    var k = 0;
    var im = src.match(new RegExp('local\\s+' + subM[1] + '\\s*=\\s*([\\dxXbBa-fA-F_]+)'));
    if (im) k = evalNumExpr(im[1]) || 0;
    var incRe = new RegExp(subM[1] + '\\s*=\\s*' + subM[1] + '\\s*\\+\\s*([\\dxXbBa-fA-F_]+)', 'g');
    var mm;
    while ((mm = incRe.exec(src)) !== null) { var v = evalNumExpr(mm[1]); if (v !== null) k += v; }
    if (k) for (var b1 = 0; b1 < bytes.length; b1++) bytes[b1] = ((bytes[b1] - k) % 256 + 256) % 256;
  }

  // rolling XOR passes: K = A + B; arr[i] = F(arr[i], K); K = G(K + inc, 0xFF)
  var passRe = new RegExp(
    'local\\s+(' + ID + ')\\s*=\\s*(\\d+)\\s*\\+\\s*(\\d+)[\\s\\S]{0,160}?' +
    '\\[(' + ID + ')\\]\\s*=\\s*' + ID + '\\(\\s*' + ID + '\\[\\4\\]\\s*,\\s*\\1\\s*\\)[\\s\\S]{0,80}?' +
    '\\1\\s*=\\s*' + ID + '\\(\\s*\\1\\s*\\+\\s*(\\d+)\\s*,\\s*0[xX][fF]{2}\\s*\\)', 'g');
  var pm;
  while ((pm = passRe.exec(src)) !== null) {
    var kk = (parseInt(pm[2], 10) + parseInt(pm[3], 10)) & 0xFF;
    var inc = parseInt(pm[5], 10) & 0xFF;
    for (var b2 = 0; b2 < bytes.length; b2++) { bytes[b2] = (bytes[b2] ^ kk) & 0xFF; kk = (kk + inc) & 0xFF; }
  }

  // offset skip: S = arr[1] + N; output starts at S + N (1-based)
  var start = 0;
  var skipM = src.match(new RegExp('local\\s+(' + ID + ')\\s*=\\s*(' + ID + ')\\[1\\]\\s*\\+\\s*(\\d+)'));
  if (skipM) start = bytes[0] + parseInt(skipM[3], 10);
  var CHUNK = 4096, parts = [];
  for (var c0 = start; c0 < bytes.length; c0 += CHUNK) {
    parts.push(String.fromCharCode.apply(null, bytes.slice(c0, Math.min(c0 + CHUNK, bytes.length))));
  }
  var payload = parts.join('');
  if (!/^[\s;]*local /.test(payload)) return null;
  return payload;
}

// ------------------------------------------------------- loader template C
// custom base64 -> S-Box substitution -> rolling XOR -> offset skip
function peelTemplateC(src) {
  // S-box: four 64-entry tables assigned at offsets 0/64/128/192:
  //   do local _t={...} for _i=1,64 do BOX[off+_i-1]=_t[_i] end end
  var boxTables = [];
  var re = new RegExp('local\\s+_t\\s*=\\s*\\{([\\d,]+)\\}\\s*for\\s+' + ID + '\\s*=\\s*1\\s*,\\s*64\\s+do\\s*(' + ID + ')\\[([^\\]]+)\\]\\s*=\\s*_t\\[' + ID + '\\]\\s*end', 'g');
  var m;
  while ((m = re.exec(src)) !== null) {
    var offExpr = m[3].replace(new RegExp('\\b' + ID + '\\b', 'g'), '1');
    var off = evalNumExpr(offExpr);
    if (off === null) continue;
    boxTables.push({ off: off, vals: m[1].split(',').map(Number) });
  }
  if (boxTables.length < 4) return null;

  var data = dataFromConcat(src);
  if (!data) return null;

  // alphabet: 64-char literal string mapped to 0..63
  var alphaM = src.match(new RegExp('local\\s+' + ID + '\\s*=\\s*"([A-Za-z0-9+/=]{60,70})"'));
  if (!alphaM) return null;
  var map = {};
  for (var a = 0; a < alphaM[1].length; a++) map[alphaM[1][a]] = a;

  var sbox = new Array(256);
  for (var s = 0; s < 256; s++) sbox[s] = 0;
  boxTables.forEach(function (bt) { bt.vals.forEach(function (v, i) { sbox[bt.off + i] = v; }); });

  var bytes = base64DecodeCustom(data, map);

  // rolling XOR after S-box: out[i] = bxor(sbox[b], K); K = band(K + inc, 0xFF)
  var rollM = src.match(new RegExp('bxor\\(\\s*' + ID + '\\[' + ID + '\\[' + ID + '\\]\\]\\s*,\\s*(' + ID + ')\\)'));
  var startK = 0, inc = 0;
  if (rollM) {
    var initM = src.match(new RegExp('local\\s+' + rollM[1] + '\\s*=\\s*([\\dxXbBa-fA-F_]+)'));
    if (initM) startK = evalNumExpr(initM[1]) || 0;
    var incM = src.match(new RegExp(rollM[1] + '\\s*=\\s*' + ID + '\\(\\s*' + rollM[1] + '\\s*\\+\\s*(\\d+)\\s*,\\s*0[xX][fF]{2}\\)'));
    if (incM) inc = parseInt(incM[1], 10) & 0xFF;
  }
  var chars = [];
  var k = startK & 0xFF;
  for (var b = 0; b < bytes.length; b++) {
    var val = (sbox[bytes[b]] ^ k) & 0xFF;
    chars.push(String.fromCharCode(val));
    k = (k + inc) & 0xFF;
  }
  // offset skip: S = char(out[1]) + N; output starts at S + N (1-based)
  var start = 0;
  var skipM = src.match(new RegExp('local\\s+' + ID + '\\s*=\\s*' + ID + '\\(\\s*' + ID + '\\[1\\]\\s*,\\s*1\\s*\\)\\s*\\+\\s*(\\d+)'));
  if (skipM) start = chars[0].charCodeAt(0) + parseInt(skipM[1], 10);
  var payload = chars.slice(start).join('');
  if (!/^[\s;]*local /.test(payload)) return null;
  return payload;
}

// -------------------------------------------------------------- VM strings

/*
 * Statically decrypt the inner Clyde VM constant pool. Entries look like:
 *   {-999, a, b}                      -> value = bxor(a, b)         (number)
 *   {-998, poolIdx, off, len}         -> stream decrypt from pool   (string)
 *   {-N, segSize, ?, outLen, segs..}  -> segmented stream decrypt   (string)
 *   {b1, b2, ...}                     -> whole-array stream decrypt (string)
 * Stream decryption uses a 32-bit rolling key seeded from the entry index.
 */
function decryptVmStrings(vmSrc) {
  function extractTable(fromIdx) {
    var i = vmSrc.indexOf('{', fromIdx), depth = 0, inStr = false;
    var b = i;
    for (; i < vmSrc.length; i++) {
      var c = vmSrc[i];
      if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (!depth) return vmSrc.slice(b, i + 1); }
    }
    throw new Error('unbalanced table');
  }
  function fold(t) {
    var j = t.replace(/\{/g, '[').replace(/\}/g, ']');
    for (var r = 0; r < 8; r++) j = j.replace(/\(([\d\sxXa-fA-F_+\-*/]*?)\)/g, function (m, inner) {
      if (!/^[\d\sxXa-fA-F_+\-*/]+$/.test(inner) || !inner.trim()) return m;
      try { return String(Function('"use strict";return (' + inner.replace(/_/g, '') + ')')()); } catch (e) { return m; }
    });
    j = j.replace(/(\d)_(\d)/g, '$1$2').replace(/\b0[xX]([0-9a-fA-F]+)/g, function (m, h) { return String(parseInt(h, 16)); });
    return JSON.parse(j);
  }
  var entryM = vmSrc.match(new RegExp('return\\s+(' + ID + ')\\s*\\(\\s*(' + ID + ')\\s*,'));
  if (!entryM) return { ok: false, reason: 'VM entry call not found' };
  var constsName = entryM[2];
  var constsDef = vmSrc.match(new RegExp('local\\s+' + constsName + '\\s*='));
  if (!constsDef) return { ok: false, reason: 'constants table not found' };
  var consts = fold(extractTable(constsDef.index + constsDef[0].length - 1));
  var poolM = null;
  var poolRe = new RegExp('(' + ID + ')=\\{\\{[\\d,]+\\}', 'g');
  var pm;
  while ((pm = poolRe.exec(vmSrc)) !== null) { if (pm[1] !== constsName) { poolM = pm; break; } }
  if (!poolM) return { ok: false, reason: 'byte pool not found' };
  var pool = fold(extractTable(poolM.index + poolM[1].length));
  var seedM = vmSrc.match(new RegExp('bxor\\w*\\(\\s*(0[xX][0-9a-fA-F]+|\\d+)\\s*,\\s*' + ID + '\\s*\\*\\s*(0[xX][0-9a-fA-F]+|\\d+)\\s*\\)'));
  var seedA = 0x556a429e, seedB = 0xba808c2d;
  if (seedM) {
    seedA = seedM[1].toLowerCase().indexOf('0x') === 0 ? parseInt(seedM[1], 16) : parseInt(seedM[1], 10);
    seedB = seedM[2].toLowerCase().indexOf('0x') === 0 ? parseInt(seedM[2], 16) : parseInt(seedM[2], 10);
  }
  function bx(a, b) { return (a ^ b) >>> 0; }
  function band(a, b) { return (a & b) >>> 0; }
  function rsh(a, b) { return a >>> b; }
  function bor(a, b) { return (a | b) >>> 0; }
  function lsh(a, b) { return (a << b) >>> 0; }
  function lrot(a, b) { b &= 31; return b ? (((a << b) | (a >>> (32 - b))) >>> 0) : a; }
  function dec(e, dk, st) {
    if (st === 0) return bx(e, dk) & 0xFF;
    if (st === 1) return ((e - dk) % 256 + 256) % 256;
    if (st === 2) return bx(e, band(bor(lsh(dk, 3), rsh(dk, 5)), 0xFF)) & 0xFF;
    return ((e - bx(dk, 0xAA)) % 256 + 256) % 256;
  }
  function decryptEntry(v, idx) {
    if (!Array.isArray(v)) return v;
    if (v.length === 0) return '';
    if (v[0] === -999) return bx(v[1], v[2]);
    var k = bx(seedA, (idx * seedB) >>> 0) >>> 0;
    var st = band(rsh(k, 16), 3);
    var t = [];
    if (v[0] === -998) {
      var pl = pool[v[1] - 1], off = v[2], ol = v[3];
      for (var j = 1; j <= ol; j++) {
        var dk = band(k, 0xFF);
        var b = dec(pl[off + j - 2], dk, st);
        t.push(b); k = lrot(bx(k, b), 7);
      }
      return t.map(function (c) { return String.fromCharCode(c); }).join('');
    }
    if (v[0] < 0) {
      var nF = -v[0], fS = v[1], oL = v[3], hd = 4 + nF;
      var ti = 0;
      for (var fi = 1; fi <= nF; fi++) {
        var sp = v[3 + fi], off2 = hd + (sp - 1) * fS;
        for (var bi = 1; bi <= fS; bi++) {
          ti++;
          var dk2 = band(k, 0xFF);
          var b2 = dec(v[off2 + bi - 1], dk2, st);
          if (ti <= oL) t.push(b2);
          k = lrot(bx(k, b2), 7);
        }
      }
      return t.map(function (c) { return String.fromCharCode(c); }).join('');
    }
    for (var jj = 0; jj < v.length; jj++) {
      var dk3 = band(k, 0xFF);
      var b3 = dec(v[jj], dk3, st);
      t.push(b3); k = lrot(bx(k, b3), 7);
    }
    return t.map(function (c) { return String.fromCharCode(c); }).join('');
  }
  var strings = [];
  consts.forEach(function (v, i) {
    try { strings.push(decryptEntry(v, i + 1)); } catch (e) { strings.push(null); }
  });
  return { ok: true, strings: strings, poolSize: pool.length };
}

// ------------------------------------------------------------------ peeler

function isClydeLoader(src) {
  return /clydeprotection/i.test(src) ||
    (/\b(loadstring|load)\b/.test(src) && /bit32|bxor/i.test(src) && /[A-Za-z0-9+/=]{5000,}/.test(src));
}

function peelOnce(src) {
  var fns = [peelTemplateA, peelTemplateB, peelTemplateC];
  for (var i = 0; i < fns.length; i++) {
    try {
      var out = fns[i](src);
      if (out) return { out: out, template: fns[i].name };
    } catch (e) { /* try next template */ }
  }
  return null;
}

function peelAll(src, maxDepth) {
  maxDepth = maxDepth || 8;
  var layers = [];
  var cur = src;
  for (var d = 0; d < maxDepth; d++) {
    var r = peelOnce(cur);
    if (!r) break;
    layers.push({ template: r.template, size: r.out.length });
    cur = r.out;
  }
  return { layers: layers, result: cur };
}

module.exports = { unescapeLua: unescapeLua, evalNumExpr: evalNumExpr, extractStrings: extractStrings, extractNumTables: extractNumTables, buildAlphabets: buildAlphabets, peelTemplateA: peelTemplateA, peelTemplateB: peelTemplateB, peelTemplateC: peelTemplateC, peelOnce: peelOnce, peelAll: peelAll, isClydeLoader: isClydeLoader, decryptVmStrings: decryptVmStrings };

// --------------------------------------------------------------------- CLI
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  var fs = require('fs');
  var args = process.argv.slice(2);
  var input = null, output = null, wantStrings = false;
  for (var i = 0; i < args.length; i++) {
    if (args[i] === '-o' || args[i] === '--out') output = args[++i];
    else if (args[i] === '--strings') wantStrings = true;
    else input = args[i];
  }
  if (!input) {
    console.error('usage: node clyde_peeler.js <protected.lua> [-o out.lua] [--strings]');
    process.exit(2);
  }
  var src = fs.readFileSync(input, 'utf8');
  var res = peelAll(src);
  if (!res.layers.length) {
    console.error('no loader layer recognised — is this a Clyde-protected script?');
    process.exit(1);
  }
  console.error('peeled ' + res.layers.length + ' loader layer(s): ' +
    res.layers.map(function (l) { return l.template.replace('peelTemplate', '') + '(' + l.size + 'B)'; }).join(' -> '));
  var dst = output || input.replace(/\.lua$/i, '') + '.peeled.lua';
  fs.writeFileSync(dst, res.result);
  console.log('wrote ' + dst + ' (' + res.result.length + ' bytes)');
  if (wantStrings) {
    var vm = decryptVmStrings(res.result);
    if (vm.ok) {
      var lines = vm.strings.map(function (s, i) { return (i + 1) + '\t' + (s === null ? '<?>' : JSON.stringify(s)); });
      var sdst = dst.replace(/\.lua$/i, '') + '.strings.txt';
      fs.writeFileSync(sdst, lines.join('\n') + '\n');
      console.log('wrote ' + sdst + ' (' + vm.strings.length + ' constants)');
    } else {
      console.error('string dump failed: ' + vm.reason);
    }
  }
}
