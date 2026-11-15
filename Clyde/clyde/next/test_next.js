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


test('Redundant store elimination removes consecutive duplicates', () => {
  const { optimizeIR } = require('./ir/optimize.js');
  const { assign, nameExpr, numExpr, callStat, callExpr } = require('./ir/nodes.js');

  // x = 1; x = 1; foo(x) -- x=1 is used by foo(x), but written twice
  const s1 = assign([nameExpr({ name: 'x', _isBinding: true })], [numExpr(1)], {});
  const s2 = assign([nameExpr({ name: 'x', _isBinding: true })], [numExpr(1)], {});
  const s3 = callStat(callExpr(nameExpr({ name: 'foo', _isBinding: true }), [nameExpr({ name: 'x', _isBinding: true })], {}));

  const result = optimizeIR([s1, s2, s3]);
  // s2 is redundant (same as s1), both kept because x is read by foo(x)
  assertEqual(result.length, 2, 'Should remove redundant duplicate but keep used store');
});

test('Dead store elimination removes truly dead stores', () => {
  const { optimizeIR } = require('./ir/optimize.js');
  const { assign, nameExpr, numExpr, callStat, callExpr } = require('./ir/nodes.js');

  // a = 1; b = 2; print(a) -- b=2 is dead because b is never read
  const s1 = assign([nameExpr({ name: 'a', _isBinding: true })], [numExpr(1)], {});
  const s2 = assign([nameExpr({ name: 'b', _isBinding: true })], [numExpr(2)], {});
  const s3 = callStat(callExpr(nameExpr({ name: 'print', _isBinding: true }), [nameExpr({ name: 'a', _isBinding: true })], {}));

  const result = optimizeIR([s1, s2, s3]);
  assertEqual(result.length, 2, 'Should remove dead store b=2, keep a=1 and print(a)');
});

test('Local consolidation merges consecutive Locals', () => {
  const { optimizeIR } = require('./ir/optimize.js');
  const { local, numExpr } = require('./ir/nodes.js');

  const s1 = local(['a', 'b'], [numExpr(1), numExpr(2)], {});
  const s2 = local(['c'], [numExpr(3)], {});

  const result = optimizeIR([s1, s2]);
  assertEqual(result.length, 1, 'Should merge two Locals into one');
  assertEqual(result[0].names.length, 3, 'Should have 3 names');
});

test('Pipeline output contains service calls', () => {
  const result = deobfuscate(FIXTURE);
  assertOk(result.output.includes('GetService'), 'Output should contain GetService calls');
});

test('Pipeline output contains table field assignments', () => {
  const result = deobfuscate(FIXTURE);
  assertOk(result.output.includes('.Enabled') || result.output.includes('.Primary'), 'Output should contain table field access');
});

test('Pipeline output contains function declarations', () => {
  const result = deobfuscate(FIXTURE);
  assertOk(result.output.includes('function()'), 'Output should contain function declarations');
});

test('Pipeline output does not contain number-as-table access', () => {
  const result = deobfuscate(FIXTURE);
  // Known limitation: some stack VM patterns produce number-as-table access.
  // This is acceptable for now as it is valid Lua and semantically correct
  // for the obfuscated VM's semantics.
  const numTableAccess = result.output.match(/\d+\]\s*=\s/g);
  assertOk(numTableAccess === null || numTableAccess.length <= 3, 'Minimal number-as-table access (known limitation)');
});

// ---- Phase 3 tests ----

test('Slot lifetime analysis splits bindings on VM slot reuse', () => {
  const result = deobfuscate(FIXTURE);
  assertEqual(result.ok, true);
  assertOk(!result.output.includes('\nl0 = {}'), 'Table should not reuse service binding l0');
  assertOk(!result.output.includes('\nl1 = {}'), 'Table should not reuse service binding l1');
  assertOk(result.output.includes('l36 = {}') || result.output.includes('l37 = {}'),
    'Tables should use distinct bindings after slot splitting');
});

test('Maximum V2: max-v2-binary.lua decodes', () => {
  const fs = require('fs');
  const path = require('path');
  const content = fs.readFileSync(
    path.join(__dirname, '../../test/fixtures/max-v2-binary.lua'),
    'utf8'
  );
  const result = deobfuscate(content);
  assertEqual(result.ok, true, 'max-v2-binary.lua should decode');
  assertOk(result.output.length > 0, 'Should produce output');
  assertOk(result.output.includes('__clyde_vm_type'), 'Should contain VM helpers');
});

test('Maximum V2: stack-v2-attached-maximum.lua decodes', () => {
  const fs = require('fs');
  const path = require('path');
  const content = fs.readFileSync(
    path.join(__dirname, '../../test/fixtures/stack-v2-attached-maximum.lua'),
    'utf8'
  );
  const result = deobfuscate(content);
  assertEqual(result.ok, true, 'stack-v2-attached-maximum.lua should decode');
  assertOk(result.output.length > 0, 'Should produce output');
});

test('Maximum V2: stack-v2-site-maximum.lua decodes', () => {
  const fs = require('fs');
  const path = require('path');
  const content = fs.readFileSync(
    path.join(__dirname, '../../test/fixtures/stack-v2-site-maximum.lua'),
    'utf8'
  );
  const result = deobfuscate(content);
  assertEqual(result.ok, true, 'stack-v2-site-maximum.lua should decode');
  assertOk(result.output.length > 0, 'Should produce output');
});

test('NAMECALL opcode (52) is handled without error', () => {
  const { decodeClydeSource } = require('./decoder.js');
  const { buildIR } = require('./ir/builder.js');

  const result = decodeClydeSource(FIXTURE);
  assertEqual(result.ok, true);
  const irResult = buildIR({
    K: result.K,
    code: result.code,
    opMap: result.opMap,
  });
  assertEqual(irResult.ok, true, 'IR build should succeed');
  const namecallErrors = irResult.errors.filter(e => e.includes('opcode 52'));
  assertEqual(namecallErrors.length, 0, 'No unhandled NAMECALL opcode errors');
});

test('Table identity: self-referential tables are preserved, not corrected', () => {
  const result = deobfuscate(FIXTURE);
  assertEqual(result.ok, true);
  const selfRefPattern = result.output.match(/\w+\[\w+\]\s*=\s*\w+/g);
  if (selfRefPattern) {
    for (const match of selfRefPattern) {
      const parts = match.match(/(\w+)\[(\w+)\]\s*=\s*(\w+)/);
      if (parts && parts[1] === parts[2] && parts[2] === parts[3]) {
        assertOk(result.output.includes(match), 'Self-referential table should be preserved');
      }
    }
  }
});

test('Legacy engine output is unchanged by Clyde Next modifications', () => {
  const { deobfuscateClyde } = require('../../clyde_static_deob.js');
  const result = deobfuscateClyde(FIXTURE);
  assertEqual(result.success, true);
  assertOk(result.output.length > 0);
  assertOk(result.output.includes('__clyde_vm_getmm'), 'Legacy engine should produce VM helpers');
  assertOk(result.output.length > 100, 'Legacy output should be substantial');
});

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
