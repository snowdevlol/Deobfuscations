'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {runExfuscatorEnv, inertScenario} = require('../../ExFuscatorEnv');
const {runProcess} = require('../src/process-runner');
const {parseCommand} = require('../src/commands');
const {runTool} = require('../src/tools');

const root = path.resolve(__dirname, '../..');
function temp(t) { const dir=fs.mkdtempSync(path.join(os.tmpdir(), 'exf-env-test-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true})); return dir; }

test('ExFuscator Env is a separate command from the original Env', () => {
  assert.equal(parseCommand('.exfenv').tool.key, 'exfenv');
  assert.equal(parseCommand('.exfenv --explore').exploreEvents, true);
  assert.equal(parseCommand('.exfenv --compat --explore').exfEnvCompat, true);
  assert.equal(parseCommand('.exfenv --explore --compat').exploreEvents, true);
  assert.equal(parseCommand('.exfenv --compat --compat').kind, 'invalid');
  assert.equal(parseCommand('.exfenv --wrong').kind, 'invalid');
  assert.equal(parseCommand('.dump').tool.key, 'dump');
  assert.equal(parseCommand('.exf').tool.key, 'exfuscator');
});

test('opt-in compatibility passes supplied anti-logger sample without disabling timeouts', {timeout:20000}, async t => {
  const dir=temp(t), sample=path.join(root,'ExFuscatorEnv/examples/compat-antitamper/input.lua');
  const plain=path.join(dir,'plain.luau'), compat=path.join(dir,'compat.luau');
  await assert.rejects(runExfuscatorEnv(sample,plain,{timeoutMs:1800}), {code:'ETIMEDOUT'});
  assert.equal(fs.existsSync(plain),false);
  const r=await runExfuscatorEnv(sample,compat,{timeoutMs:10000,compat:true});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.compat,true);
  const text=fs.readFileSync(compat,'utf8');
  assert.match(text,/COMPAT: debug.info reports selected simulated functions as native/);
  assert.match(text,/print\("Clean execution!"\)/);
  assert.doesNotMatch(text,/larp > skid/);
  const loop=path.join(dir,'loop.lua');
  fs.writeFileSync(loop,'while true do end');
  await assert.rejects(runExfuscatorEnv(loop,path.join(dir,'loop.luau'),{compat:true,timeoutMs:1800}), {code:'ETIMEDOUT'});
});

test('compatibility metadata is narrow and leaves ordinary Lua functions visible', {timeout:15000}, async t => {
  const dir=temp(t), input=path.join(dir,'probe.lua'), output=path.join(dir,'out.luau');
  fs.writeFileSync(input, `local s,n,l = debug.info(getfenv, "snl")
print(s,n,l)
local mine = function() end
print(debug.info(mine, "s"))
local ok = pcall(debug.info, getfenv, "ss")
print(ok)
local a,b = debug.info(getfenv, "a")
print(type(a),type(b))
print(getmetatable(getfenv()) == nil)
`);
  const result=await runExfuscatorEnv(input,output,{timeoutMs:10000,compat:true});
  assert.equal(result.diagnostic.status,'completed');
  const text=fs.readFileSync(output,'utf8');
  assert.match(text,/print\("\[C\]", "getfenv", -1\)/);
  assert.match(text,/print\("target"\)/);
  assert.match(text,/print\(false\)/);
  assert.match(text,/print\("number", "boolean"\)/);
  assert.match(text,/print\(true\)/);
});

test('compatibility preserves numeric debug.info stack levels and negative errors', {timeout:15000}, async t => {
  const dir=temp(t), input=path.join(dir,'stack.lua'), normal=path.join(dir,'normal.luau'), compat=path.join(dir,'compat.luau');
  fs.writeFileSync(input, `local function probe()
  for _,i in {0,1,2,3,-1} do
    local ok,s,n,l=pcall(debug.info,i,"snl") print(i,ok,s,n,l)
  end
end
probe()`);
  await runExfuscatorEnv(input,normal,{timeoutMs:10000});
  await runExfuscatorEnv(input,compat,{timeoutMs:10000,compat:true});
  const lines=file=>fs.readFileSync(file,'utf8').split('\n').filter(x=>x.startsWith('print('));
  assert.deepEqual(lines(compat).slice(0,4),lines(normal).slice(0,4));
  assert.match(lines(compat)[4], /print\(-1, false, .*level can't be negative/);
  assert.match(lines(normal)[4], /print\(-1, false, .*level can't be negative/);
});

test('compatibility mode is also applied to separately sandboxed callback exploration', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'callbacks.lua'), output=path.join(dir,'out.luau');
  fs.writeFileSync(input, `local b=Instance.new("TextButton")
b.Activated:Connect(function() print(debug.info(getfenv,"s")) end)`);
  const r=await runExfuscatorEnv(input,output,{timeoutMs:15000,compat:true,exploreEvents:true});
  assert.equal(r.exploration.completed,1);
  assert.match(fs.readFileSync(output,'utf8'),/-- \| print\("\[C\]"\)/);
});

test('separate logger records synthetic PlayerGui and TweenInfo without inventing callback bodies', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, `local players = game:GetService('Players')
local gui = players.LocalPlayer:WaitForChild('PlayerGui')
local screen = Instance.new('ScreenGui')
screen.Parent = gui
local ts = game:GetService('TweenService')
local info = TweenInfo.new(0.25, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)
local tw = ts:Create(screen, info, {Name='demo'})
tw:Play()
screen.Activated:Connect(function() print('hidden callback') end)
return true, 65\n`);
  const r=await runTool('exfenv',input,output,{timeoutMs:20000});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.diagnostic.taskErrors,0);
  const source=fs.readFileSync(output,'utf8');
  assert.match(source,/partial behavioral trace/);
  assert.match(source,/WaitForChild\("PlayerGui"\)/);
  assert.match(source,/TweenInfo\.new\(0\.25, Enum\.EasingStyle\.Quart, Enum\.EasingDirection\.Out\)/);
  assert.match(source,/function body not captured/);
  assert.doesNotMatch(source,/hidden callback/);
  assert.match(source,/return true, 65/);
});

test('trace cleaner simplifies only flat primitive tables and keeps graphs intact', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), clean=path.join(dir,'clean.luau'), raw=path.join(dir,'raw.luau');
  fs.writeFileSync(input, `print({Name='demo', Scale=0.95, Enabled=true})
local cycle={} cycle.self=cycle print(cycle)
local shared={} print(shared,shared)
print(setmetatable({x=1}, {}))
print({text='\\nend)()\\nprint(99)'})
return true`);
  const before=await runExfuscatorEnv(input,raw,{timeoutMs:20000,cleanTrace:false});
  const after=await runExfuscatorEnv(input,clean,{timeoutMs:20000});
  assert.equal(before.diagnostic.status,'completed');
  assert.equal(after.diagnostic.status,'completed');
  const plain=fs.readFileSync(raw,'utf8'), result=fs.readFileSync(clean,'utf8');
  assert.match(plain,/__arena_graph\[1\]\["Name"\] = "demo"/);
  assert.match(result,/\["Name"\] = "demo"/);
  assert.match(result,/\["Enabled"\] = true/);
  assert.match(result,/__arena_graph\[1\]\["self"\] = __arena_graph\[1\]/);
  assert.match(result,/table\.unpack\(/);
  assert.match(result,/metatable not captured/);
  assert.ok(result.includes('\\nend)()\\nprint(99)'));
  assert.doesNotMatch(result,/^print\(99\)/m);
  assert.match(result,/return true/);
  assert.ok(result.length < plain.length);
});

