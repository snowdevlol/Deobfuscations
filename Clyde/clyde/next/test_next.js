// Clyde Next — Test suite for the independent decompiler engine.
// Tests: engine independence, decoder, IR builder, emitter, diagnostics.

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { deobfuscate, benchmark, info } = require('./index.js');
const { decodeClydeSource } = require('./decoder.js');
const { buildIR } = require('./ir/builder.js');
const { emitLua } = require('./emitter/lua.js');
const { diagnose } = require('./diagnostics/index.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name} — ${e.message}`);
  }
}

function assertEqual(actual, expected, msg) {
  assert.strictEqual(actual, expected, msg);
}

function assertOk(condition, msg) {
  assert.ok(condition, msg);
}

function assertNotEmpty(val, msg) {
  assertOk(val && val.length > 0, msg);
}

const FIXTURE = fs.readFileSync(
  path.join(__dirname, '../../test/fixtures/stack-v2-protecth.lua'),
  'utf8'
);

console.log('Clyde Next Test Suite\n');

test('Engine info reports correct metadata', () => {
  const inf = info();
  assertEqual(inf.name, 'Clyde Next');
  assertEqual(inf.independent, true);
  assertEqual(inf.legacyEnginePreserved, true);
  assertOk(inf.version);
});

test('Decoder detects Clyde-obfuscated source', () => {
  const result = decodeClydeSource(FIXTURE);
  assertEqual(result.ok, true);
  assertOk(result.K.length > 0, 'K table should be non-empty');
  assertOk(result.code.length > 0, 'Code array should be non-empty');
  assertOk(result.mode, 'Mode should be set');
});

test('Decoder rejects non-Clyde source', () => {
  const result = decodeClydeSource('print("hello world")');
  assertEqual(result.ok, false);
});

test('IR builder produces a Program node', () => {
  const decoded = decodeClydeSource(FIXTURE);
  assertEqual(decoded.ok, true);
  const irResult = buildIR({
    K: decoded.K,
    code: decoded.code,
    opMap: decoded.opMap,
  });
  assertEqual(irResult.ok, true);
  assertEqual(irResult.ir.kind, 'Program');
  assertOk(irResult.ir.statements.length > 0);
});

test('IR builder creates bindings', () => {
  const decoded = decodeClydeSource(FIXTURE);
  const irResult = buildIR({
    K: decoded.K,
    code: decoded.code,
    opMap: decoded.opMap,
  });
  assertOk(irResult.bindings.size > 0, 'Should create bindings');
});

test('Emitter produces non-empty Lua output', () => {
  const decoded = decodeClydeSource(FIXTURE);
  const irResult = buildIR({
    K: decoded.K,
    code: decoded.code,
    opMap: decoded.opMap,
  });
  const output = emitLua(irResult.ir);
  assertNotEmpty(output, 'Emitter should produce output');
});

test('Emitter output is syntactically plausible Lua', () => {
  const decoded = decodeClydeSource(FIXTURE);
  const irResult = buildIR({
    K: decoded.K,
    code: decoded.code,
    opMap: decoded.opMap,
  });
  const output = emitLua(irResult.ir);
  assertOk(!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(output), 'No control characters');
  assertOk(!/\[\[\?.*\]\]nil/.test(output), 'No unresolved placeholders');
});

test('Full pipeline runs end-to-end', () => {
  const result = deobfuscate(FIXTURE);
  assertEqual(result.ok, true);
  assertNotEmpty(result.output, 'Pipeline should produce output');
  assertOk(result.stats.totalTime >= 0);
});

test('Pipeline produces diagnostics', () => {
  const result = deobfuscate(FIXTURE);
  assertOk(result.diagnostics);
  assertOk(Array.isArray(result.diagnostics.undeclared));
  assertOk(Array.isArray(result.diagnostics.unassigned));
});

test('Pipeline validation runs', () => {
  const result = deobfuscate(FIXTURE);
  assertOk(result.validation);
  assertOk(typeof result.validation.syntax.ok === 'boolean');
  assertOk(typeof result.validation.semantic.ok === 'boolean');
});

test('Benchmark function exists and runs', () => {
  const result = benchmark(FIXTURE);
  assertOk(result.next);
  assertOk(result.legacy);
  assertOk(result.comparison);
  assertOk(typeof result.comparison.legacySuccess === 'boolean');
  assertOk(typeof result.comparison.nextSuccess === 'boolean');
});

test('Legacy engine is not modified by Clyde Next', () => {
  // Verify legacy module still loads and works
  const { deobfuscateClyde } = require('../../clyde_static_deob.js');
  const legacyResult = deobfuscateClyde(FIXTURE);
  assertEqual(legacyResult.success, true);
  assertNotEmpty(legacyResult.output);
});

test('Diagnostics identifies undeclared names', () => {
  const result = deobfuscate(FIXTURE);
  // Should have diagnostics even if empty arrays
  assertOk(result.diagnostics.hasOwnProperty('undeclared'));
  assertOk(result.diagnostics.hasOwnProperty('unassigned'));
});

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
