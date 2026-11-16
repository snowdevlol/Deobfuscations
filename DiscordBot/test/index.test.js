'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { outputExtensionFor, userError, detectEngine } = require('../src/index');
const { parseCommand } = require('../src/commands');

test('preserves Luau filenames for each deobfuscation engine', () => {
  for (const command of ['.deobf', '.msc', '.ms3', '.ms2', '.clyd', '.wrd', '.rbx', '.lob', '.promo', '.rename', '.format', '.reconstruct']) {
    const { tool } = parseCommand(command);
    assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau', command);
    assert.equal(outputExtensionFor(tool, 'script.lua'), '.lua', command);
  }
});

test('explains that unsupported MoonSec V2 formats are not fully supported', () => {
  const error = Object.assign(new Error('decoder failed'), { code: 'MOONSEC_V2_FAILED' });
  assert.match(userError(error), /بعض صيغ V2 غير مدعومة حاليًا/);
});

test('.deobf detects the Promotheos string-table VM and routes it to that engine', () => {
  const sample = Buffer.from('return(function(...)local A={"UoqRHfUKpyquSk69","1GrezRh="}local function X(X)return A[X+1]end local L=table.concat local O=string.char');
  assert.equal(detectEngine(sample), 'promotheos');
});

test('.deobf uses the LuaObfuscator classifier for unwatermarked Chaotic samples', () => {
  const fixtureDir = path.join(__dirname, 'fixtures');
  for (const name of ['luaobfuscator-chaotic-good.lua', 'luaobfuscator-chaotic-evil.lua']) {
    const sample = fs.readFileSync(path.join(fixtureDir, name));
    assert.equal(detectEngine(sample), 'luaobfuscator', name);
  }
});

test('.deobf recognizes the pinned WeAreDevs Prometheus watermark ahead of generic patterns', () => {
  const sample = fs.readFileSync(path.join(__dirname, 'fixtures', 'wearedevs-prometheus.lua'));
  assert.equal(detectEngine(sample), 'wearedevs');
});
