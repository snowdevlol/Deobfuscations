'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { decompile, loadPlugins, matchingFamilies } = require('../src/decomplier');

async function setup(t, family = 'Hercules', script = null, extra = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'test-decomplier-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'Decompliers'), plugin = path.join(root, family);
  await fs.mkdir(plugin, { recursive: true });
  await fs.writeFile(path.join(plugin, 'decomplier.json'), JSON.stringify({ version: 1, runtime: 'node', entry: 'adapter.js', markers: [], ...extra }));
  await fs.writeFile(path.join(plugin, 'adapter.js'), script || `const fs=require('node:fs');\nif (process.env.DISCORD_TOKEN) process.exit(3);\nfs.writeFileSync(process.argv[3], 'return 42\\n');\nconsole.log('DECOMPLIER_V1:MODE=source');`);
  const input = path.join(dir, 'input.txt'), output = path.join(dir, 'output.lua');
  await fs.writeFile(input, 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n');
  return { root, plugin, input, output, tmpDir: dir };
}

test('runs only the matching installed plugin with a synthetic report, validates source and strips secrets', async t => {
  const o = await setup(t);
  const old = process.env.DISCORD_TOKEN; process.env.DISCORD_TOKEN = 'secret';
  try {
    const result = await decompile(o.input, o.output, o);
    assert.equal(result.family, 'Hercules'); assert.equal(result.syntax, 'lua51');
    assert.equal(await fs.readFile(o.output, 'utf8'), 'return 42\n');
  } finally { if (old === undefined) delete process.env.DISCORD_TOKEN; else process.env.DISCORD_TOKEN = old; }
});

test('plugin runs from its own directory and can read bundled resources', async t => {
  const script = `const fs=require('fs');const text=fs.readFileSync('data.txt','utf8');fs.writeFileSync(process.argv[3],text);console.log('DECOMPLIER_V1:MODE=source');`;
  const o = await setup(t, 'Hercules', script);
  await fs.writeFile(path.join(o.plugin, 'data.txt'), 'return 17');
  assert.equal((await decompile(o.input, o.output, o)).family, 'Hercules');
  assert.equal(await fs.readFile(o.output, 'utf8'), 'return 17');
});

test('unknown inputs, missing tools and overlapping report prefixes fail closed', async t => {
  const o = await setup(t);
  await fs.writeFile(o.input, 'print("valid code is not necessarily a report")');
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_UNKNOWN' });
  await fs.writeFile(o.input, '-- Static Luast data dump; this is NOT reconstructed source.\nreturn {}');
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_MISSING' });
  await fs.writeFile(o.input, 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\n');
  const other = path.join(o.root, 'Other'); await fs.mkdir(other);
  await fs.writeFile(path.join(other, 'adapter.js'), '');
  await fs.writeFile(path.join(other, 'decomplier.json'), JSON.stringify({ version: 1, runtime: 'node', entry: 'adapter.js', markers: ['HERCULES CONSTANTS ONLY'] }));
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_AMBIGUOUS' });
  assert.equal(matchingFamilies('-- Static Luast data dump; this is NOT reconstructed source.\nreturn {}', []).join(), 'Luast');
});

test('custom markers support future families; malformed and escaping plugins are ignored', async t => {
  const o = await setup(t, 'Example', null, { markers: ['-- Example static report v1'] });
  await fs.writeFile(o.input, '-- Example static report v1\nconstants');
  assert.equal((await decompile(o.input, o.output, o)).family, 'Example');
  await fs.writeFile(path.join(o.plugin, 'decomplier.json'), JSON.stringify({ version: 1, runtime: 'node', entry: '../../outside.js', markers: ['-- Example static report v1'] }));
  await fs.writeFile(path.join(o.tmpDir, 'outside.js'), '');
  assert.equal((await loadPlugins(o.root)).length, 0);
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_UNKNOWN' });
});

test('missing mode, report output, invalid syntax, symlinks, and oversize outputs are rejected', async t => {
  const o = await setup(t);
  const file = path.join(o.plugin, 'adapter.js');
  const run = script => fs.writeFile(file, script);
  await run(`require('fs').writeFileSync(process.argv[3], 'return 1');`);
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_FAILED' });
  await run(`require('fs').writeFileSync(process.argv[3], 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM');console.log('DECOMPLIER_V1:MODE=source');`);
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_FAILED' });
  await run(`require('fs').writeFileSync(process.argv[3], 'if )');console.log('DECOMPLIER_V1:MODE=source');`);
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_INVALID_OUTPUT' });
  await run(`require('fs').symlinkSync(process.argv[2],process.argv[3]);console.log('DECOMPLIER_V1:MODE=source');`);
  await assert.rejects(decompile(o.input, o.output, o), { code: 'DECOMPLIER_FAILED' });
  await run(`require('fs').writeFileSync(process.argv[3], 'return 123456');console.log('DECOMPLIER_V1:MODE=source');`);
  await assert.rejects(decompile(o.input, o.output, { ...o, maxOutputBytes: 5 }), { code: 'OUTPUT_LIMIT' });
});

test('plugin timeouts do not return a success', async t => {
  const o = await setup(t, 'Hercules', 'setInterval(()=>{},1000)');
  await assert.rejects(decompile(o.input, o.output, { ...o, timeoutMs: 100 }), { code: 'ETIMEDOUT' });
});
