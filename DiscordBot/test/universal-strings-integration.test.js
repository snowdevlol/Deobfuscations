'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { runTool } = require('../src/tools');
const { recoverStringsCandidate } = require('../src/universal-final-scan');
const { decodePrometheus } = require('../../UniversalDecryptionEngine/codec');
const original = `local function update45()
  a=z[E[2]] b=5 c=a*b a=7 d=c+a c=35184372088832 e=d%c z[E[2]]=e
end
local function update8()
  a=z[E[3]] b=3 c=a*b a=257 d=c%a z[E[3]]=d b=1 a=z[E[3]] c=a~=b
end
local function init()
  f,V=35184372088832,1 n=z[E[3]] U=n n=k%f Z,H,b=255,V,A(1) z[E[4]]=n
  V=0 G=k%Z Z,D=2,V>H f=G+Z z[E[5]]=f G=#C Z,B=A(1),1 I[k]=Z
  Z=9 e,o,V=G,123,B-H
end`;
const params = { mul45: 5, add45: 7, mul8: 3, initial: 9, seed: 1234 };
function encrypt(text) {
  const plain = Buffer.from(text), zeros = decodePrometheus(Buffer.alloc(plain.length), params);
  return Buffer.from(plain.map((v,i) => (v - (i ? plain[i-1] : params.initial)
    - ((zeros[i] - (i ? zeros[i-1] : params.initial)) & 255) + 512) & 255));
}
const literal = '"' + [...encrypt('Automatic strings')].map(x => `\\${String(x).padStart(3, '0')}`).join('') + '"';
const source = `local strings = {}
local proxy = (setmetatable({}, { __index = strings, __metatable = nil }))
local function decode(cipher, seed)
  local a = seed
  local b = strings
  if not strings[seed] then
    strings[seed] = ""
    return
  end
  return seed
end
return proxy[(decode(${literal}, 1234))]\n`;
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'universal-strings-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  await fs.writeFile(input, original); await fs.writeFile(output, source);
  return { dir, input, output };
}
test('real runTool path for MoonSec V2 preserves output and attaches a candidate', async t => {
  const { dir, input, output } = await fixture(t);
  await fs.rm(output);
  const result = await runTool('moonsecv2', input, output, {
    paths: { moonsecV2Adapter: path.join(dir, 'adapter.py') }, tmpDir: dir, timeoutMs: 30000,
    runProcess: async () => { await fs.writeFile(output, source); return { stdout:'', stderr:'', code:0 }; },
  });
  assert.ok(result.stringsCandidate, JSON.stringify(result));
  assert.equal(result.stringsCandidate.decoded, 1);
  assert.match(await fs.readFile(result.stringsCandidate.outputPath, 'utf8'), /Automatic strings/);
  assert.doesNotMatch(await fs.readFile(output, 'utf8'), /Automatic strings/);
});
test('selected outputs including WeAreDevs can trigger recovery; partial reports cannot', async t => {
  const { dir, input, output } = await fixture(t);
  for (const key of ['rbxlol','moonsecv2','moonsec','ironveil','hercules','luast','clyde','f77','wearedevs']) {
    const result = await recoverStringsCandidate(key, input, output, {}, { tmpDir: dir });
    assert.equal(result.stringsCandidate?.decoded, 1, key);
    assert.match(await fs.readFile(result.stringsCandidate.outputPath, 'utf8'), /Automatic strings/);
    assert.equal(await fs.readFile(output, 'utf8'), source);
  }
  await fs.rm(output + '.strings-candidate.txt', { force: true });
  for (const [key, result] of [['wearedevs', { partialAnalysis: true }], ['hercules', { partialAnalysis: true }]]) {
    const r = await recoverStringsCandidate(key, input, output, result, { tmpDir: dir });
    assert.equal(r.stringsCandidate, undefined); assert.equal(r.stringsCandidateUnavailable, undefined);
    await assert.rejects(fs.stat(output + '.strings-candidate.txt'), { code: 'ENOENT' });
  }
});
test('ambiguous original, timeout or oversized candidate do not replace the engine result', async t => {
  const { dir, input, output } = await fixture(t);
  await fs.writeFile(input, original + '\n' + original);
  let r = await recoverStringsCandidate('moonsecv2', input, output, {}, { tmpDir: dir });
  assert.equal(r.stringsCandidateUnavailable, true); assert.equal(r.stringsCandidate, undefined);
  assert.equal(await fs.readFile(output, 'utf8'), source);
  await fs.writeFile(input, original);
  r = await recoverStringsCandidate('moonsecv2', input, output, {}, { tmpDir: dir, timeoutMs: 1 });
  assert.equal(r.stringsCandidateUnavailable, true); assert.equal(await fs.readFile(output, 'utf8'), source);
  r = await recoverStringsCandidate('moonsecv2', input, output, {}, { tmpDir: dir, maxOutputBytes: 8 });
  assert.equal(r.stringsCandidateUnavailable, true); assert.equal(await fs.readFile(output, 'utf8'), source);
  await assert.rejects(fs.stat(output + '.strings-candidate.txt'), { code: 'ENOENT' });
});

