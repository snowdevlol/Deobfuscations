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
    assert.deepEqual(opts.readOnlyPaths, [path.join(__dirname, '../src/psu-limits.py'), locations.unluacJar]);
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
  assert.doesNotMatch(await fs.readFile(output,'utf8'), /PSU READING CANDIDATE/);
});
test('invalid, empty and oversized outputs are rejected; no stale result', async t => {
  const {dir,input,output} = await setup(t);
  for (const content of ['', 'if )', 'x'.repeat(600000), Buffer.from([0])]) {
    await fs.writeFile(output,'stale');
    await assert.rejects(runPsu(input, output, {tmpDir:dir, runProcess:stub(content), decompile:plugin}, locations), err => ['PSU_RAW_EMPTY','PSU_RAW_BINARY','PSU_RAW_SYNTAX','OUTPUT_LIMIT'].includes(err.code));
    await assert.rejects(fs.stat(output), {code:'ENOENT'});
  }
});
test('errors and timeouts are propagated without attaching stale outputs', async t => {
  const {dir,input,output} = await setup(t);
  for (const code of ['ETIMEDOUT','OUTPUT_LIMIT','ENGINE_EXIT']) {
    await fs.writeFile(output,'stale');
    await assert.rejects(runPsu(input, output, {tmpDir:dir, runProcess:async()=>{throw Object.assign(new Error('x'),{code});}}, locations), {code:code === 'ENGINE_EXIT' ? 'PSU_STAGE_ENGINE' : code});
    await assert.rejects(fs.stat(output), {code:'ENOENT'});
  }
});
test('real bubblewrap exposes PSU helper and jar to the job', async t => {
  const {sandboxPlan} = require('../src/sandbox');
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  const {runProcess} = require('../src/process-runner');
  const {dir,input,output} = await setup(t);
  let mode;
  await runPsu(input, output, {tmpDir:dir, runProcess:async (_cmd,args,opts) => {
    const program = 'import pathlib,sys; [pathlib.Path(p).read_bytes() for p in sys.argv[1:3]]; pathlib.Path(sys.argv[3]).write_text("return 1\\n")';
    const result = await runProcess('python3', ['-c', program, ...opts.readOnlyPaths, args.at(-2)], opts);
    mode = result.sandbox;
    return result;
  }, decompile:async (_input, dest) => {
    await fs.writeFile(dest, 'return 1\n');
    return {family:'PSU', mode:'candidate', syntax:'lua51'};
  }}, locations);
  assert.equal(mode, 'bwrap');
  assert.ok((await fs.readFile(output,'utf8')).includes('return 1'));
});
test('real engine rejects a non-PSU input without running Lua', async t => {
  const {dir,input,output} = await setup(t);
  await assert.rejects(runPsu(input, output, {tmpDir:dir,timeoutMs:15000}, locations), {code:'PSU_STAGE_ENGINE'});
  await fs.writeFile(input, 'local a = "PSU|not-a-payload"\n');
  await assert.rejects(runPsu(input, output, {tmpDir:dir,timeoutMs:15000}, locations), {code:'PSU_STAGE_WRAPPER'});
});
test('marked raw output is accepted by the Decomplier pipeline', async t => {
  const {dir,input,output} = await setup(t);
  await fs.writeFile(input, marker + 'local x = print\nx("synthetic")\n');
  const {runDecomplier} = require('../src/decomplier-pipeline');
  const result = await runDecomplier(input, output, {tmpDir:dir});
  assert.equal(result.family, 'PSU');
  assert.equal(result.mode, 'candidate');
  assert.doesNotMatch(await fs.readFile(output,'utf8'), /PSU READING CANDIDATE/);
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

test('PSU plugin uses the standalone reading aid when it accepts a synthetic reconstruction', async t => {
  const {dir,input,output} = await setup(t);
  await fs.writeFile(input, marker + 'local L0_1, L1_1\nL0_1=game\nL1_1=L0_1\nL0_1=L0_1.GetService\nL0_1=L0_1(L1_1,"Players")\nreturn L0_1\n');
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  assert.doesNotMatch(await fs.readFile(output,'utf8'),/-- reading aid, equivalence not proven/);
  assert.match(await fs.readFile(output,'utf8'),/game:GetService\("Players"\)/);
});

test('PSU plugin falls back to the existing cleaner for unsupported new-tool syntax', async t => {
  const {dir,input,output} = await setup(t);
  await fs.writeFile(input, marker + 'return (f())\n');
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/PSU READING CANDIDATE/);
  assert.doesNotMatch(text,/-- reading aid, equivalence not proven/);
});
test('PSU plugin reconstructs proven callback method calls without inventing missing arguments', async t => {
  const {dir,input,output} = await setup(t);
  const source='local function one(A0_2)\nlocal L1_2,L2_2,L3_2\nL1_2=game.Players.LocalPlayer.Character\nL2_2=L1_2\nL1_2=L1_2.WaitForChild\nL1_2=L1_2(L2_2,L3_2)\nL1_2.WalkSpeed=A0_2\nend\nlocal function two(A0_2) return A0_2 end\nreturn one,two\n';
  await fs.writeFile(input,marker+source);
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/-- reading aid, equivalence not proven/);
  assert.match(text,/:WaitForChild\(unresolved_1\)/);
  assert.match(text,/function one\(walkSpeed\)/);
  assert.doesNotMatch(text,/Humanoid/);
});
test('PSU plugin simplifies an adjacent v12 global call while retaining an unknown argument', async t => {
  const {dir,input,output} = await setup(t);
  const source='local v12,v13,v14,v15\nv13=game\nv15=callback\nv12=hookmetamethod\nv12=v12(v13,v14,v15)\nreturn v12\n';
  await fs.writeFile(input,marker+source);
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/-- reading aid, equivalence not proven/);
  assert.match(text,/v12 = hookmetamethod\(v13, unresolved_1, v15\)/);
  assert.doesNotMatch(text,/__index/);
});
test('PSU plugin marks definitely nil callback registers without fabricating calls', async t => {
  const {dir,input,output} = await setup(t);
  const source='function callback(key)\nlocal L3_2,L4_2\nif key=="WalkSpeed" then return L3_2 end\nL3_2=tonumber\nL4_2=gravity\ndo return L3_2,L4_2 end\nreturn L3_2,L4_2\nend\n';
  await fs.writeFile(input,marker+source);
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/-- unresolved:/);
  assert.match(text,/return unresolved_1/);
  assert.match(text,/tonumber/);
  assert.doesNotMatch(text,/tonumber\(gravity\)/);
});
test('PSU plugin handles invariant nil in while loops without guessing mixed-iteration arguments', async t => {
  const {dir,input,output}=await setup(t);
  const source='function cb() local L0_2,L1_2,L2_2,L3_2,L4_2,L5_2 while flag do L0_2=game L1_2=L0_2 L0_2=L0_2.GetService L0_2=L0_2(L1_2,L2_2) print(L5_2,L2_2) L2_2=1 for L3_2 in iter() do L4_2=2 end end end\n';
  await fs.writeFile(input,marker+source);
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/-- unresolved:/);
  assert.match(text,/:GetService\((?:L2_2|v\d+)\)/);
  assert.match(text,/print\(unresolved_1, (?:L2_2|v\d+)\)/);
  assert.doesNotMatch(text,/GetService\("/);
});
test('PSU plugin exposes an explicit constant argument without guessing unknowns', async t => {
  const {dir,input,output}=await setup(t);
  const source='function cb() local L0_2,L1_2,L2_2 L0_2="Players" L1_2=game L1_2=game:GetService(L0_2) print(L2_2) return L1_2 end\n';
  await fs.writeFile(input,marker+source);
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.match(text,/GetService\("Players"\)/);
  assert.match(text,/print\(unresolved_1\)/);
  assert.doesNotMatch(text,/Humanoid/);
});
test('PSU candidate contains source only, without tool-generated banners', async t => {
  const {dir,input,output}=await setup(t);
  await fs.writeFile(input,marker+'local L0_1=game:GetService("Players")\nreturn L0_1\n');
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/PSU READING CANDIDATE|reading aid, equivalence not proven|-- assumptions:|-- unresolved:/);
  assert.match(text,/GetService\("Players"\)/);
});
test('PSU fallback removes its marker but preserves source comments and literal text', async t => {
  const {dir,input,output}=await setup(t);
  await fs.writeFile(input,marker+'-- original comment\nlocal s="PSU READING CANDIDATE"\nreturn (f())\n');
  const result=await require('../src/decomplier-pipeline').runDecomplier(input,output,{tmpDir:dir});
  assert.equal(result.family,'PSU');
  const text=await fs.readFile(output,'utf8');
  assert.doesNotMatch(text,/^-- PSU /m);
  assert.match(text,/-- original comment/); assert.match(text,/"PSU READING CANDIDATE"/);
});
test('PSU preserves original comments even when the reader supports the code', async t => {
  const {dir,input,output}=await setup(t);
  const raw='-- original header\nlocal x = 1 -- inline comment\nreturn x\n-- original end\n';
  let formatterCalled=false;
  await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),decompile:plugin,formatSource:async()=>{formatterCalled=true; throw new Error('must not format');}},locations);
  assert.equal(await fs.readFile(output,'utf8'),raw);
  assert.equal(formatterCalled,false);
});
test('PSU reader restores explicit field calls and names a unique callback parameter', async t => {
  const {dir,input,output}=await setup(t);
  const raw='local function cb(A0_2)\nlocal L0_2,L1_2\nL0_2=math.floor\nL0_2=L0_2(L1_2)\nobject.WalkSpeed=A0_2\nreturn L0_2\nend\nreturn cb\n';
  await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),decompile:plugin,formatSource:async source=>({source,syntax:'lua51'})},locations);
  const text=await fs.readFile(output,'utf8');
  assert.match(text,/function cb\(walkSpeed\)/);
  assert.match(text,/math\.floor\(unresolved_1\)/);
  assert.match(text,/object\.WalkSpeed = walkSpeed/);
  assert.doesNotMatch(text,/^--/m);
});
test('Arena Cleaner analyzes a synthetic PSU candidate, writes its source and returns only summary', async t => {
  const {dir,input,output}=await setup(t);
  const source='local v1=game.Players\nlocal unresolved_1\nreturn v1.LocalPlayer, unresolved_1\n';
  const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile:async (_input,out)=>{await fs.writeFile(out,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};},formatSource:async source=>({source,syntax:'lua51'})},locations);
  assert.deepEqual(result.arenaCleaner,{status:'applied',changes:1,renamed:1,unresolved:2,confidence:'PARTIAL',emptyTableEliminated:false,nilLoopBounds:0});
  assert.match(await fs.readFile(output,'utf8'),/local players=game\.Players/);
});
test('PSU retains the previously validated candidate if Arena Cleaner fails or returns invalid output', async t => {
  const {dir,input,output}=await setup(t), source='local v1=game.Players\nreturn v1\n';
  for(const cleanPsuSource of [async()=>{throw new Error('private input');},async()=>({ok:true,code:'not valid (',summary:{changes:2,renamed:2,unresolved:0,confidence:'UNVERIFIED'}})]) {
    const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile:async (_i,out)=>{await fs.writeFile(out,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};},formatSource:async source=>({source,syntax:'lua51'}),cleanPsuSource},locations);
    assert.equal(result.arenaCleaner.status,'unavailable');assert.equal(await fs.readFile(output,'utf8'),source);
  }
});
test('real Arena worker names reused window and lookup registers in a reconstructed PSU-style candidate',async t=>{
  const {dir,input,output}=await setup(t);
  const source=`local v2, v3, v4, v5, v6, v7, L7_1, v12, v14, v15
v3 = { [1] = v4, [2] = v5, [3] = v6 }
v6 = v2
for L7_1 = v5, v6, v7 do print(L7_1) end
v6 = v5.CreateWindow(v7, L7_1)
v14 = { text = "WalkSpeed", min = 1, max = 1000 }
function v15(walkSpeed)
  local unresolved_7
  local L1_2, L2_2, L3_2
  L1_2 = game
  L1_2 = L1_2.Players
  L1_2 = L1_2.LocalPlayer
  L1_2 = L1_2.Character
  L1_2 = L1_2:WaitForChild(unresolved_7)
  L1_2.WalkSpeed = walkSpeed
end
v14.callback = v15
v12 = v6.AddSlider
v12(v6, v14)
v14 = { text = "JumpPower", min = 1, max = 1000 }
function v15(jumpPower)
  local unresolved_8
  local L1_2, L2_2, L3_2
  L1_2 = game
  L1_2 = L1_2.Players
  L1_2 = L1_2.LocalPlayer
  L1_2 = L1_2.Character
  L1_2 = L1_2:WaitForChild(unresolved_8)
  L1_2.JumpPower = jumpPower
end
v14.callback = v15
v12(v6, v14)
return`;
  const decompile=async(_input,target)=>{await fs.writeFile(target,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};};
  const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile,formatSource:async text=>({source:text,syntax:'lua51'})},locations);
  const text=await fs.readFile(output,'utf8');
  assert.equal(result.arenaCleaner.status,'applied');assert.equal(result.arenaCleaner.confidence,'PARTIAL');assert.ok(result.arenaCleaner.renamed>=4);
  assert.match(text,/windowRegister = v5\.CreateWindow\(v7, L7_1\)/);
  assert.match(text,/walkSpeedTarget = game\.Players\.LocalPlayer\.Character:WaitForChild\(unresolved_7\)/);
  assert.match(text,/walkSpeedTarget.WalkSpeed = walkSpeed/);assert.match(text,/jumpPowerTarget.JumpPower = jumpPower/);
  assert.match(text,/optionsRegister.callback = callbackRegister/);assert.match(text,/function callbackRegister\(walkSpeed\)/);assert.doesNotMatch(text,/"Humanoid"|GetService/);
  assert.doesNotMatch(text,/^--/m);
});
test('real Arena worker compacts only nil-in-source table entries and reconstructs adjacent v12 lookup',async t=>{
 const {dir,input,output}=await setup(t);
 const entries=Array.from({length:201},(_,i)=>`[${i+1}]=v${4+i%3}`).join(',');
 const source=`local v1,v4,v5,v6,v12,v13,v14,values
function v1() local unresolved_1 return unresolved_1 end
values={${entries}}
for v4=1,2 do
  v12=math
  v12=v12.random
  v14=#values
  v12=v12(v13,v14)
  v12=values[v12]
end
return v12`;
 const decompile=async(_input,target)=>{await fs.writeFile(target,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};};
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile,formatSource:async text=>({source:text,syntax:'lua51'})},locations);
 const text=await fs.readFile(output,'utf8');
 assert.equal(result.arenaCleaner.status,'applied');assert.equal(result.arenaCleaner.confidence,'PARTIAL');assert.ok(result.arenaCleaner.changes>=202);assert.equal(result.arenaCleaner.emptyTableEliminated,true);
 assert.doesNotMatch(text,/values/);assert.match(text,/v12=math\.random/);assert.match(text,/v12=v12\(v13,v14\)/);assert.match(text,/v12=nil/);
 assert.match(text,/unresolved_1/);assert.doesNotMatch(text,/\[201\]=/);
});
test('real Arena worker reports nil numeric loop bounds in a synthetic partial PSU candidate',async t=>{
 const {dir,input,output}=await setup(t);
 const source='local v2,v4,v5,windowRegister,v7\nv4={}\nwindowRegister=v2\nfor L7_1=v5,windowRegister,v7 do print(L7_1) end';
 const decompile=async(_i,out)=>{await fs.writeFile(out,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};};
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile,formatSource:async source=>({source,syntax:'lua51'})},locations);
 assert.equal(result.arenaCleaner.status,'applied');assert.equal(result.arenaCleaner.nilLoopBounds,3);
});
test('real Arena worker recovers a proven method receiver and improves the result register name',async t=>{
 const {dir,input,output}=await setup(t);
 const source='local v12,v13\nv12=game\nv13=v12\nv12=v12.GetService\nv12=v12(v13,"Players")\nreturn v12';
 const decompile=async(_i,out)=>{await fs.writeFile(out,source);return {family:'PSU',mode:'candidate',syntax:'lua51'};};
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(source),decompile,formatSource:async source=>({source,syntax:'lua51'})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.arenaCleaner.status,'applied');assert.equal(result.arenaCleaner.confidence,'UNVERIFIED');
 assert.match(text,/players=game:GetService\("Players"\)/);assert.match(text,/return players/);assert.doesNotMatch(text,/v12|v13/);
});

