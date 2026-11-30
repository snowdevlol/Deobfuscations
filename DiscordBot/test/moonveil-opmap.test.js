'use strict';

// The disassembler has to agree with the interpreter that runs the program.
// The expectations here were read off a live run: the machine reports the pc
// and the opcode it is about to dispatch for every instruction, and the first
// instructions of the 2.0.5-beta sample are reproduced byte for byte below.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { decodePayload, payloadLiteral, varint, dispatchTree, disassemble, shapeOf } = require('../src/moonveil-opmap');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const has = fs.existsSync(sample);

test('the payload decodes to the program the interpreter runs', () => {
  if (!has) return;
  const source = fs.readFileSync(sample, 'utf8');
  const bytes = decodePayload(payloadLiteral(source));
  assert.equal(bytes.length, 1658);
  assert.deepEqual([...bytes.subarray(0, 10)], [1, 3, 0, 0, 8, 99, 1, 0, 1, 95]);
});

test('a varint is seven bits at a time, low group first', () => {
  assert.deepEqual(varint(Buffer.from([1]), 0), [1, 1]);
  assert.deepEqual(varint(Buffer.from([0x9c, 0x01]), 0), [156, 2]);
  assert.deepEqual(varint(Buffer.from([0xff, 0x7f]), 0), [16383, 2]);
  assert.throws(() => varint(Buffer.from([0x80, 0x80, 0x80, 0x80, 0x80, 0x80]), 0), /varint too long/);
});

test('the dispatch is a comparison tree over the opcode, and it is readable', () => {
  if (!has) return;
  const source = fs.readFileSync(sample, 'utf8');
  const ranges = dispatchTree(source);
  assert.equal(ranges.length, 30);
  assert.deepEqual(ranges[0], { low: 0, high: 0, state: 34343, shape: 162 });
  // Opcodes the sample never runs still come out of the tree, and the two that
  // a naive interval walk gets wrong are the ones the interpreter disagrees on:
  // 122 is a blob-carrying shape and 123 is not.
  assert.equal(shapeOf(ranges, 122).shape, 238);
  assert.equal(shapeOf(ranges, 123).shape, 196);
  assert.equal(shapeOf(ranges, 33).shape, 238);
  assert.equal(shapeOf(ranges, 248).shape, 60);
});

test('the first instructions of the sample disassemble exactly as the machine decodes them', () => {
  if (!has) return;
  const source = fs.readFileSync(sample, 'utf8');
  const bytes = decodePayload(payloadLiteral(source));
  const ranges = dispatchTree(source);
  const { instructions } = disassemble(bytes, ranges);
  const seen = instructions.map(i => [i.address, i.opcode, i.operands]);
  assert.deepEqual(seen.slice(0, 7), [
    [5, 99, [1, 0, 1]],
    [9, 95, [3, 1]],
    [12, 32, [3, 1, 2]],
    [16, 29, [2, 0, 3, 2]],
    [21, 95, [3, 2]],
    [24, 218, [4, 0]],
    [27, 32, [0, 0, 8]],
  ]);
});

test('an opcode with an unknown width stops the walk instead of guessing', () => {
  const bytes = Buffer.from([1, 0, 0, 0, 0, 199]);
  const { instructions, warnings } = disassemble(bytes, [{ low: 0, high: 255, state: 1, shape: 196 }]);
  assert.equal(instructions.length, 0);
  assert.match(warnings[0], /opcode 199 .* no known width/);
});
