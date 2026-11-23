'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parseCommand } = require('../src/commands');
const { analyze } = require('../src/detect');
const { runLuraph15 } = require('../src/luraph15');
const { spawnSync } = require('node:child_process');

test('Luraph command and version banner are recognized without evaluating source', () => {
  assert.equal(parseCommand('.lph').tool.key, 'luraph15');
  assert.equal(analyze('-- Luraph Obfuscator v15.0\nreturn 1').candidates[0].family, 'Luraph v15');
  assert.equal(analyze('-- Luraph Obfuscator v15.1\nreturn 1').candidates[0].family, 'Luraph v15.1');
  assert.equal(analyze('-- Luraph Obfuscator v15.2\nreturn 1').candidates[0].family, 'Luraph v15.2');
  for (const version of ['v15', 'v15.0000', 'v15.0.1', 'v15.0beta', 'v150', 'v15foo']) {
    assert.equal(analyze(`-- Luraph Obfuscator ${version}\nreturn 1`).candidates[0].family, 'Luraph');
  }
  assert.equal(analyze('-- Luraph Obfuscator v15.0\n-- Luraph Obfuscator v15.1\nreturn 1').status, 'conflict');
  assert.notEqual(analyze('local s="Luraph Obfuscator v15.0"').status, 'identified');
});

test('Luraph adapter requires structured results and isolates its environment', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.luau');
  await fs.writeFile(input, 'return 1');
  const base = { tmpDir: dir, runProcess: async (cmd, args, opts) => {
    assert.match(cmd, /Luraph v15\/run-isolated\.sh$/);
    assert.deepEqual(args, [input, output, '125.00']);
    assert.deepEqual(Object.keys(opts.env).sort(), ['LANG', 'PATH', 'TMPDIR']);
    assert.equal(opts.env.TMPDIR, dir);
    await fs.writeFile(output, 'return 1');
    return { stdout: 'LPH_V1:RUNTIME=incomplete\nLPH_V1:LIFT=1,2,3,4\nLPH_V1:MODE=lift\nLPH_V1:SYNTAX=valid\n' };
  }};
  const result = await runLuraph15(input, output, base, { toolsRoot: dir });
  assert.equal(result.luraphMode, 'lift');
  assert.equal(result.luraphRuntimeIncomplete, true);
  assert.deepEqual(result.luraphLiftIssues, { functions: 1, unlifted: 2, jumps: 3, unresolved: 4 });
  const trace = await runLuraph15(input, output, { ...base, runProcess: async () => {
    await fs.writeFile(output, '-- trace');
    return {stdout:'LPH_V1:RUNTIME=incomplete\nLPH_V1:HTTP=observed\nLPH_V1:REASON=lift_timeout\nLPH_V1:MODE=trace\nLPH_V1:SYNTAX=valid\n'};
  } }, {toolsRoot:dir});
  assert.equal(trace.luraphMode, 'trace');
  assert.equal(trace.luraphFallbackReason, 'lift_timeout');
  assert.equal(trace.luraphHttpObserved, true);
  const stub = await runLuraph15(input, output, { ...base, runProcess: async () => {
    await fs.writeFile(output, '-- trace');
    return {stdout:'LPH_V1:RUNTIME=incomplete\nLPH_V1:LIFT=1,1,0,0\nLPH_V1:REASON=lift_unlifted\nLPH_V1:MODE=trace\nLPH_V1:SYNTAX=valid\n'};
  } }, {toolsRoot:dir});
  assert.equal(stub.luraphFallbackReason, 'lift_unlifted');
  assert.equal(stub.luraphLiftIssues.unlifted, 1);
  await assert.rejects(runLuraph15(input, output, { ...base, runProcess: async () => ({stdout:'LPH_V1:MODE=lift\n'}) }, {toolsRoot:dir}));
  await assert.rejects(fs.stat(output), {code:'ENOENT'});
  await assert.rejects(runLuraph15(input, output, { ...base, runProcess: async () => { throw Object.assign(new Error('unshare failed'), {code:'ENGINE_EXIT', stderr:'unshare failed: Operation not permitted'}); } }, {toolsRoot:dir}), {code:'LPH_UNAVAILABLE'});
  await assert.rejects(runLuraph15(input, output, { ...base, runProcess: async () => { throw Object.assign(new Error('failure'), {code:'ENGINE_EXIT', stderr:'LPH_ERROR=SETUP_FAILED\nLPH_ERROR=ENGINE_OR_ISOLATION\n'}); } }, {toolsRoot:dir}), {code:'LPH_UNAVAILABLE'});
  await assert.rejects(runLuraph15(input, output, { ...base, runProcess: async () => { throw Object.assign(new Error('secret'), {code:'ENGINE_EXIT', stderr:'private source\nLPH_ERROR=ENGINE_OR_ISOLATION\n'}); } }, {toolsRoot:dir}), {code:'LPH_FAILED'});
  await assert.rejects(runLuraph15(input, output, { ...base, runProcess: async () => ({stdout:'LPH_V1:MODE=trace\nLPH_V1:SYNTAX=valid\nLPH_V1:RUNTIME=finished\n'}) }, {toolsRoot:dir}), {code:'LPH_FAILED'});
  await fs.writeFile(input, Buffer.alloc(550 * 1024 + 1));
  await assert.rejects(runLuraph15(input, output, base, {toolsRoot:dir}), {code:'LPH_INPUT_LIMIT'});
});

test('sandbox setup failure is marked without executing input', { skip: process.platform !== 'linux' }, async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-setup-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'mount'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const script = path.resolve(__dirname, '../../Luraph v15/sandbox-phase.sh');
  const child = spawnSync('/bin/sh', [script, dir, dir, '1'], { encoding: 'utf8', env: {PATH: `${dir}:/usr/bin:/bin`} });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /^LPH_ERROR=SETUP_FAILED$/m);
});

test('launcher fails closed if namespace creation is denied', { skip: process.platform !== 'linux' }, async t => {
  const root = path.resolve(__dirname, '../..');
  const bin = path.join(root, 'Luraph v15/deobf/bin');
  try { await fs.access(path.join(bin, 'luau')); await fs.access(path.join(bin, 'luau-ast')); }
  catch { return t.skip('local patched Luau binaries are not built'); }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-denied-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'unshare'), '#!/bin/sh\necho unshare denied >&2\nexit 1\n', {mode:0o755});
  const input = path.join(dir, 'in.luau'), output = path.join(dir, 'out.luau');
  await fs.writeFile(input, 'error("must not execute")');
  const child = spawnSync(path.join(root, 'Luraph v15/run-isolated.sh'), [input, output], {
    env: {PATH: `${dir}:/usr/bin:/bin:/usr/sbin:/sbin`, TMPDIR:dir}, encoding:'utf8', timeout:5000,
  });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /LPH_ERROR=ENGINE_OR_ISOLATION/);
  await assert.rejects(fs.stat(output), {code:'ENOENT'});
});
