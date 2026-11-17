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
  const source = fs.readFileSync(output, 'utf8');
  assert.ok(source.includes('-- deobfuscated by'));
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});
