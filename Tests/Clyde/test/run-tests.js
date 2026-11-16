#!/usr/bin/env node
'use strict';

// Regression suite for the Clyde deobfuscator and its quality gate.
//
// Every assertion here is about *observable* properties of the output, not about
// matching a golden blob: the output must parse, must not read undeclared names,
// must not leak VM scaffolding, and must define locals before use.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { verify, formatReport } = require('../lib/verify.js');
const deob = require('../deob/clyde_static_deob.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  PASS  ' + name);
  } catch (e) {
    failed++;
    console.log('  FAIL  ' + name);
    console.log('        ' + (e.message || e).split('\n').join('\n        '));
  }
}

// ---------------------------------------------------------------- quality gate

console.log('\nquality gate');

test('accepts clean, ordered output', () => {
  const r = verify('local a = 1\nlocal function f() return a end\nreturn f()\n');
  assert.strictEqual(r.ok, true, r.errors.join('; '));
});

test('rejects a leaked VM register', () => {
  const r = verify('local a = 1\nreturn a + v0\n');
  assert.strictEqual(r.ok, false);
  assert.ok(r.free.some(f => f.name === 'v0'), 'v0 not reported');
});

test('rejects a read hoisted above the local it needs', () => {
  const r = verify([
    'local function init()',
    '  return settings.Debug',
    'end',
    'local settings = { Debug = true }',
    'return init()',
  ].join('\n'));
  assert.strictEqual(r.ok, false);
  assert.ok(r.order.some(o => o.name === 'settings'), 'order violation not reported');
});

test('accepts a correct definition order', () => {
  const r = verify([
    'local settings = { Debug = true }',
    'local function init()',
    '  return settings.Debug',
    'end',
    'return init()',
  ].join('\n'));
  assert.strictEqual(r.ok, true, r.errors.join('; '));
});

test('rejects leftover obfuscator scaffolding', () => {
  const r = verify('return __clyde_unknown(3)\n');
  assert.strictEqual(r.ok, false);
  assert.ok(r.scaffold.length > 0);
});

test('rejects unparsable output', () => {
  const r = verify('local = \n');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.syntax, false);
});

test('does not mistake field names for variables', () => {
  const r = verify('local t = { Name = 1, Debug = true }\nprint(t.Name)\n');
  assert.strictEqual(r.ok, true, r.errors.join('; '));
});

test('does not mistake parameters for globals', () => {
  const r = verify('local function f(player, other) return player.Name, other end\nreturn f\n');
  assert.strictEqual(r.ok, true, r.errors.join('; '));
});

test('allows locals to shadow globals', () => {
  // `settings` exists in Roblox, but here it is explicitly declared.
  const r = verify('local settings = {}\nsettings.x = 1\nreturn settings\n');
  assert.strictEqual(r.ok, true, r.errors.join('; '));
});

// ------------------------------------------------------------- the sample

const SAMPLE = path.join(__dirname, '..', 'samples', 'protected-8F80994C.lua');

console.log('\nsample: ' + path.basename(SAMPLE));

let lifted = null;
test('detects the sample as Clyde', () => {
  const src = fs.readFileSync(SAMPLE, 'utf8');
  const det = deob.detectClyde(src);
  assert.ok(det && det.isClyde, 'not detected');
  assert.strictEqual(det.mode, 'stack-max-v2');
});

test('lifts the sample', () => {
  const src = fs.readFileSync(SAMPLE, 'utf8');
  const r = deob.deobfuscateClyde(src);
  assert.strictEqual(r.success, true, r.error || r.stage);
  assert.ok(r.output.length > 5000, 'output suspiciously small');
  lifted = r.output;
});

test('lifted output passes the quality gate', () => {
  assert.ok(lifted, 'no output from previous test');
  const r = verify(lifted);
  assert.strictEqual(r.ok, true, formatReport(r, 'sample'));
});

test('lifted output recovers real Roblox identifiers', () => {
  assert.ok(lifted, 'no output from previous test');
  assert.match(lifted, /game:GetService\("Players"\)/);
  assert.match(lifted, /playersService\.LocalPlayer/);
  assert.match(lifted, /:WaitForChild\("PlayerGui"\)/);
});

test('lifted output has no VM dispatch tables or bytecode arrays', () => {
  assert.ok(lifted, 'no output from previous test');
  assert.doesNotMatch(lifted, /__clyde_unknown|__UNHANDLED_|\[object Object\]/);
  // A lifted script should read like Lua, not like a VM loop.
  assert.doesNotMatch(lifted, /while true do[^]*?pc = pc \+ 1/);
});

test('lifted output defines every local before its first read', () => {
  assert.ok(lifted, 'no output from previous test');
  const r = verify(lifted, { checkOrder: true });
  assert.deepStrictEqual(r.order, []);
});

test('output matches the committed golden file', () => {
  assert.ok(lifted, 'no output from previous test');
  const golden = fs.readFileSync(
    path.join(__dirname, '..', 'samples', 'protected-8F80994C.expected.lua'), 'utf8');
  assert.strictEqual(lifted, golden,
    'output changed; if the change is an improvement, regenerate the golden file');
});

test('deobfuscation is deterministic', () => {
  const src = fs.readFileSync(SAMPLE, 'utf8');
  const a = deob.deobfuscateClyde(src);
  const b = deob.deobfuscateClyde(src);
  assert.strictEqual(a.output, b.output);
});

test('rejects input that is not a Clyde script', () => {
  const det = deob.detectClyde('print("hello")\n');
  assert.ok(!det || !det.isClyde);
});

// -------------------------------------------------------------- presentation

console.log('\nsummary: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
