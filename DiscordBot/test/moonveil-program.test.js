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

const { dump, probe, statesOf, dispatchOf, decoderOf } = require('../src/moonveil-v2/program');
const { OPERANDS } = require('../src/moonveil-v2/opmap');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const hasSample = fs.existsSync(sample);

test('the decoder is found by the descriptor it builds, not by a state number', () => {
  if (!hasSample) return;
  const source = fs.readFileSync(sample, 'utf8');
  const states = statesOf(source);
  const dispatch = dispatchOf(states, 734);
  const decoder = decoderOf(states, dispatch);
  // The state that dispatches is the one that fetches an instruction and reads
  // its opcode. Builds write that as two lines (`m = g[j]`, `n = m[734]`) or as
  // one pair line (`n, m = 1, l[734]`), so the body is what is checked, and the
  // key it reads is the key the decoder fills in.
  assert.equal(dispatch.key, '734');
  assert.equal(decoder.key, '734');
  assert.match(states.get(String(dispatch.state)).join('\n'), /\[734\]/);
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

// Half the builds in the wild do not name a state by equality: their dispatch is
// a binary search, `elseif b < 951 then`. The blocks are the same blocks — the
// decoder, the dispatcher, the operand stores — so they are found the same way,
// and the probe is spliced by position instead of by a marker only one shape has.
const RANGE_DISPATCH = [
  'local g, m, n, p, q, b',
  'b = 9',
  'repeat',
  '  if b < 5 then',
  '    p = {}',
  '    p[734] = m',
  '    q = 0',
  '    p[14676] = q',
  '    q = 0',
  '    p[61336] = q',
  '    b = 9',
  '  elseif b < 9 then',
  '    m = g[j]',
  '    n = m[734]',
  '    b = 9',
  '  elseif b < 12 then',
  '    p[14676] = d',
  '    b = 9',
  '  else',
  '    b = 9',
  '  end',
  'until false',
  '',
].join('\n');


// A build may write its dispatch one statement per line and the next may keep
// the whole chunk on one line. The machine is the same machine, so it is read
// the same way: the states, their bodies and the probes are found by position,
// not by looking for a line that starts with `elseif`.
test('a chunk that was never laid out is read like one that was', () => {
  const flat = RANGE_DISPATCH.replace(/\n\s*/g, ' ');
  const framed = statesOf(RANGE_DISPATCH);
  const single = statesOf(flat);
  assert.deepEqual([...single.keys()], [...framed.keys()]);
  const squeeze = body => body.map(statement => statement.replace(/\s+/g, ''));
  assert.deepEqual(squeeze(single.get('#1').body), squeeze(framed.get('#1').body));
  assert.deepEqual(squeeze(single.get('#2').body), squeeze(framed.get('#2').body));

  // The dispatcher is found in both spellings, and a probe still parses.
  const dispatch = dispatchOf(single, 734);
  assert.equal(dispatch.descriptor, 'm');
  assert.equal(dispatch.opcode, 'n');
  const { instrumented } = probe(flat, { stateNumber: '9' });
  assert.ok(require('luaparse').parse(instrumented, { luaVersion: '5.3' }));
});

test('a range dispatch is read like an equality one', () => {
  const { probe, statesOf, dispatchOf, decoderOf } = require('../src/moonveil-v2/program');
  const states = statesOf(RANGE_DISPATCH);
  const dispatch = dispatchOf(states);
  const decoder = decoderOf(states, dispatch);
  assert.equal(dispatch.descriptor, 'm');
  assert.equal(dispatch.opcode, 'n');
  assert.equal(dispatch.key, '734');
  assert.deepEqual(decoder.slots, ['14676', '61336']);
  // The heads are ranges, so their keys are not state numbers. The trailing
  // `else` is a state as well: a binary search ends in two leaves, and the
  // second is reached by elimination — it has no head and no number, but it is
  // still code the machine runs.
  assert.deepEqual([...states.keys()], ['#1', '#2', '#3', '#4']);
  assert.equal(states.get('#4').state, null);
  assert.equal(states.get('#4').anon, true);

  const { instrumented, stateNumber } = probe(RANGE_DISPATCH, { stateNumber: '9' });
  assert.equal(stateNumber, '9');
  // The probes land inside the blocks, and the body cache is declared where the
  // state variable lives.
  // The probes land inside the blocks: the decoder's door, the dispatcher's
  // fetch, and one per operand store. The body cache is declared where the
  // state variable lives.
  assert.ok(instrumented.includes('print("I'), 'decoder door is probed');
  assert.ok(instrumented.includes('print("P'), 'the fetch is probed');
  assert.ok(instrumented.includes('print("O'), 'the operand stores are probed');
  assert.ok(/local __body/.test(instrumented), 'body cache is declared');
  assert.ok(require('luaparse').parse(instrumented, { luaVersion: '5.3' }));
});
