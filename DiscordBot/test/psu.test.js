'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runPsu, marker} = require('../src/psu');
const {decompile} = require('../src/decomplier');
const {parseCommand, TOOLS} = require('../src/commands');
const root = path.resolve(__dirname, '../..');
const locations = {toolsRoot:root, unluacJar:path.join(root, 'PSU/README.md')};
async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'psu-test-'));
  t.after(() => fs.rm(dir, {recursive:true, force:true}));
  const input = path.join(dir,'input.lua'), output = path.join(dir,'out.lua');
  await fs.writeFile(input, '-- artificial test; no Lua execution\n');
  return {dir, input, output};
}
function stub(content) {
  return async (_cmd, args, opts) => {
    assert.equal(opts.env.DISCORD_TOKEN, undefined);
    assert.equal(args.includes('--max-old-space-size=384'), true);
    await fs.writeFile(args.at(-2), content);
    return {stdout:'',stderr:''};
  };
}
function plugin(input, output, options) {
  delete options.runProcess;
  return decompile(input, output, options);
}
test('command routing', () => {
  assert.equal(parseCommand('.psu').command, '.psu');
  assert.equal(TOOLS['.psu'].key, 'psu');
});
test('synthetic decoded output goes through actual plugin and retains raw output', async t => {
  const {dir,input,output} = await setup(t);
  const raw = 'local L0_1 = print\nL0_1("hello")\n';
  const result = await runPsu(input, output, {tmpDir:dir, runProcess:stub(raw), decompile:plugin}, locations);
  assert.equal(result.syntax, 'lua51');
  assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'), marker + raw);
  assert.match(await fs.readFile(output,'utf8'), /PSU READING CANDIDATE/);
});
test('invalid, empty and oversized outputs are rejected; no stale result', async t => {
  const {dir,input,output} = await setup(t);
  for (const content of ['', 'if )', 'x'.repeat(600000), Buffer.from([0])]) {
    await fs.writeFile(output,'stale');
    await assert.rejects(runPsu(input, output, {tmpDir:dir, runProcess:stub(content), decompile:plugin}, locations), err => ['PSU_FAILED','OUTPUT_LIMIT'].includes(err.code));
    await assert.rejects(fs.stat(output), {code:'ENOENT'});
  }
});
test('errors and timeouts are propagated without attaching stale outputs', async t => {
  const {dir,input,output} = await setup(t);
  for (const code of ['ETIMEDOUT','OUTPUT_LIMIT','ENGINE_EXIT']) {
    await fs.writeFile(output,'stale');
    await assert.rejects(runPsu(input, output, {tmpDir:dir, runProcess:async()=>{throw Object.assign(new Error('x'),{code});}}, locations), {code:code === 'ENGINE_EXIT' ? 'PSU_FAILED' : code});
    await assert.rejects(fs.stat(output), {code:'ENOENT'});
  }
});
test('real engine rejects a non-PSU input without running Lua', async t => {
  const {dir,input,output} = await setup(t);
  await assert.rejects(runPsu(input, output, {tmpDir:dir,timeoutMs:15000}, locations), {code:'PSU_FAILED'});
  await fs.writeFile(input, 'local a = "PSU|not-a-payload"\n');
  await assert.rejects(runPsu(input, output, {tmpDir:dir,timeoutMs:15000}, locations), {code:'PSU_FAILED'});
});
test('marked raw output is accepted by the Decomplier pipeline', async t => {
  const {dir,input,output} = await setup(t);
  await fs.writeFile(input, marker + 'local x = print\nx("synthetic")\n');
  const {runDecomplier} = require('../src/decomplier-pipeline');
  const result = await runDecomplier(input, output, {tmpDir:dir});
  assert.equal(result.family, 'PSU');
  assert.equal(result.mode, 'candidate');
  assert.match(await fs.readFile(output,'utf8'), /PSU READING CANDIDATE/);
});
test('formatter failure keeps validated output and marks warning', async t => {
  const {dir,input,output} = await setup(t);
  const result = await runPsu(input, output, {tmpDir:dir, runProcess:stub('return 2\n'), decompile:plugin, formatSource:async()=>{throw new Error('formatter unavailable');}}, locations);
  assert.equal(result.formattingWarning, true);
  assert.match(await fs.readFile(output,'utf8'), /return 2/);
});
test('missing jar and too-large input are refused', async t => {
  const {dir,input,output} = await setup(t);
  await assert.rejects(runPsu(input, output, {tmpDir:dir}, {...locations,unluacJar:path.join(dir,'missing.jar')}), {code:'PSU_UNAVAILABLE'});
  await fs.writeFile(input, 'more than one byte');
  await assert.rejects(runPsu(input, output, {tmpDir:dir,maxInputBytes:1}, locations), {code:'INPUT_LIMIT'});
});
test('Decomplier processes raw marked synthetic PSU reconstruction with improved calls and names', async t => {
  const {dir,input,output} = await setup(t);
  const source = marker + 'local L0_1, L1_1, L2_1\n' + 'L0_1 = L0_1\n'.repeat(70) +
    'L0_1 = game\nL1_1 = L0_1\nL0_1 = L0_1.GetService\nL2_1 = "Players"\nL0_1 = L0_1(L1_1, L2_1)\nreturn L0_1\n';
  await fs.writeFile(input, source);
  const result = await require('../src/decomplier-pipeline').runDecomplier(input, output, {tmpDir:dir});
  const text = await fs.readFile(output,'utf8');
  assert.equal(result.family,'PSU');
  assert.equal(result.mode,'candidate');
  assert.match(text, /game:GetService\("Players"\)/);
  assert.doesNotMatch(text, /\bL\d+_\d+\b/);
  assert.equal(await fs.readFile(input,'utf8'), source);
});

test('unsupported instruction uses a fixed safe diagnostic, not input-derived stderr', async t => {
  const {dir,input,output} = await setup(t);
  const throwing = stderr => async () => { throw Object.assign(new Error('sensitive'), {code:'ENGINE_EXIT', stderr}); };
  await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:throwing('PSU_UNSUPPORTED_INSTRUCTION\n')},locations),{code:'PSU_UNSUPPORTED_INSTRUCTION'});
  await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:throwing('PSU_UNSUPPORTED_INSTRUCTION extra input\n')},locations),{code:'PSU_FAILED'});
});

test('unsupported instruction is localized without revealing details', () => {
  const {userError} = require('../src/index');
  for (const lang of ['en','ar','rs']) {
    const message = userError({code:'PSU_UNSUPPORTED_INSTRUCTION',message:'sensitive-source'},lang);
    assert.ok(message.length > 10);
    assert.doesNotMatch(message,/sensitive-source/);
  }
});
