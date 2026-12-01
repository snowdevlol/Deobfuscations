'use strict';

// What an opcode *means* on 2.x is not in a table; it is in the state that runs
// when the opcode is dispatched. `2.0.5-beta` can be walked to that state
// statically, so it is the calibration: the reader has to reproduce the names
// the static reading already gives (NEWTABLE, MOVE, GETGLOBAL, CALL) before its
// reading of `2.0.12-beta` — where every state computes its own successor with
// arithmetic and nothing can be walked — is worth anything.
//
// The 2.0.12 sample also shows the build's own twist: register numbers are
// biased per opcode, not per slot (`m.A - 2` for CONCAT's A, `m.A - 11` for
// GETTABLE's A). So a bias is measured, and what is asserted here is the
// measurement, not a hand-written number.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { attribute: readActions, readBody, nameSlots, slotLetters, targetsOf, isLeaf, writesRegisters } = require('../src/moonveil-v2/attribute');

const samples = path.join(__dirname, '..', '..', 'MoonVeil', 'samples');
const build12 = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.upload.lua');
const build05 = path.join(samples, '2.0.5-beta-d08ee75a.deob.lua');
const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

const byOpcode = report => new Map(report.opcodes.map(entry => [entry.opcode, entry]));

test('an assignment is not a comparison, and a read of a register is not a write', () => {
  assert.deepEqual(targetsOf('p,o=m.E,p-q'), ['p', 'o']);
  assert.deepEqual(targetsOf('d[o]=p'), ['d[o]']);
  // A bare comparison and a guarded state are not assignments at all.
  assert.equal(targetsOf('o==p'), null);
  assert.equal(targetsOf('if b>0x6d24 then'), null);
  assert.equal(targetsOf('end'), null);
  // Assigning the *result* of a comparison is still an assignment.
  assert.deepEqual(targetsOf('o=m==p'), ['o']);
  // The state variable is written on every path; that is routing, not an action.
  assert.deepEqual(targetsOf('b=s~=s and 0xecc1 or 0xbd8f'), ['b']);
  assert.equal(writesRegisters(['r,s,p=m.I,0b10,q-r', 'q,r=r-s,d[o]']), false);
  assert.equal(writesRegisters(['p=q[r]', 'd[o]=p']), true);
  // A state that holds other states is the tree, not a leaf.
  assert.equal(isLeaf(['if b>0x6d24 then', 'p=0x48', 'end']), false);
  assert.equal(isLeaf(['p=q[r]', 'd[o]=p']), true);
});

test('a slot is named by the decoder of the file it is read from', () => {
  const { forms, letters } = slotLetters({ slots: ['52691', '14676'] });
  assert.equal(nameSlots('m[52691]', forms, letters), 'm.A');
  // 52691 is 0xcdd3: the same key, spelled the way this build spells it.
  assert.equal(nameSlots('m[0xcdd3]', forms, letters), 'm.A');
  // Every spelling of the same key lands on the same letter.
  assert.equal(nameSlots('m[0b1100110111010011]', forms, letters), 'm.A');
  assert.equal(nameSlots('m[0x3954]', forms, letters), 'm.B');
  assert.equal(letters.get('14676'), 'B');
  // A bracket that is not a slot key is left alone.
  assert.equal(nameSlots('c[52691][1]', forms, letters), 'c.A[1]');
});

test('an action body is read as the expression it performs', () => {
  // 2.0.12's op 62, verbatim, with slots already named.
  const body = [
    'q,p=0b1011,m.A',
    's,t,o=m.B,0x26,p-q',
    'r=s-t',
    'r,b,q=m.E,0xecc1,d[r]',
    'p=q[r]',
    'd[o]=p',
  ];
  const reading = readBody(body);
  // `d[r]` is read with the *old* `r` (Lua reads the whole right-hand side
  // before it writes any target) — otherwise this says R(m.E)[m.E].
  assert.equal(reading.expression, 'R(m.A - 11) = R(m.B - 38)[m.E]');
  assert.deepEqual(reading.biases, { A: 11, B: 38 }, 'the read carries its offset too');
  assert.deepEqual(reading.reads, ['m.A', 'm.B', 'm.E']);
});

