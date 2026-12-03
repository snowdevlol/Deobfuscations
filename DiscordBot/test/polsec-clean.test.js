'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { cleanLua, isConstantValue } = require('../src/polsec-clean');
const { compileLuau } = require('../src/polsec-compile');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'polsec-clean.js');

const READABLE = [
  '-- readable view of the executed path',
  '-- removed: 2 state transition(s)',
  '',
  '-- name: string_char = X[146]   (assigned string.char)',
  '',
  '-- step 1: Q=14 T=472450 s=24',
  'X[146] = string.char;',
  'X[94] = X[146](102, 111, 114, 109, 97, 116);',
  'X[230] = X[159][X[94]];',
  'X[159] = string;',
  'X[14] = getfenv();',
  'E = function(C, A, bt)',
  '  return X[146](A);',
  'end;',
  'b = E(d, S, b);',
].join('\n');

test('comments and trace labels are removed and counted', () => {
  const result = cleanLua(READABLE);
  assert.equal(result.stats.comments, 4);
  assert.doesNotMatch(result.text, /-- step 1/);
  assert.doesNotMatch(result.text, /readable view/);
});

test('a cell written once with a constant is inlined at its reads', () => {
  const result = cleanLua(READABLE);
  assert.match(result.text, /^v230 = string\["format"\]$/m);
  assert.doesNotMatch(result.text, /X\[94\]|X\[159\]/);
});

test('a write with a call on the right is never removed, even if nothing reads it', () => {
  const result = cleanLua(READABLE);
  assert.match(result.text, /^v14 = getfenv\(\)$/m);
});

test('a dead write of a literal is removed', () => {
  const result = cleanLua('X[5] = 12;\nb = 1;\n');
  assert.equal(result.stats.dropped, 1);
  assert.doesNotMatch(result.text, /v5|X\[5\]/);
});

test('the decoders are named for what they are, and the calls follow', () => {
  const result = cleanLua(READABLE);
  assert.equal(result.stats.decoders, 1);
  assert.match(result.text, /^local decode_v1 = function\(C, A, bt\)$/m);
  assert.match(result.text, /^b = decode_v1\(d, S, b\)$/m);
  assert.match(result.text, /decoders: E -> decode_v1/);
});

test('a name the readable view invented goes back to the dotted name', () => {
  const result = cleanLua(READABLE);
  assert.match(result.text, /return string\.char\(A\)/);
  assert.doesNotMatch(result.text, /string_char/);
});

test('semicolons go and blank lines collapse', () => {
  const result = cleanLua('a = 1;\n\n\n\nb = 2;\n');
  assert.match(result.text, /^a = 1$/m);
  assert.match(result.text, /^b = 2$/m);
  assert.doesNotMatch(result.text, /\n{3,}/);
});

test('without the header the file is only code', () => {
  const result = cleanLua(READABLE, { header: false });
  assert.doesNotMatch(result.text, /^--/m);
  assert.match(result.text, /^local decode_v1 = function/m);
});

test('isConstantValue accepts literals and globals, and refuses an expression', () => {
  assert.equal(isConstantValue('"x"'), true);
  assert.equal(isConstantValue('12'), true);
  assert.equal(isConstantValue('string'), true);
  assert.equal(isConstantValue('f(a)'), false);
  assert.equal(isConstantValue('a + b'), false);
});

test('the cleaned file is Luau the compiler accepts', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polsec-clean-'));
  const readable = path.join(dir, 'readable.lua');
  const clean = path.join(dir, 'clean.luau');
  fs.writeFileSync(readable, READABLE);
  execFileSync(process.execPath, [SCRIPT, readable, '--out', clean, '--quiet']);
  const verdict = await compileLuau(fs.readFileSync(clean, 'utf8'));
  assert.deepEqual(verdict.errors, []);
  assert.equal(verdict.ok, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('report, path section and readable file all clean to the same bytes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polsec-clean-'));
  const report = path.join(dir, 'report.lua');
  const readable = path.join(dir, 'readable.lua');
  fs.writeFileSync(report, `-- h\n-- ==== executed path ====\n${READABLE}\n-- ==== end of path ====\n-- ==== contents ====\n`);
  fs.writeFileSync(readable, READABLE);
  const outA = path.join(dir, 'a.luau');
  const outB = path.join(dir, 'b.luau');
  execFileSync(process.execPath, [SCRIPT, report, '--out', outA, '--quiet']);
  execFileSync(process.execPath, [SCRIPT, readable, '--out', outB, '--quiet']);
  assert.equal(fs.readFileSync(outA, 'utf8'), fs.readFileSync(outB, 'utf8'));
  fs.rmSync(dir, { recursive: true, force: true });
});
