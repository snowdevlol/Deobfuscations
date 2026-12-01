'use strict';

// A run only touches the instructions it dispatches; the machine holds all of
// them, because the decoder builds a table before anything executes from it. On
// 2.0.12-beta the two numbers are far apart (228 dispatched, 254 held), and the
// second one is the size of the work that is left — so it is reported, and it is
// reported from the tables rather than from the run.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { inventory } = require('../src/moonveil-v2/opcodes');
const { userError } = require('../src/index');

const samples = path.join(__dirname, '..', '..', 'MoonVeil', 'samples');
const build12 = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.upload.lua');
const build05 = path.join(samples, '2.0.5-beta-d08ee75a.deob.lua');
const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

test('the machine holds more than the run dispatched, in numbered tables', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const report = inventory(fs.readFileSync(build12, 'utf8'));
  assert.equal(report.version, '2.0.12-beta');
  assert.equal(report.held, 254, 'every instruction the machine holds');
  assert.equal(report.executed, 228, 'and what one run dispatched');
  // Five tables now, not four: the 35-instruction payload body was invisible
  // while the sandbox denied `debug` and the chunk stopped before reaching it.
  assert.deepEqual(report.bodies.map(table => table.count), [201, 35, 8, 5, 5], 'largest table first');
  assert.deepEqual(report.bodies.map(table => table.label), ['table 1', 'table 2', 'table 3', 'table 4', 'table 5']);
  // A table's identity is a pointer; the report must not leak it into anything
  // a test or a reply compares.
  assert.ok(report.bodies.every(table => !String(table.label).includes('table: 0x')));
});

test('every opcode of this build comes with its shape and its count', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const report = inventory(fs.readFileSync(build12, 'utf8'));
  assert.equal(report.opcodes.length, 30);
  const byOpcode = new Map(report.opcodes.map(entry => [entry.opcode, entry]));
  assert.equal(byOpcode.get(83).count, 35);
  assert.deepEqual(byOpcode.get(83).shapes, [134]);
  assert.equal(byOpcode.get(70).shapes[0], 134);
  // The emitter's table is one build's numbering, and this build is not that
  // one: the report says so, and it counts against 2.0.12's own (empty) table.
  assert.equal(report.profile.label, '2.0.12-beta');
  assert.equal(report.profile.complete, false);
  assert.equal(report.profile.rules, 0);
  assert.equal(report.known.length, 0, 'the names 2.0.5 gives 48, 70 and 216 are not this build\'s');
  assert.equal(report.unknown.length, report.opcodes.length);
  // What was measured for it is reported separately, and never as a rule.
  assert.equal(report.profile.measured[16], 'CONCAT');
  assert.equal(report.profile.measured[70], 'GETGLOBAL');
  const knownToProfile = report.opcodes.filter(entry => report.profile.measured?.[entry.opcode]);
  assert.ok(knownToProfile.length >= 1);
});

test('the report is the same twice, and the same as what was dispatched', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const source = fs.readFileSync(build12, 'utf8');
  const first = inventory(source);
  const second = inventory(source);
  assert.deepEqual(
    first.opcodes.map(entry => [entry.opcode, entry.count, entry.shapes]),
    second.opcodes.map(entry => [entry.opcode, entry.count, entry.shapes]),
    'opcodes, counts and shapes do not move between runs',
  );
  assert.equal(first.held, second.held);
});

test('a build that lifts reports the same two numbers, and they agree', { skip: !hasLuau || !fs.existsSync(build05) }, () => {
  const report = inventory(fs.readFileSync(build05, 'utf8'));
  // This sample is the beautified chunk, so its banner is gone and the version
  // reads as the family; the counts are the point here, not the label.
  assert.equal(report.version, '2.x');
  assert.ok(report.held >= report.executed, 'a run cannot dispatch more than the machine holds');
  assert.ok(report.held > 100, `the whole program, not the hot path (${report.held})`);
});

test('the refusal names the opcode and the size of what is missing', () => {
  const sentence = userError(Object.assign(new Error('x'), {
    code: 'MNV_V2_NOT_LIFTED',
    detail: '2.0.12-beta',
    opcode: 83,
    read: { held: 254, executed: 228, tables: 5, opcodes: 30, unnamed: 30, named: 10 },
  }));
  assert.match(sentence, /2\.0\.12-beta/);
  assert.match(sentence, /opcode 83 has no rule yet/);
  assert.match(sentence, /30 opcodes in 254 instructions across 5 table\(s\): 10 of them are named by measurement, 30 have no rule yet/);
  // An inventory without a naming count keeps the old shape rather than
  // reporting zero names as if that had been measured.
  const unnamedCount = userError(Object.assign(new Error('x'), {
    code: 'MNV_V2_NOT_LIFTED', detail: '2.0.12-beta', opcode: 83,
    read: { held: 254, executed: 228, tables: 5, opcodes: 30, unnamed: 30 },
  }));
  assert.match(unnamedCount, /5 table\(s\), and 30 of them have no rule/);
  assert.doesNotMatch(unnamedCount, /named by measurement/);
  // Without a measurement the sentence still has to read, and must not invent one.
  const bare = userError(Object.assign(new Error('x'), { code: 'MNV_V2_NOT_LIFTED', detail: '2.0.15-beta', opcode: 86 }));
  assert.match(bare, /opcode 86 has no rule yet/);
  assert.doesNotMatch(bare, /table\(s\)/);
});
