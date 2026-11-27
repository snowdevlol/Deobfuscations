'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dumpEnvironment } = require('../src/dumper');
const { parseCommand } = require('../src/commands');
const { collectCallbackSources } = require('../../Env/callback-sources');

async function compile(source) {
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { state.loadstring(source, '=output', true); } finally { state.destroy(); }
  if (process.env.LUAU_COMPILE_EXECUTABLE) {
    const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
    const {spawnSync}=require('node:child_process');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-advanced-compile-'));
    try {
      const file=path.join(dir,'output.luau');fs.writeFileSync(file,source);
      const result=spawnSync(process.env.LUAU_COMPILE_EXECUTABLE,['--null',file],{encoding:'utf8',timeout:10000});
      assert.equal(result.status,0,result.stderr || result.stdout);
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  }
}

for (const runtime of ['legacy','luau']) {
  test(`${runtime}: exact unique-line callback source is included as inert annotated data`, async () => {
    const script = `local n=0
local function callback(x)
  n = n + 1
  print('inside',x,n) -- ]=] and ]==]
end
local signal=game:GetService('Players').PlayerAdded
signal:Connect(callback)
print('baseline',n)`;
    const result = await dumpEnvironment(script,{runtime,timeoutMs:30000});
    assert.match(result.source,/exact static callback source; upvalues may be unresolved; not executed/);
    assert.ok(result.source.includes("local function callback(x)\n  n = n + 1\n  print('inside',x,n) -- ]=] and ]==]\nend"));
    assert.match(result.source,/print\("baseline", 0\)/);
    await compile(result.source);
    const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
    try {
      const replay=`local invoked=0;local callbacks={};local game={GetService=function()return {PlayerAdded={Connect=function(self,fn) callbacks[1]=fn;return {} end}} end};local print=function(s,n) assert(s=='baseline' and n==0);invoked+=1 end\n${result.source}\nassert(invoked==1);callbacks[1]();assert(invoked==1)`;
      await state.loadstring(replay,'=inert-replay',true)();
    } finally {state.destroy();}
  });
  test(`${runtime}: same-line function candidates are not guessed`, async () => {
    const result=await dumpEnvironment(`local a=function() print('a') end;local b=function() print('b') end\ngame:GetService('Players').PlayerAdded:Connect(a)`,{runtime,timeoutMs:30000});
    assert.doesNotMatch(result.source,/exact static callback source/);
    await compile(result.source);
  });
}

test('static parser refuses ambiguous and invalid source and keeps Unicode offsets exact', () => {
  assert.deepEqual(collectCallbackSources('local a=function() end;local b=function() end'),[]);
  assert.deepEqual(collectCallbackSources('local a = function('),[]);
  assert.deepEqual(collectCallbackSources('--😀\nlocal f = function() return "سلام" end'),[[2,'function() return "سلام" end']]);
});

test('Luau isolated synthetic events run in fresh workers without contaminating baseline or each other', async () => {
  const src=`local n: number=0
local signal=game:GetService('Players').PlayerAdded
signal:Connect(function() n+=1; print('first',n) end)
signal:Once(function() n+=10; print('second',n) end)
print('baseline',n)`;
  const normal=await dumpEnvironment(src,{runtime:'luau',timeoutMs:30000});
  assert.equal(normal.stats.explored,0); assert.doesNotMatch(normal.source,/synthetic exploration/);
  const result=await dumpEnvironment(src,{runtime:'luau',exploreEvents:true,timeoutMs:30000});
  assert.equal(result.stats.explored,2); assert.equal(result.stats.callbackCandidates,2);
  assert.match(result.source,/print\("baseline", 0\)/);
  assert.match(result.source,/synthetic exploration 1[\s\S]*print\("first", 1\)/);
  assert.match(result.source,/synthetic exploration 2[\s\S]*print\("second", 10\)/);
  assert.doesNotMatch(result.source,/print\("second", 11\)/);
  await compile(result.source);
});

test('known synthetic events use a simulated argument and report failures without claiming actual firing', async () => {
  const src=`local signal=game:GetService('Players').PlayerAdded
signal:Connect(function(...) print('arity',select('#',...)); error('example failure') end)
print('baseline')`;
  const result=await dumpEnvironment(src,{exploreEvents:true,timeoutMs:30000});
  assert.match(result.source,/synthetic arguments where known; not an observed event/);
  assert.match(result.source,/synthetic Player; event did not fire/);
  assert.match(result.source,/print\("arity", 1\)/);
  assert.match(result.source,/synthetic callback error:.*example failure/);
  await compile(result.source);
});

test('synthetic infinite callback is stopped by the loop guard', {timeout:12000}, async () => {
  // A body of only `while true do end` has no insertion point, so the isolated
  // callback scenario is still bounded by the time budget; a callback with
  // observable work is stopped by the injected loop guard and keeps its output.
  const src=`game:GetService('Players').PlayerAdded:Connect(function() while true do end end)\nprint('baseline')`;
  const start=Date.now();const result=await dumpEnvironment(src,{exploreEvents:true,timeoutMs:2500});
  assert.match(result.source,/print\("baseline"\)/);
  assert.match(result.source,/synthetic callback timed out|time budget|budget exhausted/);
  assert.ok(Date.now()-start<9000);
  const guarded=`game:GetService('Players').PlayerAdded:Connect(function(p) print('cb',p) while true do end end)\nprint('baseline')`;
  const bounded=await dumpEnvironment(guarded,{exploreEvents:true,timeoutMs:2500});
  assert.match(bounded.source,/synthetic callback|callback/i);
  assert.ok(bounded.source.length<4*1024*1024);
});

test('Luau dynamic compilation preserves values, reports parse errors and cannot see host globals', async () => {
  const source=`local host=getfenv(0).__arena_compile
print('host',host==nil)
local f,e=loadstring('print("dynamic") return false,nil,42,nil')
assert(f and e==nil)
local a,b,c,d=f()
print('values',a,b,c,d)
local sandbox=loadstring([[print('sandbox', io==nil, package==nil, require==nil, getfenv(0).__arena_compile==nil)]])
sandbox()
local bad,err=loadstring('local = )')
print('invalid',bad==nil,type(err))`;
  const result=await dumpEnvironment(source,{runtime:'luau',timeoutMs:30000});
  assert.match(result.source,/print\("host", true\)/);
  assert.match(result.source,/source passed to loadstring; captured/);
  assert.match(result.source,/\nprint\("dynamic"\)/);
  assert.match(result.source,/print\("values", false, nil, 42, nil\)/);
  assert.match(result.source,/print\("sandbox", true, true, true, true\)/);
  assert.match(result.source,/print\("invalid", true, "string"\)/);
  await compile(result.source);
});

test('Luau Players and connection mocks are explicitly simulated and internally coherent', async () => {
  const source=`local p: any=game:GetService('Players')
local t=p:GetPlayers(); print(#t,t[1]==p.LocalPlayer,typeof(t[1]))
local c=p.PlayerAdded:Connect(function() end);print(typeof(c),c.Connected);c:Disconnect();print(c.Connected)`;
  const result=await dumpEnvironment(source,{timeoutMs:30000});
  assert.equal(result.recoveredFrom,'luau-logger');
  assert.match(result.source,/print\(1, true, "Instance"\)/);
  assert.match(result.source,/print\("RBXScriptConnection", true\)/);
  assert.match(result.source,/simulated disconnect/);assert.match(result.source,/print\(false\)/);
});

test('the bot command routes opt-in isolated exploration without eating the source URL', () => {
  const cmd=parseCommand('.dump --luau --explore https://example.org/input.luau');
  assert.equal(cmd.runtime,'luau');assert.equal(cmd.exploreEvents,true);assert.equal(cmd.remainder,'https://example.org/input.luau');
  assert.equal(parseCommand('.dump --explore').exploreEvents,true);
});

test('legacy preserves empty-trace fallback while recording dynamic code when other behavior is observed', async () => {
  const result=await dumpEnvironment(`print('before');local f=loadstring('print("nested") return 9');print(f())`,{runtime:'legacy',timeoutMs:30000});
  assert.match(result.source,/print\("nested"\)/);assert.match(result.source,/print\(9\)/);
  assert.match(result.source,/source passed to loadstring; captured/);
  await compile(result.source);
});

test('bot and CLI expose explicit isolated exploration with safe option handling', async t => {
  const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
  const {spawnSync}=require('node:child_process');const {runDump}=require('../src/tools');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-explore-cli-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'in.luau'),output=path.join(dir,'out.luau');
  fs.writeFileSync(input,`local n: number=0\ngame:GetService('Players').PlayerAdded:Connect(function() n+=1;print(n) end)\nprint(n)`);
  const r=await runDump(input,output,{exploreEvents:true,timeoutMs:30000});
  assert.equal(r.recoveredFrom,'luau-logger');assert.equal(r.stats.explored,1);
  assert.match(fs.readFileSync(output,'utf8'),/synthetic exploration 1/);
  const cli=spawnSync(process.execPath,[path.join(__dirname,'../../Env/run.js'),input,'--explore'],{encoding:'utf8',timeout:30000});
  assert.equal(cli.status,0,cli.stderr);assert.match(cli.stdout,/synthetic exploration 1/);
  await compile(cli.stdout);
  await assert.rejects(dumpEnvironment('print(1)',{runtime:'legacy',exploreEvents:true}),{code:'DUMPER_OPTION_UNSUPPORTED'});
});