test('ordinary metatable output is not treated as the target stub', async t => {
  const { dir, input, output } = await fixture(t);
  const ordinary = 'local x = setmetatable({}, { __index = {}, __metatable = false })\nlocal function f() return x end\nreturn f()';
  await fs.writeFile(output, ordinary);
  const r = await recoverStringsCandidate('moonsecv2', input, output, {}, { tmpDir: dir });
  assert.equal(r.stringsCandidateUnavailable, true);
  assert.equal(r.stringsCandidate, undefined);
  assert.equal(await fs.readFile(output, 'utf8'), ordinary);
});

test('WeAreDevs engine path gets only the separate candidate post-pass', async t => {
  const { dir, input, output } = await fixture(t);
  const result = await runTool('wearedevs', input, output, {
    paths: { weAreDevsDir: dir }, tmpDir: dir, timeoutMs: 30000,
    runProcess: async () => { await fs.writeFile(output, source); return { stdout: 'WRD_REVIEW_V1:ok\n', stderr: '', code: 0 }; },
  });
  assert.ok(result.stringsCandidate, JSON.stringify(result));
  assert.equal(result.stringsCandidate.decoded, 1);
  assert.equal(result.universalScan, undefined);
  assert.match(await fs.readFile(result.stringsCandidate.outputPath, 'utf8'), /Automatic strings/);
  assert.doesNotMatch(await fs.readFile(output, 'utf8'), /Automatic strings/);
});

test('WeAreDevs raw non-UTF-8 Lua strings are decoded without corrupting bytes', async t => {
  const { dir, input, output } = await fixture(t);
  const bytes = encrypt('Automatic strings');
  assert.ok(bytes.some(b => b >= 128));
  const rawLiteral = Buffer.concat([...bytes].map(b => {
    if (b >= 128) return Buffer.from([b]);
    if (b < 32 || b === 127 || b === 34 || b === 92) return Buffer.from(`\\${String(b).padStart(3, '0')}`);
    return Buffer.from([b]);
  }));
  const marker = 'return proxy[(decode(';
  const start = source.indexOf(marker), end = source.indexOf(', 1234))]', start);
  assert.ok(start >= 0 && end > start);
  const rawOutput = Buffer.concat([Buffer.from(source.slice(0, start)), Buffer.from('local other = "'), Buffer.from([255]),
    Buffer.from('"\n' + marker + '"'), rawLiteral, Buffer.from('"' + source.slice(end))]);
  const result = await runTool('wearedevs', input, output, {
    paths: { weAreDevsDir: dir }, tmpDir: dir, timeoutMs: 30000,
    runProcess: async () => { await fs.writeFile(output, rawOutput); return { stdout: 'WRD_REVIEW_V1:ok\n', stderr: '', code: 0 }; },
  });
  assert.equal(result.formattingWarning, true);
  assert.ok(result.stringsCandidate, JSON.stringify(result));
  assert.deepEqual(await fs.readFile(output), rawOutput);
  const candidate = await fs.readFile(result.stringsCandidate.outputPath, 'utf8');
  assert.match(candidate, /Automatic strings/);
  assert.match(candidate, /local other = "\\255"/);
});
