'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { finalScan } = require('../src/universal-final-scan');
const { scan } = require('../../UniversalDecryptionEngine/scan');

test('AST scan folds only proven literal concatenation without guessing encoded data', () => {
  const src = `local s = 'A' .. "B"\nlocal a = "SGVsbG8="\nlocal b = decoder("41")\nlocal c = 'a' .. f()\n`;
  const { source, report } = scan(src);
  assert.match(source, /local s = "AB"/);
  assert.match(source, /"SGVsbG8="/); assert.match(source, /decoder\("41"\)/);
  assert.match(source, /'a' \.\. f\(\)/);
  assert.equal(report.concatFolded, 1); assert.equal(report.encrypted, 'unknown');
});

test('final scan integrates each of eight engine outputs; excludes WeAreDevs and partial reports', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'universal-scan-'));
  t.after(() => fs.rm(dir, { recursive:true, force:true }));
  const output = path.join(dir, 'out.lua');
  for (const key of ['rbxlol','moonsecv2','moonsec','ironveil','hercules','luast','clyde','f77']) {
    await fs.writeFile(output, 'return "one" .. "two"');
    const result = await finalScan(key, output, {}, { tmpDir:dir, timeoutMs:30000 });
    assert.equal(result.universalScan.status, 'scanned', key); assert.equal(result.universalScan.concatFolded, 1, key);
    assert.equal(await fs.readFile(output, 'utf8'), 'return "onetwo"');
  }
  for (const [key, result] of [['wearedevs', {}], ['hercules', {partialAnalysis:true}]]) {
    await fs.writeFile(output, 'return "one" .. "two"');
    const scanned = await finalScan(key, output, result, { tmpDir:dir });
    assert.equal(scanned.universalScan, undefined); assert.equal(await fs.readFile(output, 'utf8'), 'return "one" .. "two"');
  }
});

test('Lua/Luau synthetic execution agrees and preserves external calls', async () => {
  const src = 'local x = "one" .. "two"\nprint(x)\nreturn x';
  const output = scan(src).source;
  const { LuauState } = await import('luau-web'); const state = await LuauState.createAsync();
  const harness = `local observed = {}\nlocal function print(v) table.insert(observed,v) end\nlocal function before()\n${src}\nend\nlocal function after()\n${output}\nend\nlocal x=before(); local a=table.concat(observed,","); table.clear(observed); local y=after(); assert(x==y and a==table.concat(observed,","))`;
  try { await state.loadstring(harness, '=trusted-universal', true)(); } finally { state.destroy(); }
});

test('unsupported syntax is never rewritten', () => {
  const source = 'local x = "A" .. "B"\nlocal y = (';
  const result = scan(source); assert.equal(result.source, source); assert.equal(result.report.status, 'unsupported-syntax');
});

test('decodes proven printable hex and decimal escapes, preserving runtime bytes', async () => {
  const input = 'return "\\x48\\105"';
  const r = scan(input);
  assert.equal(r.source, 'return "Hi"');
  assert.equal(r.report.escapeDecoded, 2);
  const { LuauState } = await import('luau-web'); const state = await LuauState.createAsync();
  const harness = `local function before()\n${input}\nend\nlocal function after()\n${r.source}\nend\nassert(before() == after())`;
  try { await state.loadstring(harness, '=trusted-numeric-escapes', true)(); } finally { state.destroy(); }
  const opaque = 'return "\\255"'; assert.equal(scan(opaque).source, opaque);
});

test('bounded scan handles large Luau input without guessing encoded strings', () => {
  const source = 'local x = "literal"\n'.repeat(55000);
  assert.ok(Buffer.byteLength(source) > 1000000);
  const result = scan(source);
  assert.ok(['scanned', 'node-limit'].includes(result.report.status));
  assert.equal(result.source, source);
  assert.equal(result.report.encrypted, 'unknown');
});

test('edits preserve surrounding Unicode, comments, and escape boundaries', () => {
  const source = '-- أهلاً 😄\nlocal a = "\\0653" .. "\\x5c"\nreturn a -- comment\n';
  const result = scan(source);
  assert.equal(result.source, '-- أهلاً 😄\nlocal a = "A3\\\\"\nreturn a -- comment\n');
  assert.equal(result.report.concatFolded, 1);
  assert.equal(result.report.escapeDecoded, 2);
});
