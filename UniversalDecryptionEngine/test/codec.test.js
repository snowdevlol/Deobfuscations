'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decode } = require('../codec');
const d = (s, stages) => decode(Buffer.from(s), stages).toString();
test('strict base16, base32, base64 and ascii85 use explicit algorithms', () => {
  assert.equal(d('48656c6c6f', [{type:'hex'}]), 'Hello');
  assert.equal(d('JBSWY3DP', [{type:'base32'}]), 'Hello');
  assert.equal(d('SGVsbG8=', [{type:'base64'}]), 'Hello');
  assert.equal(d('87cURDZ', [{type:'ascii85'}]), 'Hello');
});
test('caller-supplied repeating and rolling xor compose with base encoding', () => {
  const plain = Buffer.from('synthetic'), key = Buffer.from([2,9,4]);
  const cipher = Buffer.from(plain.map((v,i) => v ^ key[i % key.length] ^ ((7 + 3*i) & 255)));
  const result = decode(Buffer.from(cipher.toString('base64')), [{type:'base64'}, {type:'xor', key, start:7, step:3}]);
  assert.deepEqual(result, plain);
  assert.equal(d(Buffer.from('NDE0Mg==').toString(), [{type:'base64'}, {type:'hex'}]), 'AB');
});
test('custom alphabet is explicit and invalid or ambiguous encodings fail closed', () => {
  const standard = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const reverse = [...standard].reverse().join('');
  const custom = [...'SGVsbG8='].map(c => c === '=' ? '=' : reverse[standard.indexOf(c)]).join('');
  assert.equal(d(custom, [{type:'base64', alphabet:reverse}]), 'Hello');
  for (const [input, type] of [['A','base64'],['AB==','base64'],['AA=A','base64'],['JBSWY3D=','base32'],['0','hex'],['!','ascii85']]) {
    assert.throws(() => d(input, [{type}]));
  }
  assert.throws(() => d('a', [{type:'xor', key:Buffer.alloc(0)}]));
  assert.throws(() => d('a', [{type:'unknown'}]));
});

test('Prometheus-style strings require explicit parameters and decode binary bytes', () => {
  const stage = { type: 'prometheus-strings', seed: 22126428612671, mul45: 213,
    add45: 27552854471197, mul8: 201, initial: 204 };
  assert.equal(decode(Buffer.from([186, 25, 188, 73, 210, 26]), [stage]).toString(), 'Loaded');
  assert.throws(() => decode(Buffer.from('a'), [{ ...stage, mul8: 0 }]));
  assert.throws(() => decode(Buffer.from('a'), [{ ...stage, add45: 2 }]));
  assert.throws(() => decode(Buffer.from('a'), [{ ...stage, seed: 2 ** 45 + 1 }]));
});
