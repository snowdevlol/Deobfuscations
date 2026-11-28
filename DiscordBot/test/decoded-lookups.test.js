'use strict';

// A virtualised payload stores the names it looks up as byte arrays and rebuilds
// them at run time. Those names are the payload's API surface: recovering them
// statically is still possible when the VM aborts before using them.

const test = require('node:test');
const assert = require('node:assert');

const { decodeGlobalLookups, decodeName, findDecoder } = require('../src/decoded-lookups');

// Encode with the same formula the decoder uses, so the sample is generated the
// way a real one is laid out rather than hand-written.
function encode(name, key, stride = 17, offset = 5) {
  const bytes = [];
  for (let i = 0; i < name.length; i += 1) {
    bytes.push((name.charCodeAt(i) ^ key ^ (((i * stride + offset) % 256))) & 0xff);
  }
  return `{${bytes.join(',')}}`;
}

function sample(names, key) {
  return [
    'local char, bxor = string.char, bit32.bxor',
    'local D=function(c) local s=char() for i=1,#c do s=s..char(bxor(c[i],' + key + ',((i-1)*17+5)%256)) end return s end',
    ...names.map((name) => `local v = env[D(${encode(name, key)})]`),
  ].join('\n');
}

test('recovering the lookup names finds the key and every name', () => {
  const names = ['Instance', 'Vector3', 'FindFirstChild', '_G'];
  const found = decodeGlobalLookups(sample(names, 166));
  assert.ok(found, 'decoding should succeed');
  assert.strictEqual(found.key, 166);
  assert.deepStrictEqual(found.names, names);
  assert.strictEqual(found.lookups, names.length);
});

test('the key is recovered, not assumed', () => {
  const names = ['Random', 'NextInteger'];
  for (const key of [0, 1, 42, 200, 255]) {
    const found = decodeGlobalLookups(sample(names, key));
    assert.ok(found, `key ${key} should be solvable`);
    assert.strictEqual(found.key, key);
    assert.deepStrictEqual(found.names, names);
  }
});

test('the stride and offset come from the source, not from a fixed constant', () => {
  const names = ['Magnitude', 'BrickColor'];
  const source = [
    'local D=function(c) local s=string.char() for i=1,#c do s=s..string.char(bit32.bxor(c[i],91,((i-1)*31+9)%256)) end return s end',
    ...names.map((name) => `local v = env[D(${encode(name, 91, 31, 9)})]`),
  ].join('\n');
  const found = decodeGlobalLookups(source);
  assert.ok(found);
  assert.strictEqual(found.stride, 31);
  assert.strictEqual(found.offset, 9);
  assert.deepStrictEqual(found.names, names);
});

test('a payload whose layout is not fully understood yields nothing rather than a guess', () => {
  // One array decodes to an identifier and one does not: the key cannot be
  // trusted, so no names are reported.
  const source = [
    'local D=function(c) local s=string.char() for i=1,#c do s=s..string.char(bit32.bxor(c[i],7,((i-1)*17+5)%256)) end return s end',
    `local a = env[D(${encode('Instance', 7)})]`,
    'local b = env[D({1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20})]',
  ].join('\n');
  assert.strictEqual(decodeGlobalLookups(source), null);
});

test('source with no decode helper is left alone', () => {
  assert.strictEqual(decodeGlobalLookups('local x = 1\nreturn x\n'), null);
  assert.strictEqual(findDecoder('print("hi")'), null);
});

test('decoding is arithmetic only and cannot execute the target', () => {
  // The array is data; a name longer than an identifier or containing control
  // bytes is never produced as a name.
  assert.strictEqual(decodeName([0, 0], 0, 17, 5), String.fromCharCode(5) + String.fromCharCode(22));
});

test('.dump recovers the names and writes them into the delivered file', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { runDump } = require('../src/tools');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookups-'));
  const input = path.join(dir, 'payload.lua');
  const output = path.join(dir, 'payload.out.lua');
  // A statement keeps the runtime trace non-empty; the names are what matters.
  fs.writeFileSync(input, `${sample(['Instance', 'Random', 'Magnitude'], 200)}\nprint("ok")\n`);

  const result = await runDump(input, output, { runtime: 'luau' });
  assert.ok(result.globalLookups, 'lookups must be reported without being asked for');
  assert.strictEqual(result.globalLookups.key, 200);
  assert.deepStrictEqual(result.globalLookups.names, ['Instance', 'Random', 'Magnitude']);

  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /Global names recovered from the virtualised payload/);
  assert.match(text, /"Magnitude",/);
});

test('a clean file gains no lookup section', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { runDump } = require('../src/tools');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookups-'));
  const input = path.join(dir, 'plain.lua');
  const output = path.join(dir, 'plain.out.lua');
  fs.writeFileSync(input, 'print("ok")\n');
  const result = await runDump(input, output, { runtime: 'luau' });
  assert.strictEqual(result.globalLookups, undefined);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /Global names recovered/);
});
