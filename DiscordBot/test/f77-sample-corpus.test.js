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

test('77 0.4.7 CLI reports wire hypotheses without writing output', { skip: !process.env.F77_047_SAMPLE || !process.env.F77_EXECUTABLE }, t => {
  const input = process.env.F77_047_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    '6ccb51ff80b8ca2c411ebeaaedcadb455398d4ecb85ba8694373a2df05b0030b');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-047-inspect-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.luac');
  const inspect = spawnSync(process.env.F77_EXECUTABLE, [input, '--inspect-legacy-wire'],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 1024 * 1024 });
  assert.equal(inspect.status, 0, inspect.error?.message || inspect.stderr);
  assert.match(inspect.stdout, /Legacy wire inspection only: hypotheses, not deobfuscated source/);
  assert.match(inspect.stdout, /Structural candidates: 1/);
  assert.match(inspect.stdout, /chunks=49 instructions=2488 constants=469/);
  const conflicting = spawnSync(process.env.F77_EXECUTABLE, [input, '--inspect-legacy-wire', '-o', output],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 1024 * 1024 });
  assert.equal(conflicting.status, 2);
  assert.equal(fs.existsSync(output), false);
  const oversized = path.join(dir, 'oversized.lua');
  fs.writeFileSync(oversized, Buffer.alloc(1024 * 1024 + 1, 65));
  const bounded = spawnSync(process.env.F77_EXECUTABLE, [oversized, '--inspect-legacy-wire'],
    { encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024 });
  assert.equal(bounded.status, 1);
  assert.match(bounded.stderr, /wrapper exceeds 1 MiB/);
});

// The 0.4.7 wire inspector is not yet a lift. Until reconstruction is
// supported, the real pipeline must fail closed rather than publish output.
test('77 0.4.7 does not publish an unparsed blob as source', { skip: !process.env.F77_047_SAMPLE || !process.env.F77_EXECUTABLE }, async t => {
  const input = process.env.F77_047_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    '6ccb51ff80b8ca2c411ebeaaedcadb455398d4ecb85ba8694373a2df05b0030b');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-047-diagnostic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  try {
    const result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000 });
    assert.ok(['lua51', 'luau', 'lua52'].includes(result.syntax));
    assert.ok(fs.statSync(output).size > 0);
  } catch (error) {
    assert.equal(error.code, 'F77_FAILED');
    assert.equal(error.stage, 'lift');
    assert.equal(error.failure, 'blob-unparsed');
    assert.equal(fs.existsSync(output), false);
  }
});

// Explicit acceptance stays separate from the diagnostic test; this currently
// fails and must not be treated as passing because the wire can be inspected.
test('77 0.4.7 strict reconstruction acceptance', { skip: !process.env.F77_047_ACCEPTANCE || !process.env.F77_047_SAMPLE || !process.env.F77_EXECUTABLE }, async t => {
  const input = process.env.F77_047_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    '6ccb51ff80b8ca2c411ebeaaedcadb455398d4ecb85ba8694373a2df05b0030b');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-047-acceptance-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  const result = await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir, timeoutMs: 120000 });
  assert.ok(['lua51', 'luau', 'lua52'].includes(result.syntax));
  assert.ok(fs.statSync(output).size > 0);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /\b_UPVALUE\d+_\b/);
});

// The lift is checked independently of the known unsupported source stage.
// Pinned hashes catch candidate-selection changes; they do not prove semantic equivalence.
test('77 e130 strict lift stays byte-identical', { skip: !process.env.F77_E130_SAMPLE || !process.env.F77_EXECUTABLE }, t => {
  const input = process.env.F77_E130_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'e130d7bc5ec6f77d8834a4e1422af8deecb70c8f5d35f602b03714faf5ed3eb1');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-e130-lift-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.luac');
  const hints = path.join(dir, 'hints.json');
  const run = spawnSync(process.env.F77_EXECUTABLE,
    [input, '--strict', '-o', output, '--string-hints', hints],
    { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(run.status, 0, `engine failed: ${run.error?.message || run.signal || run.status}`);
  for (const [file, hash] of [
    [output, '0e1fe6e381a5a60a61510a6707fbca9fbda5d307db0860302c4268038f620ff4'],
    [hints, '7ae76e54da914241571f621206abf4a13d94e9af5391e270cf9e1d70bf5c5d81'],
  ]) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), hash);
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

// Acceptance for the reported public sample. This only lifts, decompiles and
// syntax-checks the untrusted input; no input or recovered code is executed.
test('77 548a0a25d672c294 strict reconstruction acceptance', { skip: !process.env.F77_548_SAMPLE }, async t => {
  const input = process.env.F77_548_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    '548a0a25d672c2944b0a095f0a37465998e056f6327bd2ef32c5a9117d064dc6');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-548-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const output = path.join(dir, 'result.lua');
  const result = await runTool('f77', input, output, {f77Cleanup:false, tmpDir:dir, timeoutMs:120000});
  const source = fs.readFileSync(output, 'utf8');
  assert.ok(source.length > 0);
  assert.doesNotMatch(source, /\b_UPVALUE\d+_\b/);
  if (result.syntax === 'lua52') {
    luaparse.parse(source, {luaVersion:'5.2', scope:true});
    if (process.env.F77_LUAC52) {
      const check = spawnSync(process.env.F77_LUAC52, ['-p', output], {encoding:'utf8',timeout:15000});
      assert.equal(check.status, 0, check.stderr);
    }
  } else assert.ok(['luau','lua51'].includes(result.syntax));
});