test('PSU stage errors allow only fixed engine codes and never leak stderr', async t => {
  const {dir,input,output}=await setup(t);
  for (const [stderr,expected] of [['PSU_STAGE_WRAPPER\n','PSU_STAGE_WRAPPER'],['PSU_STAGE_CHUNK\n','PSU_STAGE_CHUNK'],['PSU_STAGE_WRAPPER\nsecret source','PSU_STAGE_ENGINE'],['secret source','PSU_STAGE_ENGINE']]) {
    await fs.writeFile(output,'stale');
    const runProcess=async()=>{throw Object.assign(new Error('private'),{code:'ENGINE_EXIT',stderr});};
    await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess},locations),err=>err.code===expected && !err.message.includes('secret'));
    await assert.rejects(fs.stat(output),{code:'ENOENT'});
  }
});


test('PSU retains syntax-validated raw source when the optional plugin fails', async t => {
  const {dir,input,output} = await setup(t);
  const raw='-- source comment\nlocal x = print\nx("hello")\nreturn (f())\n';
  const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),
    decompile:async (_i,out)=>{await fs.writeFile(out,'partial stale output');throw new Error('private source');},
    formatSource:async()=>assert.fail('fallback must preserve raw source'),
    cleanPsuSource:async()=>assert.fail('fallback must preserve raw source')},locations);
  assert.equal(result.cleanupFallback,true);
  assert.equal(await fs.readFile(output,'utf8'),raw);
  assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),marker+raw);
});
test('invalid raw Lua never becomes a fallback candidate', async t => {
  const {dir,input,output}=await setup(t);
  for (const [raw,code] of [['if )','PSU_RAW_SYNTAX'], ['-- comments only','PSU_RAW_EMPTY'], [Buffer.from([0xff]),'PSU_RAW_ENCODING']]) {
    await fs.writeFile(output,'stale');
    await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),
      decompile:async()=>assert.fail('invalid raw Lua must not reach plugin')},locations),{code});
    await assert.rejects(fs.stat(output),{code:'ENOENT'});
  }
});
test('cleanup timeout or output limit is not masked by fallback', async t => {
  const {dir,input,output}=await setup(t);
  for(const code of ['ETIMEDOUT','OUTPUT_LIMIT']) {
    await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:stub('return 1\n'),
      decompile:async()=>{throw Object.assign(new Error('private'),{code});}},locations),{code});
    await assert.rejects(fs.stat(output),{code:'ENOENT'});
  }
});

