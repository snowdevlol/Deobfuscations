'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {parseCommand} = require('../src/commands');
const {runTool} = require('../src/tools');
const {runIronBrew2} = require('../src/ironbrew2');
const root = path.resolve(__dirname, '../..');
const fixture = path.join(root, 'IronBrew2/tests/fixtures/loop_nested_break.obfuscated.lua');
async function temporary(fn) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ironbrew2-test-'));
  try { return await fn(dir); } finally { await fs.promises.rm(dir, {recursive:true, force:true}); }
}

test('command targets standard Lua 5.1', () => {
  const parsed = parseCommand('.ib2 https://example.org/file.lua');
  assert.equal(parsed.tool.key, 'ironbrew2'); assert.equal(parsed.tool.outputExtension, '.lua');
});
test('real worker returns only the published optimized Lua source', async () => temporary(async dir => {
  const out = path.join(dir, 'out.lua'); const result = await runTool('ironbrew2', fixture, out, {tmpDir:dir});
  assert.equal(result.syntax, 'lua51');
  assert.equal(fs.readFileSync(out, 'utf8'), fs.readFileSync(path.join(root, 'IronBrew2/examples/nested_break.bot.lua'), 'utf8'));
  assert.deepEqual(fs.readdirSync(dir), ['out.lua']);
}));
test('worker reconstructs arithmetic in the newly generated IronBrew sample', async () => temporary(async dir => {
  const input = path.join(root, 'IronBrew2/examples/bot-test-new.obfuscated.lua');
  const result = await runTool('ironbrew2', input, path.join(dir, 'out.lua'), {tmpDir:dir});
  const source = fs.readFileSync(result.outputPath, 'utf8');
  assert.match(source, /local value = \(i \* 7\) \+ 3/);
  assert.match(source, /total = total \+ value/);
  assert.doesNotMatch(source, /_env|_unpack/);
  assert.match(source, /print\("round", i, value\)/);
  assert.doesNotMatch(source, /Unverified|Assumes standard|ib_slot_|ib_value_|ib_accumulator_/);
  assert.deepEqual(fs.readdirSync(dir), ['out.lua']);
}));
test('unsupported and malformed inputs are refused without artifacts', async () => temporary(async dir => {
  const out = path.join(dir, 'out.lua');
  for (const source of ['-- IronBrew 2\nreturn 1', fs.readFileSync(fixture, 'utf8').slice(0, 100)]) {
    const input = path.join(dir, 'input.lua'); fs.writeFileSync(input, source);
    await assert.rejects(runIronBrew2(input, out, {tmpDir:dir}), {code:'IRONBREW2_UNSUPPORTED'});
    for (const p of [out, out + '.raw.lua', out + '.recovery.json']) assert.equal(fs.existsSync(p), false);
  }
}));
test('worker is bounded and strips environment secrets', async () => temporary(async dir => {
  let call;
  const result = await runIronBrew2(fixture, path.join(dir,'out.lua'), {tmpDir:dir, timeoutMs:90000,
    runProcess:async (cmd,args,opts) => {call={cmd,args,opts}; return {stdout:'return 1\n'};}});
  assert.equal(call.cmd, '/usr/bin/prlimit'); assert.ok(call.args.includes('--as=536870912')); assert.equal(call.opts.timeoutMs, 30000);
  assert.equal(call.opts.env.DISCORD_TOKEN, undefined); assert.equal(call.opts.env.PYTHONPATH, undefined); assert.equal(fs.readFileSync(result.outputPath, 'utf8'), 'return 1\n');
}));
test('stale files and malformed worker responses never produce a candidate', async () => temporary(async dir => {
  const out = path.join(dir,'out.lua'); fs.writeFileSync(out, 'existing');
  await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir}), {code:'IRONBREW2_FAILED'});
  assert.equal(fs.readFileSync(out,'utf8'), 'existing'); fs.unlinkSync(out);
  await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir,runProcess:async()=>({stdout:''})}), {code:'IRONBREW2_FAILED'});
  assert.equal(fs.existsSync(out),false);
  await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir,runProcess:async()=>({stdout:'return ('})}), {code:'IRONBREW2_FAILED'});
  assert.equal(fs.existsSync(out),false);
}));
test('worker preserves explicit refusals for independent synthetic corpus cases', async () => temporary(async dir => {
  const corpus=path.join(root,'IronBrew2/tests/corpus');
  for (const id of ['00','15','27','45']) {
    const out=path.join(dir,`out-${id}.lua`);
    if(id==='00') {
      const result=await runTool('ironbrew2',path.join(corpus,`${id}.obfuscated.lua`),out,{tmpDir:dir});
      assert.doesNotMatch(fs.readFileSync(result.outputPath,'utf8'),/_unpack|_env/);
    } else {
      await assert.rejects(runTool('ironbrew2',path.join(corpus,`${id}.obfuscated.lua`),out,{tmpDir:dir}),{code:'IRONBREW2_UNSUPPORTED'});
      assert.equal(fs.existsSync(out),false);
    }
  }
}));
test('worker runs in the deployed sibling IronBrew2/Luast layout', async () => temporary(async dir => {
  const ib=path.join(dir,'IronBrew2'); const luast=path.join(dir,'Luast','deobfuscator');
  fs.mkdirSync(luast,{recursive:true});fs.mkdirSync(ib,{recursive:true});
  for (const name of ['bot_adapter.py','image.py','profile_inference.py','source_candidate.py','dispatch.py','readable_candidate.py','register_flow.py','candidate_validation.py','source_cleaner.py'])
    fs.copyFileSync(path.join(root,'IronBrew2',name),path.join(ib,name));
  fs.cpSync(path.join(root,'IronBrew2','reference'),path.join(ib,'reference'),{recursive:true});
  fs.cpSync(path.join(root,'Luast','deobfuscator','luastdeob'),path.join(luast,'luastdeob'),{recursive:true});
  const result=await runIronBrew2(fixture,path.join(dir,'out.lua'),{tmpDir:dir,paths:{ironbrewAdapter:path.join(ib,'bot_adapter.py')}});
  assert.doesNotMatch(fs.readFileSync(result.outputPath,'utf8'),/_unpack|_env/);
}));
test('timeout and output limits propagate without leaving artifacts', async () => temporary(async dir => {
  const out=path.join(dir,'out.lua');
  for (const code of ['ETIMEDOUT','OUTPUT_LIMIT']) {
    await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir,runProcess:async()=>{throw Object.assign(new Error(code),{code});}}),{code});
    assert.equal(fs.existsSync(out),false);
  }
}));
