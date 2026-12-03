'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { makeReadable, luaString } = require('../src/polsec-readable');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'polsec-readable.js');

const PATH = [
  '-- step 1: Q=14 T=472450 s=24',
  'X[14] = getfenv();',
  'X[146] = string.char;',
  'X[94] = X[146](102, 111, 114, 109, 97, 116);',
  'O = J(O, 27);',
  'f, X[537][2][1], F, m = F, f, X[537][2][1], m;',
  'b = E(d, S, b);',
  'X[14] = nil;',
  'O, M = J(2, M), O;',
].join('\n');

test('a state transition and a cleanup are removed and counted', () => {
  const result = makeReadable(PATH);
  assert.equal(result.stats.transitions, 2);
  assert.equal(result.stats.cleanups, 1);
  assert.doesNotMatch(result.text, /= J\(O, 27\)/);
  assert.doesNotMatch(result.text, /J\(2, M\)/);
  assert.doesNotMatch(result.text, /X\[14\] = nil/);
  assert.match(result.text, /-- removed: 2 state transition\(s\), 1 cleanup statement\(s\)/);
});

test('a cell that stores a function is called by its name, and the binding is dropped', () => {
  const result = makeReadable(PATH);
  assert.equal(result.stats.names, 1);
  assert.match(result.text, /-- name: string_char = X\[146\]   \(assigned string\.char\)/);
  assert.doesNotMatch(result.text, /string_char = string\.char/);
  // The legend still names the cell; the code does not use the cell any more.
  assert.doesNotMatch(result.text.split('\n').filter(line => !line.startsWith('--')).join('\n'), /X\[146\]/);
});

test('a string written as char codes is folded into the text it builds', () => {
  const result = makeReadable(PATH);
  assert.equal(result.stats.folded, 1);
  assert.match(result.text, /X\[94\] = "format";/);
});

test('a pure rotation is kept as a comment, not as code', () => {
  const result = makeReadable(PATH);
  assert.equal(result.stats.shuffles, 1);
  assert.match(result.text, /-- shuffle: f, cell2, F, m = F, f, cell2, m;/);
  assert.doesNotMatch(result.text, /^f, cell2, F, m =/m);
});

test('a statement that is not bookkeeping is left exactly as it ran', () => {
  const result = makeReadable(PATH);
  assert.match(result.text, /^b = E\(d, S, b\);$/m);
  assert.match(result.text, /^X\[14\] = getfenv\(\);$/m);
  assert.match(result.text, /^-- step 1: Q=14 T=472450 s=24$/m);
});

test('an assignment the file does not explain is never renamed', () => {
  const result = makeReadable('X[7] = someLocal;\nY = X[7] + 1;');
  assert.equal(result.stats.names, 0);
  assert.match(result.text, /^X\[7\] = someLocal;$/m);
  assert.match(result.text, /^Y = X\[7\] \+ 1;$/m);
});

test('luaString escapes what Lua needs escaped', () => {
  assert.equal(luaString('format'), '"format"');
  assert.equal(luaString('a"b'), '"a\\"b"');
  assert.equal(luaString('a\nb'), '"a\\nb"');
  assert.equal(luaString('\x01'), '"\\1"');
});

test('the command line takes either the report or the path section', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polsec-readable-'));
  const report = path.join(dir, 'report.lua');
  const alone = path.join(dir, 'path.lua');
  fs.writeFileSync(report, `-- header\n-- ==== executed path ====\n${PATH}\n-- ==== end of path ====\n-- ==== contents ====\n-- site 0\n`);
  fs.writeFileSync(alone, PATH);
  const fromReport = path.join(dir, 'a.lua');
  const fromPath = path.join(dir, 'b.lua');
  execFileSync(process.execPath, [SCRIPT, report, '--out', fromReport, '--quiet']);
  execFileSync(process.execPath, [SCRIPT, alone, '--out', fromPath, '--quiet']);
  assert.equal(fs.readFileSync(fromReport, 'utf8'), fs.readFileSync(fromPath, 'utf8'));
  assert.doesNotMatch(fs.readFileSync(fromReport, 'utf8'), /-- ==== contents ====/);
  fs.rmSync(dir, { recursive: true, force: true });
});