test('PSU cleaner removes multiple proven empty tables while retaining live tables and calls',async t=>{
 const {dir,input,output}=await setup(t);
 const raw='local first={}\nlocal second={}\nlocal data={23}\nprint(#first,second[1],data[1])\nreturn data\n';
 const decompile=async(_input,out)=>{await fs.writeFile(out,raw);return {family:'PSU',mode:'candidate',syntax:'lua51'};};
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),decompile,formatSource:async source=>({source,syntax:'lua51'})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.arenaCleaner.status,'applied');
 assert.doesNotMatch(text,/first|second/);assert.match(text,/data=\{23\}/);assert.match(text,/print\(0,nil,data\[1\]\)/);assert.match(text,/return data/);
});


test('Lua 5.2 goto reconstruction is returned unchanged instead of rejected or mislabeled', async t => {
  const {dir,input,output}=await setup(t);
  const raw='-- original source comment\nlocal v=0\n::again::\nv=v+1\nif v<3 then goto again end\nreturn v\n';
  const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),
    decompile:async()=>assert.fail('Lua 5.1 plugin must not handle goto'),
    formatSource:async()=>assert.fail('must preserve raw source'),
    cleanPsuSource:async()=>assert.fail('Lua 5.1 cleaner must not handle goto')},locations);
  assert.equal(result.syntax,'lua52');assert.equal(result.lua52Fallback,true);assert.equal(result.arenaCleaner.status,'unavailable');
  assert.equal(await fs.readFile(output,'utf8'),raw);assert.equal(result.psuRawCandidate,undefined);
  await assert.rejects(fs.stat(output+'.raw.lua'),{code:'ENOENT'});
});
test('unsafe goto, malformed source and binary data remain errors with no output',async t=>{
 const {dir,input,output}=await setup(t);
 const cases=[['goto missing\nreturn 1\n','PSU_RAW_GOTO_SCOPE'],['goto target\nlocal x=1\n::target::\nreturn x\n','PSU_RAW_GOTO_SCOPE'],
   ['goto x\n::x::\nthis is not lua','PSU_RAW_SYNTAX'],[Buffer.from([0]),'PSU_RAW_BINARY'],[Buffer.from([0xff]),'PSU_RAW_ENCODING']];
 for(const [raw,code] of cases){
  await fs.writeFile(output,'stale');
  await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),decompile:async()=>assert.fail('invalid source must not reach plugin')},locations),{code});
  await assert.rejects(fs.stat(output),{code:'ENOENT'});
 }
});
test('missing raw file is reported without exposing process data',async t=>{
 const {dir,input,output}=await setup(t);
 await assert.rejects(runPsu(input,output,{tmpDir:dir,runProcess:async()=>({stdout:'secret input',stderr:''})},locations),
  error=>error.code==='PSU_RAW_MISSING'&&!error.message.includes('secret'));
 await assert.rejects(fs.stat(output),{code:'ENOENT'});
});