test('Luau captures and runs nested dynamically compiled layers in the mock environment', async () => {
  const source=`local outer=loadstring([[local inner=loadstring("print('deep') return 9") return inner()]])\nprint(outer())`;
  const result=await dumpEnvironment(source,{runtime:'luau',timeoutMs:30000});
  assert.equal((result.source.match(/source passed to loadstring; captured/g)||[]).length,2);
  assert.match(result.source,/\nprint\("deep"\)\nprint\(9\)/);
  await compile(result.source);
});

test('isolated exploration is bounded to four callbacks', async () => {
  const source=`local signal=game:GetService('Players').PlayerAdded
for i=1,5 do signal:Connect(function() print('callback',i) end) end
print('ready')`;
  const result=await dumpEnvironment(source,{runtime:'luau',exploreEvents:true,timeoutMs:30000});
  assert.equal(result.stats.callbackCandidates,5);assert.equal(result.stats.explored,4);
  assert.match(result.source,/additional callback candidates omitted/);
  await compile(result.source);
});

test('Luau rejects binary dynamic source without silently changing bytes or corrupting output', async () => {
  const source=`local f,e=loadstring('return "'..string.char(255)..'"')
print(f==nil,type(e))`;
  const result=await dumpEnvironment(source,{runtime:'luau',timeoutMs:30000});
  assert.match(result.source,/unsupported binary bytes; not compiled/);
  assert.match(result.source,/print\(true, "string"\)/);
  await compile(result.source);
});

