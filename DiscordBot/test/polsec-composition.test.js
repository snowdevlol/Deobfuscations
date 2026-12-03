'use strict';

const assert = require('node:assert');
const { test } = require('node:test');

const { compositionOf, describeComposition } = require('../src/polsec-composition');

const PATH = [
  '-- step 1: Q=14 T=472450 s=24',
  'X[14] = getfenv();',
  'X[159] = string;',
  'X[94] = "format";',
  'E = function(C, A, bt)',
  '  local bc = #bt;',
  '  if bc == 0 then',
  '    return "";',
  '  end',
  '  return X[146](bc);',
  'end;',
  'b = E(d, S, b);',
].join('\n');

test('the statements inside a decoder are counted apart from the top level', () => {
  const composition = compositionOf(PATH);
  assert.equal(composition.statements, 11);
  assert.equal(composition.topLevel, 6);
  assert.equal(composition.insideFunctions, 5);
  assert.deepEqual(composition.functions.map(entry => entry.name), ['E']);
});

test('bindings and decoded literals are counted as themselves', () => {
  const composition = compositionOf(PATH);
  assert.equal(composition.bindings, 2);
  assert.equal(composition.stringWrites, 1);
});

test('a gate path says the program is not in the file', () => {
  const described = describeComposition(compositionOf(PATH), { bodySeen: false });
  assert.match(described.line, /1 decoder\(s\) holding 5 of them \(45%\)/);
  assert.match(described.verdict, /the protected program is not in this file/);
});

test('a path with a decoded body never claims the program was missing', () => {
  const described = describeComposition(compositionOf(PATH), { bodySeen: true });
  assert.match(described.verdict, /a protected body was decoded in this run/);
  assert.doesNotMatch(described.verdict, /not in this file/);
});

test('an empty path describes nothing instead of dividing by zero', () => {
  const composition = compositionOf('');
  assert.equal(composition.statements, 0);
  const described = describeComposition(composition, {});
  assert.equal(described.decoderShare, 0);
  assert.match(described.line, /0 statement\(s\)/);
});