test('cleaner removes only generated repetitive annotations, not input strings or important warnings', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), clean=path.join(dir,'clean.luau'), raw=path.join(dir,'raw.luau');
  fs.writeFileSync(input, `local b=Instance.new('TextButton')
local p=game:GetService('Players')
local response=game:HttpGet('https://example.invalid/')
print(' --[[ simulated return ]]', '--[[ simulated instance ]]')
b.Activated:Connect(function() b.Text='clicked' end)
return true`);
  await runExfuscatorEnv(input,raw,{timeoutMs:20000,cleanTrace:false});
  await runExfuscatorEnv(input,clean,{timeoutMs:20000,exploreEvents:true});
  const before=fs.readFileSync(raw,'utf8'), after=fs.readFileSync(clean,'utf8');
  assert.match(before,/Instance\.new\("TextButton"\) --\[\[ simulated instance \]\]/);
  assert.match(before,/GetService\("Players"\) --\[\[ simulated return \]\]/);
  assert.match(after,/Instance\.new\("TextButton"\)\n/);
  assert.match(after,/GetService\("Players"\)\n/);
  assert.match(after,/simulated response; not fetched/);
  assert.ok(after.includes('print(" --[[ simulated return ]]", "--[[ simulated instance ]]")'));
  assert.match(after,/partial behavioral trace/);
  assert.match(after,/function body not captured/);
  assert.match(after,/-- \| v1\.Text = "clicked"/);
  assert.doesNotMatch(after,/^v1\.Text = "clicked"/m);
});