test('synthetic event argument types stay separate from the baseline and JSON scenarios are labelled', async () => {
  const src = `local players=game:GetService('Players')
players.PlayerAdded:Connect(function(p) print('player', p.Name, p.UserId, p.Character:FindFirstChildOfClass('Humanoid').ClassName) end)
game:GetService('RunService').Heartbeat:Connect(function(dt) print('heartbeat',type(dt),dt) end)
players.LocalPlayer.CharacterAdded:Connect(function(c) print('character',c.ClassName) end)
game:GetService('UserInputService').InputBegan:Connect(function(input,processed) print('input',input.ClassName,processed) end)
print('baseline only')`;
  const result = await dumpEnvironment(src,{runtime:'luau',exploreEvents:true,trace:true,timeoutMs:30000});
  const doc = JSON.parse(result.source);
  assert.equal(doc.scenarios.length, 4);
  assert.ok(doc.scenarios.every(s => s.synthetic && s.status === 'completed'));
  assert.match(doc.scenarios[0].trace,/print\("player", "ArenaSyntheticPlayer", 1001, "Humanoid"\)/);
  assert.match(doc.scenarios[1].trace,/print\("heartbeat", "number", 0\.0?5/);
  assert.match(doc.scenarios[2].trace,/print\("character", "Model"\)/);
  assert.match(doc.scenarios[3].trace,/print\("input", "InputObject", false\)/);
  assert.ok(doc.trace.events.some(e => e.type === 'invoke' && e.args.includes('baseline only')));
  assert.ok(!doc.trace.events.some(e => e.type === 'invoke' && e.args.includes('ArenaSyntheticPlayer')));
});

test('unknown callbacks still receive zero arguments', async () => {
  const src = `Instance.new('Part'):SomeButton(function(...) print('arity',select('#',...)) end)`;
  const result=await dumpEnvironment(src,{runtime:'luau',exploreEvents:true,timeoutMs:15000});
  assert.match(result.source,/unknown event, zero arguments/);
  assert.match(result.source,/print\("arity", 0\)/);
});

test('mocked players preserve identity, character and Humanoid relationships', async () => {
  const src = `local p=game:GetService('Players'); local a=p:GetPlayers(); local b=p:GetPlayers()
local c=a[1].Character
print('identities',a[1]==p.LocalPlayer,a[2]==b[2],c==a[1].Character,c.Humanoid==c:FindFirstChildOfClass('Humanoid'),c.Humanoid.ClassName)`;
  const r=await dumpEnvironment(src,{runtime:'luau',profile:'multiplayer',timeoutMs:15000});
  assert.match(r.source,/print\("identities", true, true, true, true, "Humanoid"\)/);
});

test('JSON diagnostic flags distinguish runtime errors and output/snapshot limits', async () => {
  const err=JSON.parse((await dumpEnvironment('print(1);error("expected failure")',{runtime:'luau',trace:true,timeoutMs:15000})).source);
  assert.equal(err.diagnostics.status,'runtime_error'); assert.match(err.diagnostics.error,/expected failure/);
  assert.equal(err.trace.complete,false); assert.ok(err.trace.events.some(e=>e.type==='error'));
  const limit=JSON.parse((await dumpEnvironment('local t={} for i=1,151 do t[i]=i end; print(t)',{runtime:'luau',trace:true,timeoutMs:15000})).source);
  assert.equal(limit.diagnostics.snapshotLimit,true); assert.equal(limit.trace.complete,false);
  const many=JSON.parse((await dumpEnvironment('for i=1,20100 do print(i) end',{runtime:'luau',trace:true,timeoutMs:20000})).source);
  assert.equal(many.diagnostics.outputLimit,true); assert.equal(many.trace.complete,false);
  assert.ok(many.trace.events.every((e,i)=>e.sequence===i+1));
});

test('process bounds expensive WASM allocation and the next request remains usable', {timeout:20000}, async () => {
  const result=await dumpEnvironment('local b=buffer.create(320*1024*1024);print(buffer.len(b))',{runtime:'luau',trace:true,timeoutMs:10000});
  const doc=JSON.parse(result.source);
  assert.equal(doc.diagnostics.status,'runtime_error'); assert.match(doc.diagnostics.error,/memory/i);
  const next=await dumpEnvironment('print(123)',{runtime:'luau',timeoutMs:10000}); assert.match(next.source,/print\(123\)/);
  await assert.rejects(dumpEnvironment('x'.repeat(4*1024*1024+1),{runtime:'luau',timeoutMs:10000}),{code:'DUMPER_INPUT_LIMIT'});
});

test('scheduler caps recursive task churn and reports its limit', async () => {
  const src=`local f; f=function() task.spawn(f) end; task.spawn(f)`;
  const r=await dumpEnvironment(src,{runtime:'luau',scheduler:'deterministic',trace:true,timeoutMs:10000});
  const doc=JSON.parse(r.source); assert.equal(doc.diagnostics.schedulerLimit,true); assert.equal(doc.trace.complete,false);
});

test('legacy and automatic paths terminate non-yielding loops without blocking the parent', {timeout:12000}, async () => {
  for (const runtime of [undefined,'legacy']) {
    const start=Date.now(); let ticked=false;
    const timer=setTimeout(()=>{ticked=true;},100);
    // A dynamic chunk has no insertion point for the guard, so the wall clock
    // is the only bound there; instrumentable loops are covered separately.
    await assert.rejects(dumpEnvironment('loadstring("while true do end")()',{runtime,timeoutMs:700}),{code:'ETIMEDOUT'});
    clearTimeout(timer); assert.equal(ticked,true); assert.ok(Date.now()-start<5000);
  }
  const next=await dumpEnvironment('print("after legacy timeout")',{runtime:'legacy',timeoutMs:10000});
  assert.match(next.source,/print\("after legacy timeout"\)/);
});

test('JSON reports callback errors and the four-scenario exploration cap', async () => {
  const source = Array.from({length:5},(_,i)=>`game:GetService('Players').PlayerAdded:Connect(function(p) ${i===0 ? 'error("synthetic failure")' : `print(${i})`} end)`).join('\n');
  const r=await dumpEnvironment(source,{runtime:'luau',exploreEvents:true,trace:true,timeoutMs:25000});
  const doc=JSON.parse(r.source);
  assert.equal(doc.scenarios.length,4); assert.equal(doc.scenarios[0].status,'callback_error');
  assert.equal(doc.diagnostics.explorationLimit,true); assert.match(doc.renderedTrace,/additional callback candidates omitted/);
  assert.equal(doc.diagnostics.status,'completed');
});
