'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');
const {runPsu}=require('../src/psu');const {tracePsuRuntime,enrichPsu}=require('../src/psu-runtime');
const root=path.resolve(__dirname,'../..'),locations={toolsRoot:root,unluacJar:path.join(root,'PSU/README.md')};
async function setup(t,source){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'psu-runtime-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const input=path.join(dir,'in.lua'),output=path.join(dir,'out.lua');await fs.writeFile(input,source);return {dir,input,output};}
const raw='local L0_1,L1_1\nL0_1=Instance\nL0_1=L0_1.new\nL1_1="ScreenGui"\nL0_1=L0_1(L1_1)\nreturn L0_1\n';
const stub=source=>async(_cmd,args)=>{await fs.writeFile(args.at(-2),source);return {stdout:'',stderr:''};};
test('real WASM runtime runs trusted synthetic input and captures actual mocked calls',async()=>{
 const t=await tracePsuRuntime('local gui=Instance.new("ScreenGui")\nlocal p=game:GetService("Players")',root,10000);
 assert.equal(t.status,'completed');assert.ok(t.events.some(e=>e.type==='call'&&e.path==='Instance.new'&&e.args==='"ScreenGui"'));
 assert.ok(t.events.some(e=>e.type==='call'&&e.path==='game:GetService'&&e.args==='"Players"'));
});
test('PSU deobfuscation uses runtime observations in the single Lua candidate, without bubblewrap',async t=>{
 const p=await setup(t,'local gui=Instance.new("ScreenGui")');
 const result=await runPsu(p.input,p.output,{tmpDir:p.dir,runProcess:stub(raw),decompile:async()=>{throw Error('synthetic failure');}},locations);
 const text=await fs.readFile(p.output,'utf8');assert.equal(result.cleanupFallback,true);assert.equal(result.psuRuntime.status,'completed');
 assert.equal(result.psuRuntime.annotated,1);assert.equal(result.psuRuntime.observations,1);
 assert.equal(text,raw);assert.doesNotMatch(text,/Runtime observations|simulated observation/);
});
test('runtime failure, timeout, invalid output or oversized result preserve original candidate',async t=>{
 const p=await setup(t,'return 1');await fs.writeFile(p.output,raw);
 for(const options of [
  {tracePsuRuntime:async()=>{throw Object.assign(Error('private'),{code:'ETIMEDOUT'});}},
  {tracePsuRuntime:async()=>{throw Error('private');}},
  {tracePsuRuntime:async()=>({events:[]}),applyPsuRuntimeEvidence:async()=>({ok:true,code:'invalid !',summary:{renamed:1,annotated:1,observations:1}})},
  {tracePsuRuntime:async()=>({events:[]}),applyPsuRuntimeEvidence:async()=>({ok:true,code:'x'.repeat(600000),summary:{renamed:1,annotated:1,observations:1}})},
 ]){
  const out=await enrichPsu(p.input,p.output,{syntax:'lua51',size:raw.length},root,()=>30000,512*1024,options);
  assert.ok(['timeout','unavailable'].includes(out.psuRuntime.status));assert.equal(await fs.readFile(p.output,'utf8'),raw);
 }
});
test('runtime errors preserve observed evidence but identify the result as partial',async t=>{
 const p=await setup(t,'Instance.new("ScreenGui")\nerror("stop")');await fs.writeFile(p.output,raw);
 const out=await enrichPsu(p.input,p.output,{syntax:'lua51',size:raw.length},root,()=>30000,512*1024);
 assert.equal(out.psuRuntime.status,'partial');assert.equal(out.psuRuntime.complete,false);assert.equal(out.psuRuntime.annotated,1);
});
test('runtime-assisted labels do not change trusted synthetic calls or returns',async()=>{
 const {applyPsuRuntimeEvidence}=await import('../../ArenaCleaner/src/psu-runtime-evidence.js');
 const {LuaFactory}=require('wasmoon');
 const source=`local L0_1,L1_1
L0_1=Instance
L0_1=L0_1.new
L1_1="ScreenGui"
L0_1=L0_1(L1_1)
local v1=game:GetService("Players")
return L0_1.name..":"..v1`;
 const e=[{type:'call',path:'Instance.new',args:'"ScreenGui"'},{type:'call',path:'game:GetService',args:'"Players"'}];
 const result=applyPsuRuntimeEvidence(source,'lua51',e);assert.equal(result.ok,true);assert.equal(result.summary.renamed,1);assert.equal(result.summary.annotated,1);
 const engine=await new LuaFactory().createEngine();
 try {
  const prefix='local calls={}\nlocal Instance={new=function(name) calls[#calls+1]="new:"..name; return {name=name} end}\nlocal game={GetService=function(self,name) calls[#calls+1]="get:"..name; return name end}\nlocal value=(function()\n';
  const suffix='\nend)()\nreturn value.."|"..table.concat(calls,",")';
  assert.equal(await engine.doString(prefix+source+suffix),await engine.doString(prefix+result.code+suffix));
 }finally{engine.global.close();}
});
test('a redundant goto can be removed after runtime observations',async t=>{
 const p=await setup(t,'Instance.new("ScreenGui")');
 const lua52='local L0_1,L1_1\nL0_1=Instance\nL0_1=L0_1.new\nL1_1="ScreenGui"\nL0_1=L0_1(L1_1)\ngoto done\n::done::\nreturn L0_1\n';
 const previous=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/nonexistent/bwrap';
 try {
  const result=await runPsu(p.input,p.output,{tmpDir:p.dir,runProcess:stub(lua52),cleanPsuLua52:async()=>({ok:false})},locations);
  assert.equal(result.syntax,'lua51');assert.equal(result.psuRuntime.status,'completed');assert.equal(result.psuRuntime.annotated,1);
  const code=await fs.readFile(p.output,'utf8');assert.doesNotMatch(code,/goto|::/);assert.equal(await fs.readFile(result.psuRawCandidate.outputPath,'utf8'),lua52);assert.doesNotMatch(code,/Runtime observations|simulated observation/);
  require('luaparse').parse(code,{luaVersion:'5.2',scope:true});
 }finally{if(previous===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=previous;}
});
test('operator may disable runtime observation and retains the original candidate',async t=>{
 const p=await setup(t,'error("should not run")');await fs.writeFile(p.output,raw);
 const before=process.env.PSU_RUNTIME_TRACE;process.env.PSU_RUNTIME_TRACE='0';
 try {const r=await enrichPsu(p.input,p.output,{syntax:'lua51',size:raw.length},root,()=>30000,512*1024,{tracePsuRuntime:async()=>assert.fail('disabled')});
  assert.equal(r.psuRuntime.status,'disabled');assert.equal(await fs.readFile(p.output,'utf8'),raw);
 }finally{if(before===undefined)delete process.env.PSU_RUNTIME_TRACE;else process.env.PSU_RUNTIME_TRACE=before;}
});
test('PSU-only PlayerGui and ColorSequence mocks allow a bounded GUI initialization',async()=>{
 const result=await tracePsuRuntime(`local player=game.Players.LocalPlayer
assert(game:GetService('Players')==game.Players)
local parent=player:WaitForChild('PlayerGui')
local gui=Instance.new('ScreenGui');gui.Parent=parent
local sequence=ColorSequence.new({ColorSequenceKeypoint.new(0,Color3.fromRGB(0,50,100)),ColorSequenceKeypoint.new(1,Color3.fromRGB(100,50,0))})
local gradient=Instance.new('UIGradient',gui);gradient.Color=sequence
assert(typeof(sequence)=='ColorSequence')
assert(not pcall(function() ColorSequence.new({}) end))
assert(not pcall(function() ColorSequenceKeypoint.new(3,Color3.new()) end))`,root,10000);
 assert.equal(result.status,'completed');
 assert.ok(result.events.some(e=>e.type==='call'&&e.path==='game.Players.LocalPlayer:WaitForChild'));
 assert.ok(result.events.some(e=>e.type==='invoke'&&e.name==='ColorSequence.new'));
 assert.ok(result.events.some(e=>e.type==='set'&&e.path.endsWith('.Color')));
});
test('Lua 5.2 cleanup preserves the receiver and the original call result',async()=>{
 const {cleanPsuLua52}=await import('../../ArenaCleaner/src/psu-lua52.js');
 const {LuaFactory}=require('wasmoon');
 const body=`local tableValue,r,v55,v56,v57
 tableValue={}
 r="x"
 tableValue[1]=r
 v55=game
 v56=v55
 v55=v55.GetService
 v57="UserInputService"
 v55=v55(v56,v57)
 goto done
 ::done::
 return v55..":"..tableValue[1]`;
 const result=cleanPsuLua52(body);assert.equal(result.ok,true);assert.ok(result.summary.changes>=1);
 assert.match(result.code,/v55=game\s+v56=v55\s+v55=v55.GetService/);
 const engine=await new LuaFactory().createEngine();
 try {
  const prefix='local calls=0\nlocal game={GetService=function(self,name) calls=calls+1 return name end}\nlocal value=(function()\n';
  const suffix='\nend)()\nreturn value..":"..calls';
  assert.equal(await engine.doString(prefix+body+suffix),'UserInputService:x:1');
  assert.equal(await engine.doString(prefix+result.code+suffix),'UserInputService:x:1');
 } finally {engine.global.close();}
});
test('PSU output can label a single assigned register without including runtime logs',async t=>{
 const p=await setup(t,'Instance.new("ScreenGui")');
 const lua52='local v1\nv1=Instance.new("ScreenGui")\ngoto done\n::done::\nreturn v1\n';
 const result=await runPsu(p.input,p.output,{tmpDir:p.dir,runProcess:stub(lua52)},locations);
 assert.equal(result.syntax,'lua51');assert.equal(result.psuRuntime.renamed,1);
 const code=await fs.readFile(p.output,'utf8');assert.match(code,/local screenGuiInstance/);assert.match(code,/return screenGuiInstance/);
 assert.doesNotMatch(code,/Runtime observations|simulated observation/);
});
test('Lua 5.2 inline-use transformation preserves synthetic values, calls and error behavior',async()=>{
 const {cleanPsuLua52}=await import('../../ArenaCleaner/src/psu-lua52.js');
 const {LuaFactory}=require('wasmoon');
 const engine=await new LuaFactory().createEngine();
 const cases=[
 `local t,r,x\nt={}\nr="Name"\nt[1]=r\nx=t[1]\nreturn x`,
 `local r,x\nr="Players"\nx=game[r]\nr="Lighting"\nreturn x,r`,
 `local t,i\nt={}\nt[1]="a"\nt[2]="b"\ni=math.random(1,2)\nreturn t[i]`,
 `local t,a,x\nt={}\nt[1]="a"\na=t\na[1]="b"\nx=t[1]\nreturn x`,
 `local r,f\nlocal function get() return r end\nr="before"\nf=function(x) r="after" return x end\nlocal result=f(r)\nreturn result,get()`,
 `local r,x\nr="Name"\ngoto target\nr="other"\n::target::\nx=game[r]\nreturn x`,
 `local r,x\nr="Name"\nx=game[r]\nr=r.."x"\nreturn r,x`,
 `local a,f\nf=error\na="breadcrumb"\nf()\nreturn a`,
 ];
 try {
  for(const body of cases){
   const out=cleanPsuLua52(body);assert.equal(out.ok,true,out.code);
   const prefix='math.randomseed(101)\nlocal calls={}\nlocal game=setmetatable({}, {__index=function(_,key) calls[#calls+1]=key; return key end})\nlocal ok,a,b=pcall(function()\n';
   const suffix='\nend)\nreturn tostring(ok).."|"..tostring(a).."|"..tostring(b).."|"..table.concat(calls,",")';
   assert.equal(await engine.doString(prefix+out.code+suffix),await engine.doString(prefix+body+suffix),body);
  }
 }finally{engine.global.close();}
});
