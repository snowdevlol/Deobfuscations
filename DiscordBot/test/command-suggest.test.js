'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {suggestionFor, distance, COMMAND_LABELS} = require('../src/command-suggest');

test('a near-miss command is answered with the command it resembles', () => {
  const typo = suggestionFor('.ggt');
  assert.equal(typo.command, '.get');
  assert.equal(typo.question, 'You mean Get Command?');
  assert.equal(typo.corrected, '.get');
  assert.equal(suggestionFor('.dumo').command, '.dump');
  assert.equal(suggestionFor('.lhp').command, '.lph');
  assert.equal(suggestionFor('.sn').command, '.snv');
  assert.equal(suggestionFor('.decorr').command, '.decor');
});

test('the corrected command keeps the arguments that followed the typo', () => {
  const typo = suggestionFor('.ggt https://example.org/a.lua');
  assert.equal(typo.corrected, '.get https://example.org/a.lua');
  assert.equal(typo.question, 'You mean Get Command?');
});

test('real commands, ordinary text and distant typos are not hijacked', () => {
  assert.equal(suggestionFor('.get'), null);
  assert.equal(suggestionFor('.dump print("7")'), null);
  assert.equal(suggestionFor('hello there'), null);
  assert.equal(suggestionFor('.'), null);
  assert.equal(suggestionFor('.xyzwv'), null);
  assert.equal(suggestionFor('.psulog'), null);
  assert.equal(suggestionFor('.d'), null);
  assert.ok(Object.hasOwn(COMMAND_LABELS, '.decor'));
});

test('distance is symmetric and bounded by the token limit', () => {
  assert.equal(distance('gett', 'get'), 1);
  assert.equal(distance('get', 'gett'), 1);
  assert.equal(distance('gTE', 'gte'), 0);
  assert.equal(distance('abc', 'abc'), 0);
  assert.ok(distance('abcdefghijklmnop', 'zyxw') >= 2);
});
