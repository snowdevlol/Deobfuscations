'use strict';

// Static bootstrap reader for one observed minified Goofy VM profile. This reads
// data only: it does not evaluate Lua, run the resulting graph, or claim that the
// bootstrap is the user's program. Every marker is needed to avoid interpreting a
// different generated algorithm with the wrong parameters.
const { readLuaString, decodeBase91, decompress } = require('./decode');
const LIMIT = 4 * 1024 * 1024;
const MAX_ITEMS = 250000;

function readConcatenated(source, at) {
  let out = '';
  for (let count = 0; count < 128; count++) {
    while (/\s/.test(source[at] || '') && at < source.length) at++;
    const literal = readLuaString(source, at);
    if (!literal || out.length + literal.value.length > LIMIT) throw Error('invalid pool');
    out += literal.value;
    at = literal.end;
    while (/\s/.test(source[at] || '') && at < source.length) at++;
    if (source.slice(at, at + 2) !== '..') return out;
    at += 2;
  }
  throw Error('too many pool segments');
}

function deserializeBootstrap(input) {
  const bytes = Buffer.from(input);
  if (bytes.length > LIMIT) throw Error('bootstrap size limit');
  let at = 0, items = 0;
  const byte = () => { if (at >= bytes.length) throw Error('truncated'); return bytes[at++]; };
  const integer = () => {
    let out = 0, factor = 1;
    for (let i = 0; i < 8; i++) {
      const b = byte();
      out += (((b % 128 - 103) * 51 % 128) + 128) % 128 * factor;
      if (!Number.isSafeInteger(out)) throw Error('integer overflow');
      if (b < 128) return out;
      factor *= 128;
    }
    throw Error('integer overflow');
  };
  function value(depth = 0) {
    if (depth > 64 || ++items > MAX_ITEMS) throw Error('item limit');
    const tag = byte();
    if (tag === 37) return true;
    if (tag === 172) return false;
    if (tag === 4) return integer();
    if (tag === 247) {
      const length = integer();
      if (length > bytes.length - at) throw Error('truncated string');
      const text = bytes.subarray(at, at + length).toString('latin1'); at += length; return text;
    }
    if (tag === 26 || tag === 49) {
      const count = integer();
      if (count > MAX_ITEMS - items || count > bytes.length - at) throw Error('array limit');
      const out = [];
      for (let i = 0; i < count; i++) out.push(tag === 26 ? integer() : value(depth + 1));
      return out;
    }
    if (tag === 7 || tag === 61) {
      const count = integer();
      if (count > MAX_ITEMS - items || count * 2 > bytes.length - at) throw Error('map limit');
      const out = Object.create(null);
      for (let i = 0; i < count; i++) {
        const key = tag === 7 ? value(depth + 1) : integer();
        if (typeof key !== 'string' && typeof key !== 'number') throw Error('unsupported key');
        if (Object.hasOwn(out, key)) throw Error('duplicate key');
        out[key] = value(depth + 1);
      }
      return out;
    }
    throw Error('unsupported tag');
  }
  const graph = value();
  if (at !== bytes.length) throw Error('trailing bytes');
  return graph;
}

function readMinifiedBootstrap(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return { status: 'unsupported' };
  // Exact markers for the measured 197/86/55 cipher and this serializer's
  // integer permutation; other builds use different transformations and tags.
  const poolStart = /getfenv\s+and\s+getfenv\(\)\s*or\s*_ENV\s+or\s*_G\s*;\s*local\s+([A-Za-z_]\w*)\s*=\s*/.exec(source);
  if (!poolStart || !/\*197\+86\+\w+\)%65521/.test(source) || !/\)\*55%256\+1\]/.test(source)
      || !/\(\w+-103\)\*51%128/.test(source)) return { status: 'unsupported' };
  try {
    const pool = readConcatenated(source, poolStart.index + poolStart[0].length);
    const alphabets = /\bdo\s+local\s+([A-Za-z_]\w*)\s*=\s*/g;
    let alphabet = null, match;
    while ((match = alphabets.exec(source)) !== null) {
      const lit = readLuaString(source, match.index + match[0].length);
      if (!lit || lit.value.length !== 91 || new Set(lit.value).size !== 91) continue;
      if (/^\s*;\s*for\s+\w+=1,91\s+do/.test(source.slice(lit.end, lit.end + 50))) { alphabet = lit.value; break; }
    }
    const call = /\blocal\s+\w+\s*=\s*\w+\((\d+),(\d+),(\d+)\);\s*local\s+\w+=\{\};\s*for\s+\w+=0,127\s+do/.exec(source);
    if (!alphabet || !call) return { status: 'unsupported' };
    const [length, offset, initial] = call.slice(1).map(Number);
    if (!Number.isSafeInteger(length) || !Number.isSafeInteger(offset) || !Number.isSafeInteger(initial) || length < 1 || offset < 1 || offset - 1 + length > pool.length || initial > 65520) throw Error('invalid range');
    const encoded = pool.slice(offset - 1, offset - 1 + length);
    const bytes = decodeBase91(encoded, alphabet);
    let seed = initial;
    const decoded = bytes.map((value, i) => {
      seed = (seed * 197 + 86 + i + 1) % 65521;
      return ((value - ((seed + Math.floor(seed / 256)) % 256)) * 55 % 256 + 256) % 256;
    });
    if (decoded[0] !== 216 || decoded.length < 6) throw Error('unexpected bootstrap type');
    const header = decoded.slice(1, 6);
    const size = header[1] + header[2] * 256 + header[3] * 65536 + header[4] * 16777216;
    if (size > LIMIT) throw Error('decompression limit');
    const graph = deserializeBootstrap(decompress(decoded.slice(1)));
    if (!graph || typeof graph !== 'object' || Array.isArray(graph) || !Array.isArray(graph.v) || !graph.g || !graph.d || !graph.H || !graph.R || !Number.isSafeInteger(graph.M)) throw Error('unexpected graph');
    return { status: 'decoded', graph, encodedBytes: length, decodedBytes: size };
  } catch { return { status: 'invalid' }; }
}

module.exports = { readMinifiedBootstrap, deserializeBootstrap };
