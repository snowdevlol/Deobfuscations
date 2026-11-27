'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dumpEnvironment}=require('../src/dumper');

// Small trusted case derived from the reported player/callback behavior.
const source=`local Players = game:GetService("Players")
local count, events = 0, 0
local function handle(player)
  local character = player.Character
  if not character then return false end
  local humanoid = character:FindFirstChildOfClass("Humanoid")
  if not humanoid then return false end
  humanoid.WalkSpeed = 16
  humanoid.JumpPower = 50
  count = count + 1
  return true
end
Players.PlayerAdded:Connect(function(player)
  events = events + 1
  player.CharacterAdded:Connect(function() handle(player) end)
end)
Players.PlayerRemoving:Connect(function(player) print(player.UserId) end)
for _, player in ipairs(Players:GetPlayers()) do handle(player) end
print("Updates", count)
print("Events", events)`;

test('event subscriptions do not manufacture callback effects or nil errors',async()=>{
 const r=await dumpEnvironment(source,{timeoutMs:30000});
 assert.match(r.source,/print\("Updates", 1\)/);
 assert.match(r.source,/print\("Events", 0\)/);
 assert.doesNotMatch(r.source,/synthetic callback error/);
 assert.match(r.source,/callback not executed; body not captured/);
});

test('player and Humanoid paths are declared, rather than emitted as an unbound global',async()=>{
 const r=await dumpEnvironment(source,{timeoutMs:30000});
 assert.match(r.source,/:GetPlayers\(\)/);
 assert.match(r.source,/\.Character/);
 assert.match(r.source,/:FindFirstChildOfClass\("Humanoid"\)/);
 assert.doesNotMatch(r.source,/(?:^|\n)Humanoid\.(?:WalkSpeed|JumpPower)/);
 const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
 try {
  const script=`local humanoid={}
local character={FindFirstChildOfClass=function(self, class) assert(class=='Humanoid');return humanoid end}
local player={Character=character}
local signal={Connect=function(self, f) assert(type(f)=='function');return {} end}
local players={PlayerAdded=signal,PlayerRemoving=signal,GetPlayers=function() return {player} end}
local game={GetService=function(self, name) assert(name=='Players');return players end}
local messages={};local function print(...) table.insert(messages,table.pack(...)) end
${r.source}
assert(humanoid.WalkSpeed==16 and humanoid.JumpPower==50)
assert(messages[1][1]=='Updates' and messages[1][2]==1 and messages[2][1]=='Events' and messages[2][2]==0)`;
  await state.loadstring(script,'=player-test',true)();
 } finally {state.destroy();}
});

test('synthetic callback exploration remains explicitly available',async()=>{
 const r=await dumpEnvironment(source,{timeoutMs:30000,exploreCallbacks:true});
 assert.match(r.source,/callback explored with synthetic arguments/);
 assert.match(r.source,/synthetic callback error/);
 assert.match(r.source,/print\("Events", 1\)/);
});

test('all subscription forms and generic callbacks leave shared state intact by default',async()=>{
 const s=`local n=0
 local signal=game:GetService('Players').PlayerAdded
 signal:Once(function() n=n+1 end)
 signal:ConnectParallel(function() n=n+10 end)
 game:GetService('RunService').Heartbeat:Connect(function() n=n+100 end)
 local obj=Instance.new('Part'); obj:SomeButton(function() n=n+1000 end)
 print('count',n)`;
 const {source:out}=await dumpEnvironment(s);
 assert.match(out,/print\("count", 0\)/);
 assert.equal((out.match(/callback not executed; body not captured/g)||[]).length,4);
 const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
 try {state.loadstring(out,'=test',true);} finally {state.destroy()}
});

test('seeded LocalPlayer gets a declared path even without GetPlayers',async()=>{
 const {source:out}=await dumpEnvironment(`local p=game:GetService('Players').LocalPlayer; p.Character:FindFirstChildOfClass('Humanoid').WalkSpeed=20`);
 assert.match(out,/local v\d+ = v\d+\.LocalPlayer/);
 assert.doesNotMatch(out,/\bLocalPlayer\.Character/);
 assert.match(out,/FindFirstChildOfClass\("Humanoid"\)/);
});

test('callback exploration is available on both backends and says which one ran',async()=>{
 // Both runtimes can replay a registered callback now; the flag is no longer
 // rejected, and the result states the mode explicitly.
 const explicitLegacy=await dumpEnvironment('game:GetService("Players").PlayerAdded:Connect(function(p) print("cb",p) end)',{runtime:'legacy',exploreCallbacks:true,timeoutMs:20000});
 assert.equal(explicitLegacy.recoveredFrom,'logger');
 const luau=await dumpEnvironment('game:GetService("Players").PlayerAdded:Connect(function(p) print("cb",p) end)',{runtime:'luau',exploreCallbacks:true,timeoutMs:20000});
 assert.equal(luau.stats.diagnostics.exploreCallbacks,'aliased-to-exploreEvents');
 assert.match(luau.source,/synthetic callback/);
});

test('nil returned by a simulated method retains its return arity',async()=>{
 const {source:out}=await dumpEnvironment(`local p=Instance.new('Part'); print('arity',select('#',p:FindFirstChildOfClass('Missing')))`);
 assert.match(out,/print\("arity", 1\)/);
});

test('callback in a generic options table is not run and output compiles',async()=>{
 const {source:out}=await dumpEnvironment(`local n=0; Instance.new('Part'):SomeButton({Callback=function() n=n+1 end}); print(n)`);
 assert.match(out,/callback not executed; body not captured/);
 assert.match(out,/print\(0\)/);
 const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
 try {state.loadstring(out,'=test',true);} finally {state.destroy()}
});

test('CLI stdout is compilable Luau and exploration is explicitly opt-in',async()=>{
 const fs=require('node:fs'); const os=require('node:os'); const path=require('node:path');
 const {spawnSync}=require('node:child_process');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-callback-'));
 try {
  const input=path.join(dir,'input.lua');fs.writeFileSync(input,"local n=0; game:GetService('Players').PlayerAdded:Connect(function() n=n+1 end); print(n)");
  const cli=path.join(__dirname,'../../Env/run.js');
  for(const [args,count] of [[[],0],[['--explore-callbacks'],1]]) {
   const run=spawnSync(process.execPath,[cli,input,...args],{encoding:'utf8',timeout:30000});
   assert.equal(run.status,0,run.stderr);assert.match(run.stdout,new RegExp(`print\\(${count}\\)`));
   const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
   try {state.loadstring(run.stdout,'=cli-output',true)} finally {state.destroy()}
  }
 } finally {fs.rmSync(dir,{recursive:true,force:true})}
});
