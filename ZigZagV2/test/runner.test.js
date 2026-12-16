'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { runEngine } = require('../src/runner');
const config = require('../src/config');

test('Rename runs the repository local rename/format path and reports its real phases', { timeout: 30000 }, async () => {
  const stages = [];
  const result = await runEngine('rename', {
    name: 'small-sample.luau',
    buffer: Buffer.from('local sampleValue = 1\nprint(sampleValue)\n'),
  }, { onProgress: stage => stages.push(stage) });
  assert.equal(result.engine.id, 'rename');
  assert.equal(result.outputName, 'small-sample.zigzag-rename.lua');
  assert.match(result.buffer.toString('utf8'), /print\(sampleValue\)/);
  assert.deepEqual(stages, [
    'engine-preflight', 'engine-start', 'rename-reading', 'rename-transforming', 'rename-formatting',
    'verifying-source', 'preparing-download',
  ]);
});

test('IronBrew 2 selection routes to the existing reader and reports its real cleanup path', { timeout: 90000 }, async () => {
  const fixture = path.join(config.repoRoot, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
  const stages = [];
  const result = await runEngine('ironbrew2', { name: 'trusted.obfuscated.lua', buffer: await fs.readFile(fixture) }, {
    onProgress: stage => stages.push(stage),
  });
  assert.equal(result.engine.id, 'ironbrew2');
  assert.match(result.outputName, /zigzag-ironbrew2\.lua$/);
  assert.ok(result.buffer.length > 0);
  assert.deepEqual(stages, [
    'engine-preflight', 'engine-start', 'ironbrew2-original', 'ironbrew2-cleanup',
    'verifying-source', 'preparing-download',
  ]);
});

test('25ms selection uses the static macro reconstruction and reports its real phases', { timeout: 30000 }, async () => {
  const banner = '--[[\n\ndiscord.gg/25ms\n\n--]]\n';
  const helper = 'local _25msEQ=function(a,b)\n    print(a,b)\n    return a==b\nend\n';
  const source = banner + helper + 'local t={1,2}\nif _25msEQ(t[1],2)then t[1]=0 end\nreturn t[1]\n';
  const stages = [];
  const result = await runEngine('25ms', { name: 'sample.lua', buffer: Buffer.from(source) }, {
    onProgress: stage => stages.push(stage),
  });
  assert.equal(result.engine.id, '25ms');
  assert.match(result.buffer.toString('utf8'), /still a VM/);
  assert.doesNotMatch(result.buffer.toString('utf8'), /_25msEQ\(/);
  assert.deepEqual(stages, [
    'engine-preflight', 'engine-start', '25ms-inspecting', '25ms-normalizing', '25ms-validating',
    'verifying-source', 'preparing-download',
  ]);
});

test('ChaoticGood gate reports its real family check and rejects a different LuaObfuscator family', { timeout: 30000 }, async () => {
  const fixture = path.join(config.repoRoot, 'DiscordBot/test/fixtures/lob-synthetic-wrapper.lua.txt');
  const stages = [];
  await assert.rejects(runEngine('chaoticgood', {
    name: 'other-luaobfuscator.lua',
    buffer: await fs.readFile(fixture),
  }, { onProgress: stage => stages.push(stage) }), error => error.code === 'CHAOTIC_GOOD_ONLY');
  assert.deepEqual(stages, ['engine-preflight', 'chaoticgood-detection']);
});

test('MoonVeil and Arena Env dump are refused before processing when safe mode is on', { timeout: 30000 }, async () => {
  const previous = process.env.SAFE_MODE;
  process.env.SAFE_MODE = '1';
  try {
    for (const engineId of ['moonveil', 'dump']) {
      const stages = [];
      await assert.rejects(runEngine(engineId, {
        name: 'plain.lua', buffer: Buffer.from('print(1)'),
      }, { onProgress: stage => stages.push(stage) }), error => error.code === 'SAFE_MODE', `${engineId} should be blocked by safe mode`);
      assert.deepEqual(stages, ['engine-preflight']);
    }
  } finally {
    if (previous === undefined) delete process.env.SAFE_MODE;
    else process.env.SAFE_MODE = previous;
  }
});
