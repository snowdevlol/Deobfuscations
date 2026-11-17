'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const luaparse = require('luaparse');
const { evalLuaNum, safeArithmetic } = require('../../IronVeil/deobfuscator/utils/parse');

const root = path.join(__dirname, '..', '..', 'IronVeil');

test('IronVeil numeric expressions use a bounded arithmetic evaluator, not eval', () => {
  assert.equal(safeArithmetic('2 + 3 * 4'), 14);
  assert.equal(safeArithmetic('2 ^ 3 ^ 2'), 512);
  assert.equal(evalLuaNum('1 + 2 * 3'), 7);
  globalThis.__ironveil_eval_probe = false;
  assert.equal(safeArithmetic('(globalThis.__ironveil_eval_probe = true)'), null);
  assert.equal(globalThis.__ironveil_eval_probe, false);
  delete globalThis.__ironveil_eval_probe;
});

test('deobfuscates the bundled IronVeil V1 sample without executing recovered Lua', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironveil-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, 'Samples', 'obf.lua');
  const output = path.join(dir, 'decoded.lua');
  const run = spawnSync(process.execPath, [path.join(root, 'deobfuscator', 'index.js'), input, output], {
    encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024,
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stderr, /IronVeil deobfuscator by Arena Deobfuscations/);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /^-- deobfuscated by Arena Deobfuscations/m);
  assert.doesNotMatch(source, /LeakD|qteAQmfJmP/);
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});

test('IronVeil project documentation and MIT notice use Arena Deobfuscations attribution', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
  assert.match(readme, /Copyright © 2026 Arena Deobfuscations/);
  assert.match(license, /Copyright \(c\) 2026 Arena Deobfuscations/);
  assert.doesNotMatch(`${readme}\n${license}`, /LeakD|qteAQmfJmP/);
});


test('runTool validates IronVeil output as Lua 5.1 without invoking StyLua again', async t => {
  const { runTool } = require('../src/tools');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironveil-runtool-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.lua');
  const cli = path.join(dir, 'IronVeil', 'deobfuscator', 'index.js');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(input, '-- protected input');
  fs.writeFileSync(cli, '// placeholder');
  const result = await runTool('ironveil', input, output, {
    paths: { ironveilCli: cli }, tmpDir: dir, timeoutMs: 5000,
    runProcess: async (command, args) => {
      assert.equal(command, process.execPath);
      assert.deepEqual(args, [cli, input, output]);
      fs.writeFileSync(output, 'local answer = 42\nreturn answer\n');
      return { stdout: '', stderr: '', code: 0 };
    },
    runFormatterProcess: async () => { assert.fail('IronVeil output is already beautified'); },
  });
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua51');
  assert.equal(result.formattingWarning, false);
  assert.match(fs.readFileSync(output, 'utf8'), /return answer/);
});

test('runTool reports a missing IronVeil folder with a stable error code', async t => {
  const { runTool } = require('../src/tools');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironveil-missing-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, '-- protected input');
  await assert.rejects(runTool('ironveil', input, path.join(dir, 'out.lua'), {
    paths: { ironveilCli: path.join(dir, 'missing', 'index.js') }, tmpDir: dir,
  }), error => error.code === 'IRONVEIL_UNAVAILABLE');
});