test('Lua 5.2 literal reading pass preserves raw and falls back on worker failure',async t=>{
 const {dir,input,output}=await setup(t);
 const raw='local t,r,x\nt={}\nr="hello"\nt[1]=r\nx=t[1]\n::done::\nreturn x\n';
 const r=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw)},locations);
 assert.equal(r.syntax,'lua51');assert.ok(r.lua52Changes>=1);
 const improved=await fs.readFile(output,'utf8');assert.match(improved,/x="hello"/);assert.doesNotMatch(improved,/t\[1\]|r="hello"/);
 assert.equal(await fs.readFile(r.psuRawCandidate.outputPath,'utf8'),raw);
 const fallback=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),cleanPsuLua52:async()=>{throw Error('private');}},locations);
 assert.equal(fallback.lua52Fallback,true);assert.equal(await fs.readFile(fallback.psuRawCandidate.outputPath,'utf8'),raw);
 assert.doesNotMatch(await fs.readFile(output,'utf8'),/::done::/);
});
test('Lua 5.2 cleanup rejects invalid or oversized candidate',async t=>{
 const {dir,input,output}=await setup(t);const raw='goto x\n::x::\nreturn 1\n';
 for(const code of ['goto x\nlocal a\n::x::\nreturn a','x'.repeat(600000)]){
  const r=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),cleanPsuLua52:async()=>({ok:true,code,summary:{changes:1}})},locations);
  assert.equal(r.lua52Fallback,true);assert.equal(await fs.readFile(r.psuRawCandidate.outputPath,'utf8'),raw);
  assert.doesNotMatch(await fs.readFile(output,'utf8'),/goto|::/);
 }
});
test('Lua 5.2 PSU pipeline reconstructs a reused method register into the property assignment',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1,L1_1,L2_1,L3_1
 L0_1={}
 L1_1=game
 L1_1=L1_1.Players
 L1_1=L1_1.LocalPlayer
 L2_1=L1_1
 L1_1=L1_1.WaitForChild
 L3_1="PlayerGui"
 L1_1=L1_1(L2_1,L3_1)
 L0_1.Parent=L1_1
 L1_1=0
 L2_1=0
 ::done:: return L0_1,L1_1,L2_1`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');
 assert.equal(result.syntax,'lua51');assert.match(text,/\.Parent=game\.Players\.LocalPlayer:WaitForChild\(\s*"PlayerGui"\)/);
 assert.doesNotMatch(text,/\bL\d+_\d+\b/);assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),raw);
});
test('Lua 5.2 PSU pipeline splits reused Instance registers and inlines numeric call arguments',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1,L1_1,L2_1
 L0_1="old"
 print(L0_1)
 L0_1=Instance
 L0_1=L0_1.new
 L1_1="Frame"
 L0_1=L0_1(L1_1)
 L1_1=Color3.fromRGB
 L2_1=225
 L1_1=L1_1(L2_1)
 L0_1.Color=L1_1
 L1_1=0
 L2_1=0
 local function read() ::done:: return L0_1 end
 return read()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.match(text,/local frame\s*=\s*Instance\.new\("Frame"\)/);
 assert.match(text,/frame\.Color\s*=\s*Color3\.fromRGB\(225\)/);
 assert.match(text,/return frame/);assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),raw);
});
test('Lua 5.2 PSU pipeline recovers a local player role and direct property',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1,L1_1
 local function untouched() ::done:: return 1 end
 L0_1=5
 print(L0_1)
 L0_1=game:GetService("Players")
 L0_1=L0_1.LocalPlayer
 L1_1=L0_1.Character
 return L1_1,untouched()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.match(text,/local localPlayer=game:GetService\("Players"\)\.LocalPlayer/);
 assert.match(text,/local character=localPlayer\.Character/);assert.doesNotMatch(text,/::done::/);
});
test('Lua 5.2 PSU pipeline inlines event callback registers without losing the callback',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1,L1_1,L2_1
 local event={}
 local function untouched() ::done:: return 1 end
 L0_1=event
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1(key) print(key) end
 L0_1(L1_1,L2_1)
 L0_1=0
 L1_1=0
 L2_1=0
 return untouched()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');assert.match(text,/event:Connect\(function\(key\) print\(key\) end\)/);
 assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),raw);
});
test('Lua 5.2 PSU pipeline removes branch-local vector and receiver temporaries',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1,L1_1,L2_1,L3_1,L4_1
 local mouse={KeyDown={}}
 local function marker() ::done:: return 1 end
 L4_1={}
 L4_1.Ex1=part
 mouse.KeyDown:Connect(function(A0_2)
  if A0_2=='q' then
   L0_1=L4_1.Ex1
   L1_1=Vector3.new
   L2_1=0
   L3_1=-1.5
   L1_1=L1_1(L2_1,L3_1,1)
   L0_1.Position=L1_1
  end
 end)
 return marker()`;
 // Captured registers remain when an outer local can be observed by callbacks.
 // A second local-only callback case must simplify completely.
 const localRaw=raw.replace('function(A0_2)\n  if','function(A0_2)\n  local L0_1,L1_1,L2_1,L3_1\n  if');
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(localRaw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.match(text,/local ex1Entries=\{\}/);assert.match(text,/function\(key\)/);
 assert.match(text,/ex1Entries\.Ex1\.Position=Vector3\.new\(0,-1\.5,1\)/);
});
test('PSU cleanup keeps dynamic pool stores but inserts known strings and folds a safe index call',async t=>{
 const {dir,input,output}=await setup(t);
 const inputCode=`local L0_1,L1_1,L2_1,L3_1
 local function marker() ::done:: return 1 end
 L0_1={}
 L1_1='alpha'
 L2_1='beta'
 L0_1[1]=L1_1
 L0_1[2]=L2_1
 L1_1='after'
 L2_1='last'
 L3_1=choose()
 L3_1=L0_1[L3_1]
 return L3_1,L1_1,L2_1,marker()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(inputCode),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.match(text,/\[1\]='alpha'/);assert.match(text,/\[2\]='beta'/);assert.match(text,/\[choose\(\)\]/);
 assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),inputCode);
});
test('PSU cleanup recovers constructor roles after folding string arguments',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local function marker() ::done:: return 1 end
 local function create(parent)
  local L0_1,L1_1
  L0_1=Instance
  L0_1=L0_1.new
  L1_1='Attachment'
  L0_1=L0_1(L1_1,parent)
  L0_1.Position=Vector3.new(0,0,0)
  return L0_1
 end
 return create,marker()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.match(text,/local attachment=Instance\.new\('Attachment',parent\)/);assert.match(text,/attachment\.Position=Vector3\.new\(0,0,0\)/);
 assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),raw);
});
test('PSU cleanup keeps the old binding for an initializer closure',async t=>{
 const {dir,input,output}=await setup(t);
 const raw=`local L0_1
 local saved
 local function factory(cb) saved=cb;return {WaitForChild=function() return 'new' end} end
 local function marker() ::done:: return 1 end
 L0_1=factory(function() return L0_1 end):WaitForChild("Child")
 return saved(),L0_1,marker()`;
 const result=await runPsu(input,output,{tmpDir:dir,runProcess:stub(raw),tracePsuRuntime:async()=>({events:[],status:'completed',complete:true})},locations);
 const text=await fs.readFile(output,'utf8');assert.equal(result.syntax,'lua51');
 assert.doesNotMatch(text,/local child\s*=/);assert.match(text,/function\(\) return (?:value\d+|child) end/);
});
