'use strict';

// These are *candidates*, not evidence that a VM actually calls a decoder.
// Strict canonical encodings, small bounds and printable UTF-8 reduce noise;
// the original executable code is never changed based on these guesses.
function readable(bytes) {
  if (!bytes.length || bytes.length > 512) return false;
  let text;
  try { text = new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
  catch { return false; }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) return false;
  return /[\p{L}\p{N}]/u.test(text);
}
function decodeBase64(bytes) {
  if (bytes.length < 16 || bytes.length > 2048) return null;
  const value = bytes.toString('ascii');
  if (!bytes.equals(Buffer.from(value, 'ascii')) || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return null;
  if (/[-_]/.test(value) && /[+/]/.test(value)) return null;
  const urlSafe = /[-_]/.test(value), bare = value.replace(/=+$/, '');
  if (bare.length % 4 === 1) return null;
  const decoded = Buffer.from(bare.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  let canonical = decoded.toString('base64');
  if (urlSafe) canonical = canonical.replace(/\+/g, '-').replace(/\//g, '_');
  if (value.includes('=') ? value !== canonical : value !== canonical.replace(/=+$/, '')) return null;
  return readable(decoded) ? decoded : null;
}
function decodeHex(bytes) {
  if (bytes.length < 16 || bytes.length > 1024 || bytes.length % 2) return null;
  const value = bytes.toString('ascii');
  if (!bytes.equals(Buffer.from(value, 'ascii')) || !/^[0-9A-Fa-f]+$/.test(value)) return null;
  const decoded = Buffer.from(value, 'hex');
  return readable(decoded) ? decoded : null;
}
function candidates(root, xorHint) {
  const out = [], seen = new Set(); let budget = 0;
  function add(source, type, value, depth) {
    const id = `${source}:${type}:${value.toString('hex')}`;
    if (seen.has(id) || out.length >= 12 || budget + value.length > 4096) return;
    seen.add(id); budget += value.length; out.push({source, type, value});
    if (depth < 2) decode(source, type + ' -> ', value, depth + 1);
  }
  function decode(source, prefix, bytes, depth) {
    for (const [type, fn] of [['base64', decodeBase64], ['hex', decodeHex]]) {
      const result = fn(bytes); if (result) add(source, prefix + type, result, depth);
    }
  }
  let count = 0, pairs = 0;
  function walk(p, name) {
    if (++count > 64 || out.length >= 12) return;
    p.constants.forEach((value, i) => { if (Buffer.isBuffer(value)) decode(`${name} constant ${i}`, '', value, 1); });
    // Adjacent binary constants sometimes contain a ciphertext and its key.
    // This is deliberately only a heuristic; neither pairing nor offset proves
    // that the VM uses them. Bound both work and reported output.
    for (let i=1; i+1<p.constants.length && pairs<256 && out.length<12; i++) {
      const cipher=p.constants[i], key=p.constants[i+1];
      if (!Buffer.isBuffer(cipher) || !Buffer.isBuffer(key) || cipher.length<4 || cipher.length>512 || !key.length || key.length>128 || (readable(cipher) && readable(key))) continue;
      pairs++;
      for (const offset of [0,1]) {
        if (offset >= key.length) continue;
        const value=Buffer.from(cipher.map((byte,j)=>byte ^ key[(j+offset)%key.length]));
        if (readable(value)) add(`${name} constants ${i},${i+1}`,`xor offset ${offset}`,value,1);
      }
    }
    p.prototypes.forEach((child, i) => walk(child, `${name}.${i}`));
  }
  walk(root, 'prototype 0');
  if (xorHint) decode('matched XOR result', 'xor -> ', xorHint, 1);
  return out;
}
module.exports = {decodeBase64, decodeHex, candidates};
