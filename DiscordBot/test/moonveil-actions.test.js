'use strict';

// Which state ran for which opcode is a fact about a run, not about the shape of
// the file: the same chunk can list its states in any order, and a state can be
// shared by several opcodes. So the trace is measured, and these tests pin the
// two things the measurement must give: a state number for every visited state,
// and a routing chain that ends on a different state for different opcodes.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { visitedOf, handlerOf, routerStep, numberOfText, parseTrace } = require('../src/moonveil-v2/actions');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const hasSample = fs.existsSync(sample);

test('a number is read the way the machine writes it', () => {
  assert.equal(numberOfText('0xcdd3'), 52691);
  assert.equal(numberOfText('0b110010001100111'), 25703);
  assert.equal(numberOfText('14676'), 14676);
  assert.equal(numberOfText('(8242)'), Number.NaN);
});

test('a routing state is the one that compares the opcode with a literal', () => {
  assert.equal(routerStep(['p = 95', 'o = m <= p', 'if o then', 'b = 18878', 'else', 'b = 52009', 'end'], 40), '18878');
  assert.equal(routerStep(['p = 95', 'o = m <= p', 'if o then', 'b = 18878', 'else', 'b = 52009', 'end'], 120), '52009');
  assert.equal(routerStep(['p = 95', 'o = m >= p', 'if o then', 'b = 1', 'else', 'b = 2', 'end'], 95), '1');
  assert.equal(routerStep(['p = 95', 'o = m == p', 'if o then', 'b = 1', 'else', 'b = 2', 'end'], 96), '2');
  assert.equal(routerStep(['n = 162', 'b = 52131'], 0), null);
});

test('the trace keeps the states of each opcode apart', () => {
  const stdout = ['I\t0', 'H\t11\t100', 'H\t12\t200', 'I\t20', 'H\t13\t300', 'H\t11\t100'].join('\n');
  const traced = parseTrace(stdout);
  assert.deepEqual([...traced.byOpcode.keys()], [0, 20]);
  assert.equal(traced.byOpcode.get(0).get('11'), 1);
  assert.deepEqual(traced.order.get(20), ['13', '11']);
  // The number a state reports is what a jump in the machine names.
  assert.equal(traced.numberToId.get('100'), '11');
});

test('every opcode of a run is routed to its own chain', (t) => {
  if (!hasSample) return;
  const binary = process.env.LUAU_BIN || 'luau';
  const probe = spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 10000 });
  if (probe.error) return t.skip('luau is not installed');

  const result = visitedOf(fs.readFileSync(sample, 'utf8'), { LUAU_BIN: binary });
  assert.ok(result.byOpcode.size >= 20, `only ${result.byOpcode.size} opcodes were seen`);
  assert.ok(result.numberToId.size > 100, `only ${result.numberToId.size} state numbers were read`);

  const ends = new Map();
  for (const opcode of result.order.keys()) {
    const handler = handlerOf(opcode, result);
    assert.ok(handler, `opcode ${opcode} has no routing chain`);
    assert.ok(handler.chain.length >= 2, `opcode ${opcode} routed straight to ${handler.chain[0]}`);
    // A chain ends on an action, never on another comparison.
    assert.equal(routerStep(handler.body ?? [], opcode), null, `opcode ${opcode} ended on a router`);
    ends.set(opcode, handler.id);
  }
  // The chains are not all the same state: different opcodes do different things.
  assert.ok(new Set(ends.values()).size > 10, `only ${new Set(ends.values()).size} distinct action states`);
});
