'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanCfg, reconProg, reconCfg } = require('../Utils/out');
const { prefNm } = require('../Utils/vm');
const { parseable, chooseSafeOutput } = require('../quality');

function testProto(C) {
  return {
    params: 1,
    stacksize: 3,
    constants: [],
    prototypes: [],
    instructions: [
      null,
      { opcode: 1, A: 0, B: 6, C, mode: 3 },
      { opcode: 2, A: 0, B: 6, mode: 2 },
      { opcode: 3, A: 1, B: 'print', isKB: true, mode: 1 },
      { opcode: 4, A: 2, B: 'hi', isKB: true, mode: 1 },
      { opcode: 5, A: 1, B: 2, C: 1, mode: 0 },
      { opcode: 6, A: 0, B: 1, C: 0, mode: 0 },
    ],
  };
}

const opcodeMap = {
  1: { name: 'TEST' },
  2: { name: 'JMP' },
  3: { name: 'GETGLOBAL' },
  4: { name: 'LOADK' },
  5: { name: 'CALL' },
  6: { name: 'RETURN' },
};

test('TEST C=0 preserves its paired JMP and reconstructs the truthy path', () => {
  const proto = testProto(0);
  const rawOps = proto.instructions.slice(1).map((ins, offset) => ({
    index: offset + 1,
    name: opcodeMap[ins.opcode].name,
    ...ins,
  }));
  const cleaned = cleanCfg(rawOps);
  assert.deepEqual(cleaned.slice(0, 2).map((op) => op.name), ['TEST', 'JMP']);

  const source = reconProg(proto, opcodeMap, null);
  assert.match(source, /if r0 then[\s\S]*print\("hi"\)[\s\S]*end/);
  assert.match(source, /\n\s{4}print\("hi"\)\n/);
  assert.equal(parseable(source), true);
});

test('TEST C=1 reverses the reconstructed truthiness condition', () => {
  const source = reconProg(testProto(1), opcodeMap, null);
  assert.match(source, /if not \(r0\) then[\s\S]*print\("hi"\)[\s\S]*end/);
  assert.equal(parseable(source), true);
});

test('a TEST branch ending at RETURN is not flattened into an unconditional call', () => {
  const source = reconProg(testProto(0), opcodeMap, null);
  const conditionAt = source.indexOf('if r0 then');
  const callAt = source.indexOf('print("hi")');
  assert.ok(conditionAt >= 0 && callAt > conditionAt);
  assert.ok(source.indexOf('\n  end', callAt) > callAt);
});

test('a mapped TESTSET is not reclassified as CALL by operand-shape heuristics', () => {
  const instruction = { opcode: 1, A: 1, B: 0, C: 1, mode: 0 };
  const proto = { constants: [], prototypes: [], instructions: [null, instruction] };
  assert.equal(prefNm('TESTSET', instruction, proto, null, { 1: { name: 'TESTSET' } }), 'TESTSET');
});

test('an unstructured TESTSET result falls back instead of being accepted as reconstructed Lua', () => {
  const proto = {
    params: 1,
    stacksize: 3,
    constants: [],
    prototypes: [],
    instructions: [
      null,
      { opcode: 1, A: 1, B: 0, C: 1, mode: 0 },
      { opcode: 2, A: 0, B: 5, mode: 2 },
      { opcode: 3, A: 0, B: 2, C: 1, mode: 0 },
      { opcode: 4, A: 1, B: 2, C: 0, mode: 0 },
      { opcode: 5, A: 0, B: 1, C: 0, mode: 0 },
    ],
  };
  const mapped = { 1: { name: 'TESTSET' }, 2: { name: 'JMP' }, 3: { name: 'CALL' }, 4: { name: 'RETURN' }, 5: { name: 'RETURN' } };
  const reconstructed = reconProg(proto, mapped, null);
  const selected = chooseSafeOutput(reconstructed, 'return true\n', {
    usedMap: { 1: 'TESTSET' },
    cfg: { jmps: 2, removed: 0 },
  });
  assert.equal(parseable(reconstructed), false);
  assert.equal(selected.mode, 'source-fallback');
  assert.equal(selected.source, 'return true\n');
});

test('reconstruction CFG statistics count control-flow instructions, not all opcodes', () => {
  const stats = reconCfg(testProto(0), opcodeMap, null);
  assert.equal(stats.jmps, 2);
  assert.equal(stats.removed, 0);
  assert.equal(stats.scope, 'reconstructed-prototype');
});
