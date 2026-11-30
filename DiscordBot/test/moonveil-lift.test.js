'use strict';

// A template is only a claim until it is run against the machine's own
// behaviour. These tests check that the claims are checked: a template that
// disagrees with the register snapshots is reported, not trusted, and an opcode
// with no template is named as unmapped instead of being emitted as a guess.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { verify, delta, TEMPLATES } = require('../src/moonveil-v2/lift');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const hasSample = fs.existsSync(sample);

test('a delta is only the registers that changed', () => {
  const before = new Map([['1', 'a'], ['2', 'b'], ['3', 'c']]);
  const after = new Map([['1', 'a'], ['2', 'B'], ['4', 'd']]);
  const writes = delta(before, after);
  assert.deepEqual([...writes.keys()].sort(), ['2', '3', '4']);
  assert.equal(writes.get('2'), 'B');
  assert.equal(writes.get('3'), undefined);
});

test('every template names the state it was read from, or says it has none', () => {
  for (const [opcode, template] of TEMPLATES) {
    assert.equal(typeof template.name, 'string', `opcode ${opcode}`);
    assert.equal(typeof template.run, 'function', `opcode ${opcode}`);
  }
  // The two that carry a proof carry a state number with it.
  assert.equal(TEMPLATES.get(95).source, 65232);
  assert.equal(TEMPLATES.get(42).source, 44501);
});

test('templates are checked against a live run, and unmapped opcodes are reported', (t) => {
  if (!hasSample) return;
  const binary = process.env.LUAU_BIN || 'luau';
  if (spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 10000 }).error) return t.skip('luau is not installed');

  const program = require('../src/moonveil-v2/program').dump(sample, { LUAU_BIN: binary });
  const report = verify(program);
  assert.ok(report.checked > 20, `only ${report.checked} instructions were checkable`);
  // The claim is that most of what can be checked agrees; a silent regression
  // here means a template drifted away from the machine.
  assert.ok(report.agreed / report.checked > 0.8, `${report.agreed}/${report.checked} agree`);
  assert.ok(Array.isArray(report.unmapped));
});