test('synthetic callback exploration uses separate sandboxes and leaves results inert', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, `local button=Instance.new('TextButton')
button.Activated:Connect(function() button.Text='clicked' end)
button.Activated:Connect(function() error('synthetic failure') end)
return true`);
  const r=await runExfuscatorEnv(input,output,{timeoutMs:20000,exploreEvents:true});
  assert.equal(r.exploration.candidates,2);
  assert.equal(r.exploration.attempted,2);
  assert.equal(r.exploration.completed,1);
  assert.equal(r.exploration.errors,1);
  const source=fs.readFileSync(output,'utf8');
  assert.match(source,/SYNTHETIC callback scenario 1/);
  assert.match(source,/-- \| v1\.Text = "clicked"/);
  assert.match(source,/-- \| -- Arena Env: synthetic callback error:/);
  assert.match(source,/return true[\s\S]*-- ExFuscator Env: SYNTHETIC/);
  assert.doesNotMatch(source,/^v1\.Text = "clicked"/m);
  assert.equal(inertScenario('a\r\nprint(1)\n]=]'), '-- | a\n-- | print(1)\n-- | ]=]');
});

test('synthetic input callbacks receive distinct isolated keyboard and mouse scenarios', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, `local b=Instance.new('TextButton')
b.InputBegan:Connect(function(input)
  if input.UserInputType == Enum.UserInputType.MouseButton1 then b.Text='mouse' end
end)
return true`);
  const r=await runExfuscatorEnv(input,output,{timeoutMs:20000,exploreEvents:true});
  assert.equal(r.exploration.candidates,1);
  assert.equal(r.exploration.attempted,2);
  assert.equal(r.exploration.completed,2);
  const trace=fs.readFileSync(output,'utf8');
  assert.match(trace,/registration 1, keyboard/);
  assert.match(trace,/registration 1, mouse/);
  assert.match(trace,/-- \| v1\.Text = "mouse"/);
  assert.doesNotMatch(trace,/^v1\.Text = "mouse"/m);
});

test('synthetic callback timeout is contained and baseline is retained', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, "local b=Instance.new('TextButton') b.Activated:Connect(function() while true do end end) return true");
  const r=await runExfuscatorEnv(input,output,{timeoutMs:13000,exploreEvents:true});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.exploration.timeouts,1);
  assert.equal(r.exploration.limited,true);
  const source=fs.readFileSync(output,'utf8');
  assert.match(source,/return true/);
  assert.match(source,/Scenario timed out or exceeded output limit/);
});

test('logger preserves incomplete runtime errors and refuses output overwrite', {timeout:30000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input, 'print("before") error("deliberate")');
  const r=await runExfuscatorEnv(input,output,{timeoutMs:20000});
  assert.equal(r.diagnostic.status,'runtime_error');
  assert.match(fs.readFileSync(output,'utf8'),/Runtime error/);
  const existing=fs.readFileSync(output,'utf8');
  await assert.rejects(runExfuscatorEnv(input,output,{timeoutMs:20000}), e=>e.code==='EEXIST');
  assert.equal(fs.readFileSync(output,'utf8'),existing);
});

test('missing sandbox marker fails closed and leaves no output', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input,'print(1)');
  await assert.rejects(runExfuscatorEnv(input,output,{runProcess:async()=>({stdout:'{}',stderr:''})}), e=>e.code==='EXF_ENV_UNAVAILABLE');
  assert.equal(fs.existsSync(output),false);
});

test('nonterminating input times out and cannot leave an output', {timeout:20000}, async t => {
  const dir=temp(t), input=path.join(dir,'input.lua'), output=path.join(dir,'result.luau');
  fs.writeFileSync(input,'while true do end');
  await assert.rejects(runExfuscatorEnv(input,output,{timeoutMs:3000}), e=>e.code==='ETIMEDOUT');
  assert.equal(fs.existsSync(output),false);
});

