'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { matchesAztProfile } = require('../src/azt-profile');
const { analyze, detectStatic } = require('../src/detect');
const { parseCommand } = require('../src/commands');
const { runAzt, HEADER } = require('../src/azt');
const { runTool } = require('../src/tools');
const root = path.join(__dirname, '..', '..', 'AZT');
const input = n => path.join(root, 'samples', 'encrypted', `sample-0${n}.lua`);
const expected = ['AZT alpha', 'Sapphire', 'AZT gamma'];
async function temporary(fn) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'azt-test-'));
  try { return await fn(dir); } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
}

test('AZT command and profile detection recognize all three randomized samples', async () => {
  assert.equal(parseCommand('.azt https://example.org/a.lua').tool.key, 'azt');
  for (let i = 1; i <= 3; i++) {
    const source = fs.readFileSync(input(i), 'utf8');
    assert.equal(matchesAztProfile(source), true);
    const result = await detectStatic(source);
    assert.equal(result.status, 'identified');
    assert.equal(result.candidates[0].family, 'AZT');
    assert.deepEqual(result.candidates[0].evidence, ['aztProfile']);
  }
});

test('wrapper alterations, forged banner and oversized data are not recognized as the profile', () => {
  const source = fs.readFileSync(input(1), 'utf8');
  for (const value of [source + '-- changed', source.replace('return setmetatable', 'return setmetatablf'),
    source.slice(0, 4000), '-- This File Obfuscator by AZT\nreturn 1']) {
    assert.equal(matchesAztProfile(value), false);
    assert.equal(analyze(value).candidates.some(x => x.family === 'AZT'), false);
  }
  assert.equal(matchesAztProfile('x'.repeat(1024 * 1024 + 1)), false);
});

test('real bounded worker returns unverified candidates for all samples, without executing Luau', async () => {
  for (let i = 1; i <= 3; i++) await temporary(async dir => {
    const output = path.join(dir, 'out.txt');
    const result = await runTool('azt', input(i), output, {tmpDir: dir});
    assert.equal(result.partialKind, 'azt-candidate');
    assert.equal(result.inspectionOnly, true);
    assert.equal(result.partialAnalysis, true);
    const code = fs.readFileSync(output, 'utf8');
    assert.ok(code.startsWith(HEADER));
    assert.ok(code.includes(expected[i - 1]));
    assert.match(code, /runtime guard omitted/);
  });
});

test('worker works with only the two AZT scripts in a deployed tools layout', async () => temporary(async dir => {
  const deployed = path.join(dir, 'AZT'); fs.mkdirSync(deployed);
  for (const name of ['candidate.py', 'inspect_azt.py']) fs.copyFileSync(path.join(root, name), path.join(deployed, name));
  const output = path.join(dir, 'out.txt');
  const jobInput = path.join(dir, 'input.lua'); fs.copyFileSync(input(2), jobInput);
  const result = await runTool('azt', jobInput, output, {tmpDir: dir, paths:{aztCandidate:path.join(deployed, 'candidate.py')}});
  assert.equal(result.partialKind, 'azt-candidate');
  assert.ok(fs.readFileSync(output, 'utf8').includes('Sapphire'));
}));

test('worker uses bounded resources and does not inherit secrets', async () => temporary(async dir => {
  let call;
  const output = path.join(dir, 'out.txt');
  const result = await runAzt(input(1), output, {tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 4096,
    runProcess: async (cmd, args, opts) => { call = {cmd, args, opts}; return {stdout: HEADER + 'example\n'}; }});
  assert.equal(call.cmd, '/usr/bin/prlimit');
  assert.ok(call.args.includes('--as=268435456'));
  assert.ok(call.args.includes('--cpu=16'));
  assert.equal(call.opts.timeoutMs, 15000);
  assert.equal(call.opts.engineDir, root);
  assert.equal(call.opts.env.DISCORD_TOKEN, undefined);
  assert.equal(call.opts.env.PYTHONPATH, undefined);
  assert.equal(result.size, Buffer.byteLength(HEADER + 'example\n'));
}));

test('unsupported input, fake workers, stale and raced output files fail closed', async () => temporary(async dir => {
  const output = path.join(dir, 'out.txt');
  const bad = path.join(dir, 'bad.lua'); fs.writeFileSync(bad, fs.readFileSync(input(1), 'utf8') + '-- changed');
  await assert.rejects(runAzt(bad, output, {tmpDir: dir}), {code: 'AZT_UNSUPPORTED'});
  assert.equal(fs.existsSync(output), false);
  await assert.rejects(runAzt(input(1), input(1), {tmpDir: dir}), {code:'AZT_FAILED'});
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir, maxOutputBytes:100}), {code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(output), false);
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir, runProcess: async () => ({stdout:'-- AZT UNVERIFIED AST CANDIDATE — NOT ORIGINAL SOURCE OR A VERIFIED PROGRAM\nreturn 1'})}), {code:'AZT_FAILED'});
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir, runProcess: async () => ({stdout:'return 1'})}), {code:'AZT_FAILED'});
  assert.equal(fs.existsSync(output), false);
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir, runProcess: async () => {throw Object.assign(new Error('timeout'), {code:'ETIMEDOUT'});}}), {code:'ETIMEDOUT'});
  fs.writeFileSync(output, 'old');
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir}), {code:'AZT_FAILED'});
  assert.equal(fs.readFileSync(output, 'utf8'), 'old');
  fs.rmSync(output);
  await assert.rejects(runAzt(input(1), output, {tmpDir: dir, runProcess: async () => {fs.writeFileSync(output, 'race'); return {stdout:HEADER};}}), {code:'AZT_FAILED'});
  assert.equal(fs.readFileSync(output, 'utf8'), 'race');
}));
