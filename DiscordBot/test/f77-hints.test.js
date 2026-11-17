'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const luaparse = require('luaparse');
const { annotateStringCandidates } = require('../src/f77-hints');

const body = 'f = decrypt\nk = "KEY"\ne = "\\027)82 +8"\nn = 3\nf = f(k, e, n)\nreturn f\n';

test('candidate annotations are adjacent, unverified comments and preserve executable source', () => {
  const result = annotateStringCandidates(body, ['Players']);
  assert.match(result, /-- Possible XOR plaintext \(unverified; call unchanged\): "Players"\nf = f\(k, e, n\)/);
  assert.equal(result.replace(/^-- Possible XOR plaintext.*\n/gm, ''), body);
  assert.deepEqual(luaparse.parse(result, { luaVersion: '5.2' }).body, luaparse.parse(body, { luaVersion: '5.2' }).body);
});

test('does not guess when hints, call arguments, registers or placement do not match', () => {
  assert.equal(annotateStringCandidates(body, ['Other']), body);
  for (const source of [body.replace('f(k, e, n)', 'f(e, k, n)'), body.replace('e = ', 'k = '), body.replace('\nf = f(', '; f = f(')]) {
    assert.equal(annotateStringCandidates(source, ['Players']), source);
  }
  assert.equal(annotateStringCandidates('local = )', ['Players']), 'local = )');
});

test('shows a single unverified XOR hypothesis beside a recognizable byte transform', () => {
  const source = `local d, f, k, e, n
function d(a, b, c)
  local out = ""
  local sub, char = string.sub, string.char
  for i = 1, #b do
    local pos = (i - 1) % c + 1
    out = out .. char(pos) .. sub(b, i, i)
  end
  return out
end
f = d
k = "L\\131\\247\\172\\007\\163(C^E\\221o"
e = "$\\238\\154\\193"
n = 12
f = f(k, e, n)
return f
`;
  const result = annotateStringCandidates(source, []);
  assert.match(result, /-- Possible XOR plaintext \(unverified; call unchanged\): "hmmm"\nf = f\(k, e, n\)/);
  assert.equal(result.replace(/^-- Possible XOR plaintext.*\n/gm, ''), source);
  const unsupported = source.replace('string.char', 'other.word');
  assert.equal(annotateStringCandidates(unsupported, []), unsupported);
});

test('quotes and backslashes remain escaped inside comments', () => {
  const text = 'x"\\';
  const encoded = [...text].map(c => '\\' + String(c.charCodeAt(0) ^ 65).padStart(3, '0')).join('');
  const source = `f = d\nk = "A"\ne = "${encoded}"\nn = 1\nf = f(k, e, n)\n`;
  const result = annotateStringCandidates(source, [text]);
  assert.ok(result.includes(JSON.stringify(text)));
  assert.equal(result.replace(/^-- Possible XOR plaintext.*\n/gm, ''), source);
});