test('isolation denies host files, network and subprocess creation', {timeout:20000}, async t => {
  const dir=temp(t);
  fs.writeFileSync(path.join(dir,'runner.mjs'), `import fs from 'node:fs'; import net from 'node:net'; import {spawnSync} from 'node:child_process';
let file=false,child=false;
try { fs.readFileSync('/etc/passwd'); } catch { file=true; }
let netBlocked = await new Promise(resolve => {
  try { const s=net.connect({host:'127.0.0.1',port:9}); s.on('error', e=>resolve(e.code==='EPERM')); s.on('connect',()=>{s.destroy();resolve(false)}); }
  catch (e) { resolve(e.code==='EPERM'); }
});
try { const r=spawnSync('/usr/bin/id'); child=!!r.error; } catch { child=true; }
fs.writeSync(1,JSON.stringify({file,netBlocked,child}));`);
  const result=await runProcess('/usr/bin/python3',[path.join(root,'ExFuscatorEnv/sandbox.py'),dir,process.execPath],{timeoutMs:10000, maxOutputBytes:10000});
  assert.match(result.stderr,/EXF_ENV_SANDBOX_READY/);
  assert.deepEqual(JSON.parse(result.stdout),{file:true,netBlocked:true,child:true});
});

test('modified upstream protection guard reports failure rather than bypassing it',
  {skip:!process.env.EXF_CALL_SAMPLE, timeout:30000}, async t => {
  const bytes=fs.readFileSync(process.env.EXF_CALL_SAMPLE);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), 'ab5ff00256d16717fdce4fe777f7fca022430396147a544f954c20a657475f1b');
  const source=bytes.toString('utf8'), guard='~=65 or ao(';
  assert.equal(source.split(guard).length,2);
  const dir=temp(t), input=path.join(dir,'modified.lua'), output=path.join(dir,'trace.luau');
  const baseline=path.join(dir,'baseline.luau');
  const unmodified=await runExfuscatorEnv(process.env.EXF_CALL_SAMPLE,baseline,{timeoutMs:20000});
  assert.equal(unmodified.diagnostic.status,'completed');
  assert.match(fs.readFileSync(baseline,'utf8'),/ExF call/);
  fs.writeFileSync(input,source.replace(guard,'~=66 or ao('));
  const result=await runExfuscatorEnv(input,output,{timeoutMs:20000});
  assert.equal(result.diagnostic.status,'runtime_error');
  assert.match(fs.readFileSync(output,'utf8'),/Runtime error: EXF1/);
  assert.doesNotMatch(fs.readFileSync(output,'utf8'),/ExF call/);
});

test('submitted sample records simulated top-level UI in isolated ExFuscator Env',
  {skip:!process.env.EXF_USER_SAMPLE, timeout:60000}, async t => {
  const input=process.env.EXF_USER_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
  const output=path.join(temp(t),'result.luau');
  const r=await runExfuscatorEnv(input,output,{timeoutMs:45000});
  assert.equal(r.diagnostic.status,'completed');
  assert.equal(r.diagnostic.taskErrors,0);
  const text=fs.readFileSync(output,'utf8');
  assert.match(text,/SkyHub/);
  assert.match(text,/TweenInfo\.new/);
  assert.match(text,/function body not captured/);
  assert.match(text,/return true, "exfuscator", 65/);
});

test('submitted sample explores button callbacks as inert synthetic scenarios',
  {skip:!process.env.EXF_USER_SAMPLE || !process.env.EXF_USER_EXPLORE, timeout:60000}, async t => {
  const input=process.env.EXF_USER_SAMPLE;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
    'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
  const output=path.join(temp(t),'explored.luau');
  const r=await runExfuscatorEnv(input,output,{timeoutMs:50000, exploreEvents:true});
  assert.equal(r.exploration.candidates,9);
  assert.equal(r.exploration.completed,16);
  assert.equal(r.exploration.errors,0);
  assert.match(fs.readFileSync(output,'utf8'),/SYNTHETIC callback scenario 8/);
  assert.match(fs.readFileSync(output,'utf8'),/-- \| v12\.Active = false/);
  assert.match(fs.readFileSync(output,'utf8'),/-- \| v13\.Active = false/);
});