test('on 2.0.5 the reader gives back the names the static walk gives', { skip: !hasLuau || !fs.existsSync(build05) }, () => {
  const report = readActions(fs.readFileSync(build05, 'utf8'));
  const ops = byOpcode(report);
  assert.equal(ops.get(0).meaning, 'R(m.A) = {}', 'NEWTABLE');
  assert.equal(ops.get(95).meaning, 'R(m.A) = R(m.B)', 'MOVE');
  assert.equal(ops.get(251).meaning, 'R(m.A) = K(11,3)[m.E]', 'GETGLOBAL');
  assert.match(ops.get(29).meaning, /^R\(r\) = s\(/, 'CALL');
  assert.match(ops.get(99).meaning, /^R\(r\) = s\(/, 'CALL');
  // This build has no per-opcode bias: every register it names is named as is.
  const biases = report.opcodes.flatMap(entry => Object.values(entry.biases));
  assert.ok(biases.length >= 6, 'the bias of every action is reported');
  assert.ok(biases.every(bias => bias === 0), '2.0.5 names registers without an offset');
});

test('on 2.0.12 the same reader measures the build\'s per-opcode bias', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const report = readActions(fs.readFileSync(build12, 'utf8'));
  const ops = byOpcode(report);
  assert.equal(report.version, '2.0.12-beta');

  // CONCAT: the one opcode of this build whose three operands are all visible.
  assert.equal(ops.get(16).meaning, 'R(m.A - 2) = R(m.B - 54)..R(m.C - 57)');
  assert.deepEqual(ops.get(16).reads, ['m.A', 'm.B', 'm.C']);
  // GETTABLE: a register indexed by a key that arrives in a slot.
  assert.equal(ops.get(62).meaning, 'R(m.A - 11) = R(m.B - 38)[m.E]');
  // GETGLOBAL: the constant tree the decoder builds, indexed by a constant.
  assert.equal(ops.get(70).meaning, 'R(m.A - 7) = K(20,1,K(20,3))[m.E]');
  // MOVE and a constant load: the two shapes a register is copied in.
  assert.equal(ops.get(109).meaning, 'R(m.A - 42) = R(m.B - 25)');
  assert.equal(ops.get(83).meaning, 'R(m.A - 17) = m.E');
  // `R(r) = s(t, u)` is the body 2.0.5 gives CLOSURE (29 and 99); 2.0.5's own
  // CALL writes no register, so this shape is a function being built, not a call.
  assert.match(ops.get(73).meaning, /^R\(r\) = s\(/, 'CLOSURE');

  // The bias belongs to the opcode, not to the slot: the same slot A arrives
  // with a different offset for each opcode, and every operand carries its own.
  // This is the map an emitter rule for this build has to be written against.
  assert.deepEqual(ops.get(16).biases, { A: 2, B: 54, C: 57 }, 'CONCAT: three operands, three offsets');
  assert.deepEqual(ops.get(62).biases, { A: 11, B: 38 }, 'GETTABLE: A and B, and the key comes from a slot');
  assert.deepEqual(ops.get(70).biases, { A: 7 }, 'GETGLOBAL: A only, the constant is not a register');
  assert.deepEqual(ops.get(109).biases, { A: 42, B: 25 }, 'MOVE: both operands');
  // A slot with no subtraction holds a value, and is not given an offset.
  assert.equal(ops.get(83).biases.E, undefined);

  // What is not read is not guessed: an opcode either has one action or none.
  for (const entry of report.opcodes) {
    assert.equal(typeof entry.consistent, 'boolean');
    assert.equal(entry.meaning !== null, entry.consistent, `opcode ${entry.opcode}`);
  }
  // Sixteen, not seven. The extra nine arrived when the sandbox stopped denying
  // `debug`: this chunk reads it at startup, so an environment without it is a
  // different program, and a different program reaches different handlers.
  assert.equal(report.opcodes.filter(entry => entry.meaning).length, 16);
  assert.equal(report.opcodes.length, 22);

  // The arithmetic family, measured on the corrected run. Each one writes a
  // register from two operands and carries its own offset per position — the
  // same slot letter is a different number for every opcode.
  assert.equal(ops.get(82).meaning, 'R(m.A - 12) = R(m.B) + R(m.C - 14)');
  assert.equal(ops.get(211).meaning, 'R(m.A - 7) = R(m.B - 15) - R(m.C - 60)');
  assert.deepEqual(ops.get(82).biases, { A: 12, C: 14 }, 'ADD: B has no offset');
  assert.deepEqual(ops.get(211).biases, { A: 7, B: 15, C: 60 }, 'SUB: all three');
  // Comparisons write a boolean, and name their operands by local, not by slot.
  assert.equal(ops.get(22).meaning, 'R(m.A - 3) = q<r');
  assert.equal(ops.get(242).meaning, 'R(m.A - 13) = q~=r');
  // A register cleared.
  assert.equal(ops.get(193).meaning, 'R(m.A - 32) = nil');
});

test('the same reading comes out of a second run', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const source = fs.readFileSync(build12, 'utf8');
  const first = readActions(source);
  const second = readActions(source);
  assert.deepEqual(
    second.opcodes.map(entry => [entry.opcode, entry.meaning, entry.biases]),
    first.opcodes.map(entry => [entry.opcode, entry.meaning, entry.biases]),
  );
});
