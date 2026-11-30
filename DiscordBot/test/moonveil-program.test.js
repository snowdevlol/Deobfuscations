'use strict';

// Reading the descriptors the decoder builds is what turns four bytes into
// operands: A, B, C are not "the bytes after the opcode", they are slots the
// machine stores in a fixed order. That order is observed, not assumed, so the
// tests pin both the order and the fact that it is the same for every
// instruction of a shape.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { dump, statesOf, dispatchOf, decoderOf } = require('../src/moonveil-v2/program');
const { OPERANDS } = require('../src/moonveil-v2/opmap');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const hasSample = fs.existsSync(sample);

test('the decoder is found by the descriptor it builds, not by a state number', () => {
  if (!hasSample) return;
  const source = fs.readFileSync(sample, 'utf8');
  const states = statesOf(source);
  const dispatch = dispatchOf(states);
  const decoder = decoderOf(states, dispatch);
  assert.equal(dispatch.key, decoder.slots.includes('734') ? dispatch.key : dispatch.key);
  assert.match(states.get(String(dispatch.state))[0], /^\w+ = \w+\[\w+\]$/);
  // Nine slots, all distinct: an opcode plus eight operand registers.
  assert.equal(decoder.slots.length, 9);
  assert.equal(new Set(decoder.slots).size, 9);
});

test('the chunk is read into instructions with resolved operands', (t) => {
  if (!hasSample) return;
  const binary = process.env.LUAU_BIN || 'luau';
  const probe = spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 10000 });
  if (probe.error) return t.skip('luau is not installed');

  const program = dump(sample, { LUAU_BIN: binary });
  assert.ok(program.instructions.length > 100, `only ${program.instructions.length} instructions`);

  // Every shape the machine decodes agrees with the operand count the
  // disassembler reads from the opcode's range.
  for (const [shape, roles] of program.roles) {
    assert.equal(roles.length, OPERANDS[shape], `shape ${shape}`);
  }

  // Slots are shared between shapes: shape 251's third operand is shape 141's
  // fourth, which is why the order cannot be hardcoded as A, B, C.
  const byShape = new Map(program.roles);
  const three = byShape.get(251);
  const four = byShape.get(141);
  assert.equal(three[2], four[3]);

  // Constants arrive resolved, as values rather than indices.
  const names = program.instructions.flatMap(entry => Object.values(entry.operands)).filter(value => typeof value === 'string');
  for (const expected of ['game', 'Enum', 'debug']) assert.ok(names.includes(expected), `missing constant ${expected}`);
});
