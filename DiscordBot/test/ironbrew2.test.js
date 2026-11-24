'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {parseCommand} = require('../src/commands');
// Preserve the AXOM regression suite independently of the bot's selected engine.
const {runIronBrew2} = require('../src/ironbrew2-axom');
const runTool = (_key, input, output, options) => runIronBrew2(input, output, options);
const root = path.resolve(__dirname, '../..');
const fixture = path.join(root, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
async function temporary(fn) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ironbrew2-test-'));
  try { return await fn(dir); } finally { await fs.promises.rm(dir, {recursive:true, force:true}); }
}

test('command targets standard Lua 5.1', () => {
  const parsed = parseCommand('.ib2 https://example.org/file.lua');
  assert.equal(parsed.tool.key, 'ironbrew2'); assert.equal(parsed.tool.outputExtension, '.lua');
});
test('real AXOM worker returns a Lua candidate without sidecars', async () => temporary(async dir => {
  const out = path.join(dir, 'out.lua'); const result = await runTool('ironbrew2', fixture, out, {tmpDir:dir});
  assert.equal(result.syntax, 'lua51');
  assert.match(fs.readFileSync(out, 'utf8'), /print\("total"/);
  assert.deepEqual(fs.readdirSync(dir), ['out.lua']);
}));
test('pinned public sample produces a syntactically valid candidate without executing it',
  {skip: !process.env.IB2_PUBLIC_0391}, async () => temporary(async dir => {
    const crypto = require('node:crypto');
    const input = process.env.IB2_PUBLIC_0391;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '0391ee1b4c92e0fbe8680212a003bb66781980567f62e2e7f5aab24bf671cc78');
    const result = await runIronBrew2(input, path.join(dir, 'out.lua'), {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.deepEqual(fs.readdirSync(dir), ['out.lua']);
    // Syntax and generated-name scope checks do not establish equivalence.
  }));
test('pinned public 08f8 sample reports the unsupported capture scope without executing it',
  {skip: !process.env.IB2_PUBLIC_08F8}, async () => temporary(async dir => {
    const crypto = require('node:crypto');
    const input = process.env.IB2_PUBLIC_08F8;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '08f8c04554780afc1f2d52358ce7781aa2cb96495fa25e97f6f76d779d663ef1');
    const out = path.join(dir, 'out.lua');
    await assert.rejects(runIronBrew2(input, out, {tmpDir:dir}),
      {code:'IRONBREW2_UNSUPPORTED', reasonKey:'captured_scope'});
    assert.equal(fs.existsSync(out), false);
  }));
test('worker handles the legacy numeric-loop and constant operands', async () => temporary(async dir => {
  const input = path.join(root, 'IronBrew2/examples/bot-test-new.obfuscated.lua');
  const out = path.join(dir, 'out.lua');
  await runTool('ironbrew2', input, out, {tmpDir:dir});
  const source = fs.readFileSync(out, 'utf8');
  assert.match(source, /\* 7/);
  assert.match(source, /\+ 3/);
  assert.deepEqual(fs.readdirSync(dir), ['out.lua']);
}));
test('worker accepts trusted branch-spanning captured-cell fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/capture');
  for (const name of ['branch', 'stress00', 'stress03', 'stress07', 'stress13', 'stress19', 'recursion', 'recursion_nested', 'recursion_reassign']) {
    const output = path.join(dir, `${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.ok(fs.readFileSync(output, 'utf8').length > 0);
  }
}));
test('worker statically accepts supported Edited version fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/edited');
  for (const name of ['branch', 'while_guard', 'loop', 'comparisons', 'nan2', 'closure', 'vararg']) {
    const output = path.join(dir, `${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.ok(fs.readFileSync(output, 'utf8').length > 0);
  }
}));
test('worker accepts trusted Edited generic-for examples', async () => temporary(async dir => {
  const inputs = [path.join(root, 'IronBrew2/examples/edited-large-obfuscated.lua'),
    ...[0, 1, 2].map(i => path.join(root, `IronBrew2/tests/fixtures/edited_tfor/iterator-${i}.obfuscated.lua`))];
  for (const [i, input] of inputs.entries()) {
    const output = path.join(dir, `edited-tfor-${i}.lua`);
    const result = await runIronBrew2(input, output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.match(fs.readFileSync(output, 'utf8'), /if not .* then break end/);
  }
}));
test('worker accepts open results before a disjoint later loop', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/open_before_later_loop');
  for (const generator of ['legacy', 'edited']) {
    const output = path.join(dir, `open-before-loop-${generator}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${generator}-0.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
}));
test('worker accepts verified open results after a completed loop', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/open_after_loop');
  for (const generator of ['legacy', 'edited']) {
    const output = path.join(dir, `open-after-${generator}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `shared-${generator}-0.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
}));
test('worker accepts trusted Edited open results before capture', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/edited_precapture');
  for (const name of ['single', 'zero', 'nil']) {
    const output = path.join(dir, `precapture-${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}-0.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.ok(fs.readFileSync(output, 'utf8').length > 0);
  }
}));
test('worker accepts verified loop detached capture fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/loop_detached');
  for (const [kind, i] of ['open', 'generic', 'literal'].flatMap(k => [0, 1, 2, 3].map(n => [k, n]))) {
    const output = path.join(dir, `loop-detached-${kind}-${i}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${kind}-${i}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
}));
test('worker accepts verified branch-join close fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/branch_close');
  for (const generator of ['legacy', 'edited']) {
    const output = path.join(dir, `branch-close-${generator}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `shared-${generator}-0.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
}));
test('worker accepts straight-line captured-close reuse fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/close_reuse_linear');
  const cases = ['shared-legacy-0', 'shared-edited-0', 'multiple-edited-0'];
  for (const name of cases) {
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`),
      path.join(dir, `${name}.lua`), {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
}));
test('worker accepts verified Edited method tail calls', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/edited_method_tail');
  for (const name of ['method_tail-0', 'method_meta-0']) {
    const output = path.join(dir, `${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.match(fs.readFileSync(output, 'utf8'), /__ib2_tail_receiver/);
  }
}));
test('worker accepts trusted Edited tail-call fixtures', async () => temporary(async dir => {
  for (const [kind, i] of ['fixed', 'open'].flatMap(k => [0, 1, 2, 3].map(n => [k, n]))) {
    const input = path.join(root, `IronBrew2/tests/fixtures/edited_tail/${kind}-${i}.obfuscated.lua`);
    const output = path.join(dir, `edited-tail-${kind}-${i}.lua`);
    const result = await runIronBrew2(input, output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.match(fs.readFileSync(output, 'utf8'), /__ib2_tail_args/);
  }
}));
test('worker accepts trusted Edited multi-result call fixtures', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/edited_calls');
  for (const name of ['case00_0', 'case01_1', 'case03_2', 'case05_0', 'case09_2', 'case12_0']) {
    const output = path.join(dir, `${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.ok(fs.readFileSync(output, 'utf8').length > 0);
  }
}));
test('worker handles verified Edited open SetList and rejects unsafe table reconstruction', async () => temporary(async dir => {
  const fixtures = path.join(root, 'IronBrew2/tests/fixtures/edited_setlist_matrix');
  for (const name of ['case00_0', 'case01_1', 'case05_0', 'case06_1', 'case07_0', 'case10_2', 'case14_0']) {
    const output = path.join(dir, `${name}.lua`);
    const result = await runIronBrew2(path.join(fixtures, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
    assert.match(fs.readFileSync(output, 'utf8'), /local __ib2_select/);
  }
  const wide = path.join(root, 'IronBrew2/tests/fixtures/edited_tablewide');
  for (const name of ['case00_0', 'case03_1', 'case05_0', 'case07_0', 'case09_2', 'case13_0', 'case16_0', 'case17_0']) {
    const output = path.join(dir, `wide-${name}.lua`);
    const result = await runIronBrew2(path.join(wide, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
  const keyed = path.join(root, 'IronBrew2/tests/fixtures/edited_keyed');
  for (const name of ['case00_0', 'case04_1', 'case05_0', 'case07_2']) {
    const output = path.join(dir, `keyed-${name}.lua`);
    const result = await runIronBrew2(path.join(keyed, `${name}.obfuscated.lua`), output, {tmpDir:dir});
    assert.equal(result.syntax, 'lua51');
  }
  const close = path.join(root, 'IronBrew2/tests/fixtures/edited_terminal_close');
  const closeOut = path.join(dir, 'close.lua');
  await runIronBrew2(path.join(close, 'case00_0.obfuscated.lua'), closeOut, {tmpDir:dir});
  await runIronBrew2(path.join(close, 'case04_0.obfuscated.lua'), path.join(dir, 'close-case04.lua'), {tmpDir:dir});
  for (const name of ['case06_0']) {
    const output = path.join(dir, `close-${name}.lua`);
    await assert.rejects(runIronBrew2(path.join(close, `${name}.obfuscated.lua`), output, {tmpDir:dir}),
                         {code:'IRONBREW2_UNSUPPORTED'});
    assert.equal(fs.existsSync(output), false);
  }
  // The VM's never-written slot is nil, not a generated global name.
  const sparse = path.join(root, 'IronBrew2/tests/fixtures/edited_setlist/sparse.obfuscated.lua');
  const output = path.join(dir, 'sparse.lua');
  const result = await runIronBrew2(sparse, output, {tmpDir:dir});
  assert.equal(result.syntax, 'lua51');
  assert.match(fs.readFileSync(output, 'utf8'), /return nil, 2/);
}));
test('unsupported and malformed inputs are refused without artifacts', async () => temporary(async dir => {
  const out = path.join(dir, 'out.lua');
  for (const source of ['-- IronBrew 2\nreturn 1', fs.readFileSync(fixture, 'utf8').slice(0, 100)]) {
    const input = path.join(dir, 'input.lua'); fs.writeFileSync(input, source);
    await assert.rejects(runIronBrew2(input, out, {tmpDir:dir}), {code:'IRONBREW2_UNSUPPORTED'});
    for (const p of [out, out + '.raw.lua', out + '.recovery.json']) assert.equal(fs.existsSync(p), false);
  }
}));
test('worker exposes only a fixed captured-scope diagnostic, not arbitrary stderr', async () => temporary(async dir => {
  const out = path.join(dir, 'out.lua');
  const worker = stderr => async () => { throw Object.assign(new Error('worker'), {code:'ENGINE_EXIT', exitCode:2, stderr}); };
  await assert.rejects(runIronBrew2(fixture, out, {tmpDir:dir, runProcess:worker(
    'progress\nUnsupported or invalid IronBrew candidate: captured register crosses reconstructed branch scope\n')}),
    {code:'IRONBREW2_UNSUPPORTED', reasonKey:'captured_scope'});
  await assert.rejects(runIronBrew2(fixture, out, {tmpDir:dir, runProcess:worker(
    'Unsupported or invalid IronBrew candidate: captured register crosses reconstructed branch scope SECRET\n')}),
    error => error.code === 'IRONBREW2_UNSUPPORTED' && error.reasonKey === undefined && !error.message.includes('SECRET'));
  assert.equal(fs.existsSync(out), false);
  const {userError} = require('../src/index');
  assert.match(userError({code:'IRONBREW2_UNSUPPORTED', reasonKey:'captured_scope'}, 'en'), /captured-variable scope/);
  assert.doesNotMatch(userError({code:'IRONBREW2_UNSUPPORTED', reasonKey:'SECRET'}, 'en'), /SECRET/);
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
  for (const name of ['v4', '_v4', 'p1', '_p1', 'i_4', 'k_3', 'v_2']) {
    await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir,runProcess:async()=>({stdout:`print(${name})`})}), {code:'IRONBREW2_FAILED'});
    assert.equal(fs.existsSync(out),false);
  }
}));
test('worker supports formerly rejected independent synthetic corpus cases', async () => temporary(async dir => {
  const corpus=path.join(root,'IronBrew2/tests/corpus');
  for (const id of ['00','15','27','45']) {
    const out=path.join(dir,`out-${id}.lua`);
    const result=await runTool('ironbrew2',path.join(corpus,`${id}.obfuscated.lua`),out,{tmpDir:dir});
    assert.ok(fs.readFileSync(result.outputPath,'utf8').length > 0);
  }
}));
test('worker runs in the deployed sibling IronBrew2/Luast layout', async () => temporary(async dir => {
  const ib=path.join(dir,'IronBrew2');
  fs.mkdirSync(ib,{recursive:true});
  fs.copyFileSync(path.join(root,'IronBrew2','bot_adapter.py'),path.join(ib,'bot_adapter.py'));
  fs.cpSync(path.join(root,'IronBrew2','vendor'),path.join(ib,'vendor'),{recursive:true});
  const result=await runIronBrew2(fixture,path.join(dir,'out.lua'),{tmpDir:dir,paths:{ironbrewAdapter:path.join(ib,'bot_adapter.py')}});
  assert.match(fs.readFileSync(result.outputPath,'utf8'), /print\("total"/);
}));
test('timeout and output limits propagate without leaving artifacts', async () => temporary(async dir => {
  const out=path.join(dir,'out.lua');
  for (const code of ['ETIMEDOUT','OUTPUT_LIMIT']) {
    await assert.rejects(runIronBrew2(fixture,out,{tmpDir:dir,runProcess:async()=>{throw Object.assign(new Error(code),{code});}}),{code});
    assert.equal(fs.existsSync(out),false);
  }
}));
