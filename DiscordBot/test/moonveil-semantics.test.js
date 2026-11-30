'use strict';

// The executor is a dispatch over the opcode, and every branch ends in one or two
// statements over the register file. These tests pin what that reading gives for
// the 2.0.5-beta chunk, and — just as important — that an opcode it cannot read
// comes back as `null` instead of a guess.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { semantics, statesOf, comparison, dispatchEntry, evaluate } = require('../src/moonveil-v2/semantics');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const has = fs.existsSync(sample);

test('the dispatch is found by the state that reads the opcode', () => {
  if (!has) return;
  const source = fs.readFileSync(sample, 'utf8');
  const { number } = dispatchEntry(source);
  const states = statesOf(source);
  assert.match(states.get(String(number)).join(' '), /n = m\[734\]/);
});

test('an action state is evaluated with its temporaries tracked', () => {
  const body = ['o, q = m[14676], m[61336]', 'p = d[q]', 'd[o] = p', 'b = 8947'];
  assert.deepEqual(evaluate(body), { write: 'R(m.A) = R(m.B)', jump: null });
  const jump = ['o = m[8077]', 'j = j + o', 'b =(8947)'];
  assert.equal(evaluate(jump).jump, 'm.I');
});

test('opcodes come out with the operation they perform', () => {
  if (!has) return;
  const { table, actions } = semantics(fs.readFileSync(sample, 'utf8'));
  assert.equal(actions, 26);
  assert.deepEqual(
    [95, 0, 41, 79, 194].map(opcode => [opcode, table.get(opcode).mnemonic]),
    [[95, 'MOVE'], [0, 'NEWTABLE'], [41, 'NOT'], [79, 'EQ'], [194, 'NE']],
  );
  assert.equal(table.get(95).expression, 'R(m.A) = R(m.B)');
  assert.equal(table.get(79).expression, 'R(m.A) = R(m.B) == R(m.C)');
});

test('an opcode whose action is not read yet says so', () => {
  if (!has) return;
  const { table } = semantics(fs.readFileSync(sample, 'utf8'));
  assert.equal(table.get(99).mnemonic, null);
  assert.equal(table.get(99).kind, 'control');
});
