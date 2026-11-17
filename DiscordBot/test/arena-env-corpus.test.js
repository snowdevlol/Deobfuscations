'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { dumpEnvironment } = require('../src/dumper');

const corpusDir = path.join(__dirname, '../../Env/corpus');
function available(name) {
  try { require.resolve(name, { paths: [path.join(__dirname, '..')] }); return true; }
  catch { return false; }
}

const hasLuauWeb = available('luau-web');
const hasWasmoon = available('wasmoon');
const runtime = hasLuauWeb ? 'luau' : 'legacy';
const runtimeAvailable = hasLuauWeb || hasWasmoon;

const cases = [
  {
    fixture: 'services-proxy-property.lua',
    label: 'services/proxy calls and property set',
    checks(source) {
      assert.match(source, /Arena Env: Luau VM; Roblox values.*simulated/);
      assert.match(source, /GetService\(["']Players["']\)/);
      assert.match(source, /GetPlayers\(\)/);
      assert.match(source, /Name\s*=\s*["']CorpusPlayer["']/);
    },
  },
  {
    fixture: 'callback-not-fired.lua',
    label: 'callback registration remains inert',
    checks(source) {
      assert.match(source, /function body not captured/);
      assert.match(source, /not executed/);
      assert.match(source, /print\(["']baseline["'],?\s*0\)/);
    },
  },
  {
    fixture: 'dynamic-local.lua',
    label: 'local dynamic source is labelled as captured data',
    checks(source) {
      assert.match(source, /Arena Env: source passed to loadstring; captured/);
      assert.match(source, /local dynamic payload/);
      assert.match(source, /dynamic result/);
    },
  },
  {
    fixture: 'dynamic-httpget.lua',
    label: 'HttpGet response is simulated and never fetched',
    checks(source) {
      assert.match(source, /Arena Env: Luau VM; Roblox values.*simulated/);
      assert.match(source, /HttpGet/);
      assert.match(source, /source passed to loadstring; captured|remote source not fetched/i);
      assert.doesNotMatch(source, /remote fixture payload/i);
    },
  },
  {
    fixture: 'runtime-error.lua',
    label: 'runtime failure has an explicit diagnostic label',
    checks(source) {
      assert.match(source, /Arena Env: Luau VM; Roblox values.*simulated/);
      assert.match(source, /Runtime error: .*synthetic corpus runtime failure/i);
      assert.match(source, /before runtime failure/);
    },
  },
];

async function compileWithLuau(source) {
  if (!hasLuauWeb) return;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { state.loadstring(source, '=arena-env-corpus', true); }
  finally { state.destroy(); }
}

for (const item of cases) {
  test(`Arena Env corpus (${runtime}${runtimeAvailable ? '' : ', runtime unavailable'}): ${item.label}`, {
    skip: !runtimeAvailable && 'Neither luau-web nor wasmoon is installed',
    timeout: 30000,
  }, async () => {
    const fixturePath = path.join(corpusDir, item.fixture);
    const input = fs.readFileSync(fixturePath, 'utf8');
    const result = await dumpEnvironment(input, { runtime, timeoutMs: 20000 });
    assert.ok(result.source, `${item.fixture}: expected generated trace`);
    item.checks(result.source);
    await compileWithLuau(result.source);
  });
}
