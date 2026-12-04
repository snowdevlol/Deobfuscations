'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readMinifiedBootstrap, deserializeBootstrap } = require('../src/goofy-v14/minified-bootstrap');

// Independent encoder for the measured profile. This creates synthetic data only;
// no third-party sample or executable Lua is needed for the regression test.
function number(n) {
  const out = [];
  do {
    const part = n % 128; n = Math.floor(n / 128);
    // 51 inverse mod 128 is 123.
    out.push(((part * 123 + 103) % 128) + (n ? 128 : 0));
  } while (n);
  return out;
}
function value(v) {
  if (typeof v === 'number') return [4, ...number(v)];
  if (typeof v === 'string') { const b = [...Buffer.from(v, 'latin1')]; return [247, ...number(b.length), ...b]; }
  if (Array.isArray(v)) return [49, ...number(v.length), ...v.flatMap(value)];
  const entries = Object.entries(v); return [7, ...number(entries.length), ...entries.flatMap(([k, val]) => [...value(k), ...value(val)])];
}
function encode91(bytes, alphabet) {
  let buffer = 0, bits = 0, out = '';
  for (const byte of bytes) {
    buffer += byte * (2 ** bits); bits += 8;
    if (bits > 13) {
      let v = buffer % 8192;
      if (v > 88) { buffer = Math.floor(buffer / 8192); bits -= 13; }
      else { v = buffer % 16384; buffer = Math.floor(buffer / 16384); bits -= 14; }
      out += alphabet[v % 91] + alphabet[Math.floor(v / 91)];
    }
  }
  if (bits) { out += alphabet[buffer % 91]; if (bits > 7 || buffer > 90) out += alphabet[Math.floor(buffer / 91)]; }
  return out;
}
function sample(graph) {
  const raw = value(graph), n = raw.length;
  const data = [216, 0, n % 256, Math.floor(n / 256) % 256, Math.floor(n / 65536) % 256, 0, ...raw];
  let seed = 123;
  const encrypted = data.map((b, i) => {
    seed = (seed * 197 + 86 + i + 1) % 65521;
    // 135 is the multiplicative inverse of 55 modulo 256.
    return (b * 135 + seed + Math.floor(seed / 256)) % 256;
  });
  const alphabet = Array.from({length:91}, (_, i) => String.fromCharCode(33 + i)).join('');
  const pool = encode91(encrypted, alphabet);
  return `([[abc]]):gsub(".+",function(z) end);local X="runtime error-1301";local env=getfenv and getfenv()or _ENV or _G;local pool=${JSON.stringify(pool)};do local alphabet=${JSON.stringify(alphabet)};for i=1,91 do x[i]=i end;end;local y=E(${pool.length},1,123);local n={};for k=0,127 do n[k]=(k-103)*51%128 end;local function E() seed=(seed*197+86+k)%65521; q=(q)*55%256+1] end`;
}

test('statically decodes only a verified bootstrap graph, not the protected payload', () => {
  const graph = { v: [12, 42], R: {a:1}, H: {b:2}, d: {c:3}, g: {d:4}, M: 1 };
  const result = readMinifiedBootstrap(sample(graph));
  assert.equal(result.status, 'decoded');
  assert.deepEqual(result.graph.v, [12,42]);
  assert.equal(result.graph.M, 1);
  assert.equal(result.graph.g.d, 4);
});
test('rejects unrecognized, corrupted, huge and malformed bootstrap data', () => {
  assert.equal(readMinifiedBootstrap('print(1)').status, 'unsupported');
  assert.equal(readMinifiedBootstrap('x'.repeat(2 * 1024 * 1024 + 1)).status, 'unsupported');
  assert.throws(() => deserializeBootstrap(Buffer.from([49, ...number(200000), 1])));
  assert.throws(() => deserializeBootstrap(Buffer.from([247, ...number(20), 1])));
  assert.throws(() => deserializeBootstrap(Buffer.from([4, ...number(1), 0])));
});


test('bot refuses bootstrap-only graphs rather than presenting them as recovered source', async () => {
  const { logSource } = require('../src/goofy-v14/logger');
  const source = sample({v:[1,2],R:{},H:{},d:{},g:{},M:1});
  const result = await logSource(source, {trace:false});
  assert.equal(result.errorCode, 'GOOFY_V14_BOOTSTRAP_ONLY');
  assert.equal(result.status, 'not_decoded');
  assert.deepEqual(result.bootstrap, {nodes:2, prototypes:0});
  assert.equal(result.recovered, '');
});

function variantNumber(n) {
  const parts = [];
  do { parts.unshift(n % 128); n = Math.floor(n / 128); } while (n);
  return parts.map((part, i) => (part * 101 + 77) % 128 + (i === parts.length - 1 ? 128 : 0));
}
function variantValue(v) {
  if (typeof v === 'number') return [210, ...variantNumber(v)];
  if (typeof v === 'string') { const b = [...Buffer.from(v, 'latin1')]; return [118, ...variantNumber(b.length), ...b]; }
  if (Array.isArray(v)) return [71, ...variantNumber(v.length), ...v.slice().reverse().flatMap(variantValue)];
  const entries = Object.entries(v);
  return [207, ...variantNumber(entries.length), ...entries.flatMap(([k, val]) => [...variantValue(k), ...variantValue(val)])];
}
function variantSample(graph) {
  const raw = variantValue(graph), n = raw.length;
  const data = [109, 0, n % 256, Math.floor(n / 256) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 16777216), ...raw];
  let seed = 123;
  const encrypted = data.map((b, i) => {
    seed = ((seed * 277 + 129 - (i + 1)) % 65521 + 65521) % 65521;
    return (((seed + Math.floor(seed / 16) * 22 + 129) % 256 - b * 53) % 256 + 256) % 256;
  });
  const alphabet = Array.from({length:91}, (_, i) => String.fromCharCode(33 + i)).join('');
  const pool = encode91(encrypted, alphabet);
  return `([[abc]]):gsub(".+",function(z) end);local X="runtime error-1301";local env=getfenv and getfenv()or _ENV or _G;local pool=${JSON.stringify(pool)};do local alphabet=${JSON.stringify(alphabet)};for i=1,91 do x[i]=i end;end;local y=E(123,1,${pool.length});local n={};for k=0,127 do n[k]=(k-77)*109%128 end;local function E() seed=(seed*277+129-k)%65521; q=((seed+(seed-seed%16)/16*22+129)%256-R[k])*29%256+1] end`;
}

test('decodes the second bootstrap profile with big-endian integers and reversed arrays', async () => {
  const graph = { D: [123, [1, 2, 3], 'x'.repeat(70000)], f: {}, O: {}, H: {}, b: {}, S: { x: 1 }, g: 32768 };
  const source = variantSample(graph);
  const result = readMinifiedBootstrap(source);
  assert.equal(result.status, 'decoded');
  assert.deepEqual(result.graph.D.slice(0, 2), [123, [1, 2, 3]]);
  assert.equal(result.graph.g, 32768);
  assert.equal(result.nodes, 5);
  assert.equal(result.prototypes, 1);
  const observation = await require('../src/goofy-v14/logger').logSource(source, { trace: false });
  assert.equal(observation.errorCode, 'GOOFY_V14_BOOTSTRAP_ONLY');
  assert.equal(observation.recovered, '');
});
