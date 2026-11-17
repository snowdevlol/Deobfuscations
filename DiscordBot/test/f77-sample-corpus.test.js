'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runTool } = require('../src/tools');
const luaparse = require('luaparse');

test('77 e130 outer Lua 5.1 wrapper parses without execution', { skip: !process.env.F77_E130_SAMPLE }, () => {
  const bytes = fs.readFileSync(process.env.F77_E130_SAMPLE);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),
    'e130d7bc5ec6f77d8834a4e1422af8deecb70c8f5d35f602b03714faf5ed3eb1');
  const ast = luaparse.parse(bytes.toString('utf8'), { luaVersion: '5.1', scope: true, locations: true });
  assert.ok(ast.body.length > 0);
});

// Diagnostic regression: an unresolved cross-scope label is a failure and
// must not leak a seemingly successful output. A future supported result is
// also accepted here, but is independently checked by the acceptance test.
test('77 e130 never publishes an invalid cross-scope label', { skip: !process.env.F77_E130_SAMPLE }, async t => {
  const input = process.env.F77_E130_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'e130d7bc5ec6f77d8834a4e1422af8deecb70c8f5d35f602b03714faf5ed3eb1');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-e130-diagnostic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  try {
    const result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000, maxOutputBytes: 8 * 1024 * 1024 });
    assert.ok(['lua51', 'luau', 'lua52'].includes(result.syntax));
    assert.ok(fs.statSync(output).size > 0);
  } catch (error) {
    assert.equal(error.code, 'F77_FAILED');
    assert.equal(error.stage, 'source');
    assert.equal(error.failure, 'label-scope');
    assert.ok(error.line > 0 && error.column >= 0);
    assert.equal(fs.existsSync(output), false);
  }
});

// Full acceptance intentionally fails rather than treating unsupported input
// as success. The caller supplies the pinned fixture and a real toolchain.
test('77 e130 strict reconstruction acceptance', { skip: !process.env.F77_E130_SAMPLE }, async t => {
  const input = process.env.F77_E130_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'e130d7bc5ec6f77d8834a4e1422af8deecb70c8f5d35f602b03714faf5ed3eb1');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-e130-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  const result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000 });
  assert.ok(fs.statSync(output).size > 0);
  assert.ok(['lua51', 'luau', 'lua52'].includes(result.syntax));
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /\b_UPVALUE\d+_\b/);
});

// Pinned public inputs are untrusted: we only decompile and compile-check,
// never execute either their source, bytecode, or recovered output.
const samples = [
  ['0d39cafe25e1b09a', '0d39cafe25e1b09a586cc414ee0be9e2c419ca482ca9583769d9eaae703fb971'],
  ['334391d760c96421', '334391d760c96421f82a438b27e7e5d6542de547e829ac6bb23dca2dd341d268'],
  ['d5da068997af48e5', 'd5da068997af48e59f2a368fcaebc1cd12483ddf58a654231888314ec9a26c9c'],
];
for (const [name, sha] of samples) {
  test(`77 static public sample ${name}`, { skip: !process.env.F77_SAMPLE_DIR }, async t => {
    const input = path.join(process.env.F77_SAMPLE_DIR, `${name}.lua`);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), sha);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-corpus-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const output = path.join(dir, 'result.lua');
    const result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000 });
    const source = fs.readFileSync(output, 'utf8');
    assert.doesNotMatch(source, /possible XOR string literals \(unverified; code unchanged\)/);
    if (name === '0d39cafe25e1b09a') {
      assert.match(source, /Possible XOR plaintext \(unverified; call unchanged\): "hmmm"/);
      assert.match(source, /"hmmm"\n\s*\w+ = \w+\(\w+, \w+, \w+\)/);
      assert.equal(result.pureStrings, 0);
    }
    if (name === '334391d760c96421') {
      assert.notEqual(result.syntax, 'lua52');
      assert.ok(result.structuredGotos > 0);
      assert.doesNotMatch(source, /\bgoto\s+\w+|::\w+::/);
      if (process.env.F77_LUAU_COMPILE) {
        const check = spawnSync(process.env.F77_LUAU_COMPILE, [output], { encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024 });
        assert.equal(check.status, 0, check.stderr);
      }
    }
    if (result.syntax === 'lua52') {
      assert.equal(result.formattingWarning, true);
      if (process.env.F77_LUAC52) {
        const check = spawnSync(process.env.F77_LUAC52, ['-p', output], { encoding: 'utf8', timeout: 15000 });
        assert.equal(check.status, 0, check.stderr);
      }
    } else {
      assert.notEqual(result.formattingWarning, true);
      assert.ok(['luau-compile', 'stylua-parser', 'luaparse-lua51'].includes(result.validator));
    }
  });
}

// This sample currently exposes unluac's cross-scope loop-label defect. If it
// cannot be reconstructed, it must fail closed rather than publish invalid
// Lua. Once the defect is fixed this same test also accepts validated source.
test('77 static public sample da9ca0b0f4fec52b never publishes invalid source', { skip: !process.env.F77_SAMPLE_DIR }, async t => {
  const input = path.join(process.env.F77_SAMPLE_DIR, 'da9ca0b0f4fec52b.lua');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'f89719568f10729090dd3e50cc316a9eb81b3068534b703c3fa5687232b8c3b6');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-corpus-da9-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  let result;
  try {
    result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000 });
  } catch (error) {
    assert.equal(error.code, 'F77_FAILED');
    assert.equal(error.stage, 'source');
    assert.equal(fs.existsSync(output), false);
    return;
  }
  if (result.syntax === 'lua52') {
    require('luaparse').parse(fs.readFileSync(output, 'utf8'), { luaVersion: '5.2', scope: true });
    if (process.env.F77_LUAC52) {
      const check = spawnSync(process.env.F77_LUAC52, ['-p', output], { encoding: 'utf8', timeout: 15000 });
      assert.equal(check.status, 0, check.stderr);
    }
  } else assert.notEqual(result.formattingWarning, true);
});
