'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize } = require('./normalize-macros');
const prefix = '--[[\n\ndiscord.gg/25ms\n\n--]]\n';

test('reconstructs nested comparisons and lazy operators', () => {
  const input = prefix + 'return _25msIF(_25msOR(_25msLE(a,b),function()return(_25msEQ(c,d))end))';
  const result = normalize(input);
  assert.equal(result.count, 4);
  assert.match(result.output, /\(a\) < \(b\)/);
  assert.match(result.output, / or /);
  assert.match(result.output, /\(c\) == \(d\)/);
  assert.doesNotMatch(result.output, /_25ms(?:IF|OR|LE|EQ)/);
});

test('keeps strings and comments unchanged', () => {
  const input = prefix + 'local s="_25msEQ(1,2)" -- _25msIF(x)\nreturn _25msNOT(false)';
  const out = normalize(input).output;
  assert.match(out, /"_25msEQ\(1,2\)" -- _25msIF\(x\)/);
  assert.match(out, /not \(false\)/);
});

test('rejects missing banner, shadowed macros and unfamiliar lazy forms', () => {
  assert.throws(() => normalize('return _25msIF(true)'), /banner/);
  assert.throws(() => normalize(prefix + 'local _25msEQ = function(a,b) return false end; return _25msEQ(1,2)'), /binding/);
  assert.throws(() => normalize(prefix + 'return _25msOR(a, f)'), /Unsupported/);
  assert.throws(() => normalize(prefix + 'return _25msEQ(1)'), /Unsupported/);
});

test('rejects ordinary input rather than producing a fake recovery', () => {
  assert.throws(() => normalize(prefix + 'print("hello")'), /No supported/);
});
