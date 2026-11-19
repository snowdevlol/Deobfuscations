'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { extractParameters, recoverCandidate } = require('../../UniversalDecryptionEngine/prometheus-candidate');
const { decodePrometheus } = require('../../UniversalDecryptionEngine/codec');
const original = `
local function update45()
  a=z[E[2]]; b=5; c=a*b; a=7; d=c+a; c=35184372088832; e=d%c; z[E[2]]=e
end
local function update8()
  a=z[E[3]]; b=3; c=a*b; a=257; d=c%a; z[E[3]]=d; b=1; a=z[E[3]]; c=a~=b
end
local function init()
  f,V=35184372088832,1; n=z[E[3]]; U=n; n=k%f; Z,H,b=255,V,A(1); z[E[4]]=n;
  V=0; G=k%Z; Z,D=2,V>H; f=G+Z; z[E[5]]=f; G=#C; Z,B=A(1),1; I[k]=Z;
  Z=9; e,o,V=G,123,B-H
end
`;
const stub = `local strings = {}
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
`;
function encode(text, params) {
  const plain = Buffer.from(text), zeros = decodePrometheus(Buffer.alloc(plain.length), params);
  return Buffer.from(plain.map((c, i) => (c - (i ? plain[i-1] : params.initial)
    - ((zeros[i] - (i ? zeros[i-1] : params.initial)) & 255) + 512) & 255));
}
function quote(b) { return '"' + [...b].map(n => `\\${String(n).padStart(3, '0')}`).join('') + '"'; }

test('extracts non-hardcoded parameters and recovers literal calls as a marked candidate', () => {
  const p = extractParameters(original);
  assert.deepEqual(p, { mul45: 5, add45: 7, mul8: 3, initial: 9 });
  const cipher = quote(encode('Hello, test!', { ...p, seed: 1234 }));
  const src = stub + `-- decode(${cipher}, 1234) remains a comment\nlocal x = proxy[(decode(${cipher}, 1234))]\nlocal y = decode(${cipher}, 1234)\nlocal alias = decode\nreturn x\n`;
  const result = recoverCandidate(src, p);
  assert.equal(result.report.decoded, 2); assert.equal(result.report.simplified, 1);
  assert.equal(result.report.unexaminedFunctionReferences, 1);
  assert.match(result.source, /HEURISTIC RECOVERY CANDIDATE/);
  assert.match(result.source, /local x = "Hello, test!"/);
  assert.match(result.source, /local y = decode\("Hello, test!", 1234\)/);
  assert.ok(result.source.includes(`-- decode(${cipher}, 1234) remains a comment`));
});

test('rejects unsupported, ambiguous, or syntactically invalid originals', () => {
  assert.throws(() => extractParameters('return 1'), /unsupported/);
  assert.throws(() => extractParameters(original + '\n' + original), /ambiguous/);
  assert.throws(() => extractParameters(original + '\nlocal bad = ('), /syntax/);
  assert.throws(() => extractParameters(original.replace('z[E[2]]=e', 'z[E[9]]=e')), /unsupported/);
});

test('does not touch unknown stubs, interpolations, malformed escapes, or colliding seeds', () => {
  const p = extractParameters(original);
  assert.throws(() => recoverCandidate('return decode("aa", 1)', p), /stub/);
  assert.throws(() => recoverCandidate(stub + 'return `decode("x", 1)`', p), /interpolation/);
  assert.throws(() => recoverCandidate(stub + 'return decode("\\q", 1)', p), /escape/);
  assert.throws(() => recoverCandidate(stub + 'local a=decode("x", 1); return decode("y", 1)', p), /conflicting seed/);
  assert.throws(() => recoverCandidate(stub + '-- decode("x", 1)\nreturn "decode(\\"x\\", 1)"', p), /no literal calls/);
});

test('long literals, binary data, and UTF-8 round-trip into Lua literals', async () => {
  const p = extractParameters(original);
  const expected = decodePrometheus(Buffer.from('A\n'), { ...p, seed: 42 });
  const r = recoverCandidate(stub + 'local x = proxy[(decode([[\nA\n]], 42))]', p);
  assert.equal(r.report.decoded, 1);
  const literal = /local x = ("(?:[^"\\]|\\.)*")/.exec(r.source)?.[1];
  assert.ok(literal);
  const { LuauState } = await import('luau-web'); const state = await LuauState.createAsync();
  const script = `local x = ${literal}; assert(#x == ${expected.length}); ` +
    [...expected].map((b, i) => `assert(string.byte(x, ${i + 1}) == ${b})`).join('; ');
  try { await state.loadstring(script, '=trusted-synthetic-bytes', true)(); } finally { state.destroy(); }
  const cipher = quote(encode('Hello 😀', { ...p, seed: 1234 }));
  const unicode = recoverCandidate(stub + `return proxy[(decode(${cipher}, 1234))]`, p);
  assert.ok(unicode.source.includes('"Hello 😀"'));
});

test('offline CLI extracts parameters and refuses to overwrite any file', t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-prometheus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'original.lua'), output = path.join(dir, 'output.lua'), candidate = path.join(dir, 'candidate.lua');
  fs.writeFileSync(input, original);
  const p = { seed: 1234, mul45: 5, add45: 7, mul8: 3, initial: 9 };
  fs.writeFileSync(output, stub + `return proxy[(decode(${quote(encode('Automatic!', p))}, 1234))]`);
  const cli = path.resolve(__dirname, '../../UniversalDecryptionEngine/recover-candidate.js');
  const invoke = () => spawnSync(process.execPath, [cli, input, output, candidate], { encoding: 'utf8' });
  const first = invoke(); assert.equal(first.status, 0, first.stderr);
  const report = JSON.parse(first.stdout); assert.equal(report.decoded, 1); assert.equal(report.mode, 'unverified-candidate');
  assert.match(fs.readFileSync(candidate, 'utf8'), /return "Automatic!"/);
  const before = fs.readFileSync(candidate, 'utf8');
  const second = invoke(); assert.notEqual(second.status, 0); assert.equal(fs.readFileSync(candidate, 'utf8'), before);
  const bad = spawnSync(process.execPath, [cli, input, output, output], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
});

test('accepts a formatted cache stub after a line-comment banner', () => {
  const p = extractParameters(original);
  const cipher = quote(encode('Formatted!', { ...p, seed: 1234 }));
  const formattedStub = stub.replace('(setmetatable({}, { __index = strings, __metatable = nil }))',
    'setmetatable({}, { __index = strings, __metatable = nil })');
  const input = '-- local function banner text\n' + formattedStub + `return proxy[decode(${cipher}, 1234)]`;
  const r = recoverCandidate(input, p);
  assert.equal(r.report.simplified, 1);
  assert.match(r.source, /-- local function banner text/);
  assert.match(r.source, /return "Formatted!"/);
});
