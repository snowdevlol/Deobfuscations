'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {LuaFactory}=require('wasmoon');

test('trusted synthetic Lua keeps results and side-effect order after literal propagation',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const scripts=[
 `local t,r,x
 t={}
 r="one"
 t[1]=r
 x=t[1]
 return x`,
 `local t,r,s,n = {},nil,nil,0
 local function captured() return r end
 t={} r="one" s="two" t[1]=r t[2]=s
 ::again:: n=n+1 if n<3 then goto again end
 return table.concat(t,",")..":"..captured()..":"..n`,
 `local log,t,r = {},nil,nil
 local function values() log[#log+1]="values"; return "a","b" end
 t={} r="first" t[1]=r
 setmetatable(t,{__newindex=function(_,k,v) log[#log+1]=k..v end})
 r=values() t[2]=r
 local a,b=values()
 return t[1]..":"..a..b..":"..table.concat(log,",")`,
 `local t,r = nil,nil
 t={} r="outer" t[1]=r
 do local r="inner"; t[2]=r end
 local f=function() return r end
 t={} r="next" t[1]=r
 return t[1]..":"..f()`,
 ];
 const engine=await new LuaFactory().createEngine();
 try {
  let changed=0;
  for(const source of scripts) {
   const out=cleanPsuLua52(source);assert.equal(out.ok,true);changed+=out.summary.changes;
   assert.equal(await engine.doString(out.code),await engine.doString(source));
  }
  assert.ok(changed>0);
 } finally {engine.global.close();}
});

test('register reconstruction preserves trusted synthetic side effects, live aliases, closures and errors',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1,L1_1,L2_1,L3_1
 local log={}
 local obj=setmetatable({}, {__index=function(_,k) log[#log+1]='lookup:'..k; return function(self,arg) log[#log+1]='call:'..arg; return self end end})
 L0_1={}
 L1_1=obj
 L2_1=L1_1
 L1_1=L1_1.Find
 L3_1='child'
 L1_1=L1_1(L2_1,L3_1)
 L0_1.Parent=L1_1
 L1_1=123
 L2_1=0
 ::done:: return table.concat(log,',')..':'..tostring(L0_1.Parent==obj)..':'..L1_1`,
 `local L0_1,L1_1
 local obj={foo=function(self) return 'ok' end}
 L0_1=obj L1_1=L0_1 L0_1=L0_1.foo L0_1=L0_1(L1_1)
 ::done:: return L0_1..tostring(L1_1==obj)`,
 `local L0_1,L1_1
 local function observe() return L0_1 end
 local obj={foo=function(self) return 'ok' end}
 L0_1=obj L1_1=L0_1 L0_1=L0_1.foo L0_1=L0_1(L1_1)
 ::done:: return observe()..tostring(L1_1==obj)`,
 `local L0_1,L1_1
 local obj=setmetatable({}, {__index=function() error('lookup failed') end})
 local ok,err=pcall(function() L0_1=obj L1_1=L0_1 L0_1=L0_1.foo L0_1=L0_1(L1_1) end)
 ::done:: return tostring(ok)..':'..tostring(L0_1==obj)..':'..tostring(L1_1==obj)..':'..tostring(err):match('lookup failed')`,
 `local L0_1,L1_1=0,0
 ::again:: L0_1=L0_1+1 if L0_1<3 then goto again end
 L1_1=L0_1 return L1_1`,
 ];
 const engine=await new LuaFactory().createEngine();try{
  for(const [index,source] of cases.entries()){const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);if(index===0)assert.match(result.code,/\.Parent=obj:Find\(\s*'child'\)/);assert.equal(await engine.doString(result.code),await engine.doString(source));}
 }finally{if(engine)engine.global.close();}
});

test('lifetime splitting and literal argument inlining preserve effects and captures',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1,L1_1,L2_1,L3_1
 local events={}
 Instance=setmetatable({}, {__index=function(_,k) events[#events+1]='lookup:'..k; return function(kind) events[#events+1]='new:'..kind; return {kind=kind} end end})
 L0_1='before' events[#events+1]=L0_1
 L0_1=Instance
 L0_1=L0_1.new
 L1_1='Frame'
 L0_1=L0_1(L1_1)
 local function read() return L0_1.kind end
 L2_1=read() L3_1=table.concat(events,',')
 return L2_1..':'..L3_1`,
 `local L0_1,L1_1,L2_1
 local events={}
 local frame={}
 local function read() return frame end
 local Color3=setmetatable({}, {__index=function(_,k) events[#events+1]=k; return function(a,b) events[#events+1]=a..':'..b; return a+b end end})
 L0_1=Color3.fromRGB
 L1_1=10
 L2_1=20
 L0_1=L0_1(L1_1,L2_1)
 frame.Color=L0_1
 L0_1=0
 L1_1=0
 L2_1=0
 return read().Color..':'..table.concat(events,',')`,
 `local L0_1,L1_1
 local old={} local frame=old
 local function swap() frame={} end
 local Color3={fromRGB=function(a) swap();return a end}
 L0_1=Color3.fromRGB
 L1_1=10
 L0_1=L0_1(L1_1)
 frame.Color=L0_1
 L0_1=0
 L1_1=0
 return tostring(old.Color)..':'..tostring(frame.Color)`,
 `local L0_1,L1_1
 local function read() return L0_1 end
 Instance={new=function() return 'object' end}
 L0_1=Instance.new('Frame')
 L1_1=read()
 return L1_1`,
 ];
 const engine=await new LuaFactory().createEngine();try {
  for(const [i,source] of cases.entries()) {
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/local frame\s*=\s*Instance\.new\('Frame'\)/);
   if(i===1)assert.match(result.code,/frame\.Color\s*=\s*Color3\.fromRGB\(10,20\)/);
   if(i===2)assert.doesNotMatch(result.code,/frame\.Color\s*=\s*Color3\.fromRGB/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{if(engine)engine.global.close();}
});

test('property, callable and receiver-alias simplifications preserve lookup and argument effects',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1,L1_1
 local events={} local box={}
 local Enum=setmetatable({}, {__index=function(_,k) events[#events+1]='lookup:'..k; return {SourceSans='font'} end})
 L0_1=Enum.Font.SourceSans
 box.Font=L0_1
 L0_1=19
 box.Size=L0_1
 L0_1=0
 return box.Font..':'..box.Size..':'..table.concat(events,',')`,
 `local L0_1,L1_1
 local events={} local items={'a','b'}
 local f=function(v,sep) events[#events+1]=table.concat(v,sep) end
 L0_1=f
 L1_1=items
 L0_1(L1_1,',')
 L0_1=0
 L1_1=0
 return table.concat(events)`,
 `local L0_1
 local events={} local target={} local obj
 local first
 first=setmetatable({}, {__index=function(_,k) events[#events+1]=k; obj={}; return function(self,arg) events[#events+1]=tostring(self==first)..arg;return arg end end})
 obj=first
 L0_1=obj
 target.item=obj.Find(L0_1,'x')
 L0_1=0
 return target.item..':'..table.concat(events,',')`,
 `local L0_1,L1_1
 local items='before'
 local function change() items='after';return 'effect' end
 local function f(a,b) return a..':'..b end
 L0_1=f
 L1_1=items
 L0_1=L0_1(change(),L1_1)
 L1_1=0
 return L0_1`,
 ];
 const engine=await new LuaFactory().createEngine();try {
  for(const [i,source] of cases.entries()) {
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/box\.Font=Enum\.Font\.SourceSans/);
   if(i===1)assert.match(result.code,/f\(items,','\)/);
   if(i===2)assert.match(result.code,/target\.item=obj:Find\('x'\)/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{if(engine)engine.global.close();}
});

test('numeric loop-bound inlining preserves snapshots, body reads and effectful expressions',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1,L1_1,L2_1 local n=3 local count=0
 L0_1=1
 L1_1=n
 L2_1=1
 for i=L0_1,L1_1,L2_1 do count=count+i end
 L0_1=0
 L1_1=0
 L2_1=0
 return count`,
 `local L0_1,L1_1 local count=0
 L0_1=2
 L1_1=L0_1
 for i=L0_1,L1_1,1 do count=count+L0_1+i end
 L0_1=0
 L1_1=0
 return count`,
 `local L0_1,L1_1 local count=0
 L1_1=2
 L0_1=L1_1
 L1_1=3
 for i=1,L0_1,1 do count=count+i end
 L0_1=0
 L1_1=0
 return count`,
 `local L0_1,L1_1 local count=0
 local function mutate() L0_1=9;return 3 end
 L0_1=1
 L1_1=1
 for i=L0_1,mutate(),L1_1 do count=count+i end
 L0_1=0
 L1_1=0
 return count`,
 ];
 const engine=await new LuaFactory().createEngine();try {
  for(const [i,source] of cases.entries()) {
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/for i=1,n,1/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{if(engine)engine.global.close();}
});

test('receiver snapshots are not moved past a global target lookup that can mutate the receiver',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const src=`local L0_1
 local first={} local second={}
 second.Find=function(self) if self==first then return 'old' end return 'new' end
 local receiver=first local target={}
 local _ENV=setmetatable({}, {__index=function() receiver=second;return target end})
 L0_1=receiver
 missing.Item=receiver.Find(L0_1)
 L0_1=0
 return target.Item`;
 const first=cleanPsuLua52(src);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
 assert.doesNotMatch(result.code,/missing\.Item=receiver:Find/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(src));}finally{engine.global.close();}
});

test('final player role splitting preserves getter effects and closures',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const source=`local L0_1
 local events={}
 local players=setmetatable({}, {__index=function(_,k) events[#events+1]='field:'..k; return 'actual' end})
 game={GetService=function(self,name) events[#events+1]='service:'..name;return players end}
 L0_1='before'
 events[#events+1]=L0_1
 L0_1=game:GetService('Players')
 L0_1=L0_1.LocalPlayer
 local function read() return L0_1 end
 return read()..':'..table.concat(events,',')`;
 const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
 assert.match(result.code,/local localPlayer=game:GetService\('Players'\)\.LocalPlayer/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(source));}finally{engine.global.close();}
});

test('seeded register/loop snapshots agree before and after cleanup',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 let seed=31809;const pick=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;};
 const names=['L0_1','L1_1','L2_1','L3_1'];let engine;
 try {
  for(let k=0;k<80;k++) {
   if(k%10===0){if(engine)engine.global.close();engine=await new LuaFactory().createEngine();}
   const stmts=[];
   for(let j=0;j<4;j++)stmts.push(`${names[pick(4)]}=${pick(3)?names[pick(4)]:pick(4)+1}`);
   const start=names[pick(4)],end=names[pick(4)],live=names[pick(4)];
   const source=`local L0_1,L1_1,L2_1,L3_1=1,2,3,1\nlocal n=0\n${stmts.join('\n')}\nfor i=${start},${end},1 do n=n+i+${live} end\nL0_1=0\nL1_1=0\nL2_1=0\nL3_1=0\nreturn n`;
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   assert.equal(await engine.doString(result.code),await engine.doString(source),`seeded case ${k}: ${source}\n${result.code}`);
  }
 }finally{if(engine)engine.global.close();}
});

test('event callback reconstruction preserves lookup, closure and invocation effects',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const source=`local L0_1,L1_1,L2_1
 local log={} local later
 local event
 event=setmetatable({}, {__index=function(_,k)
   log[#log+1]='lookup:'..k
   return function(self,cb) log[#log+1]='connect:'..tostring(self==event);later=cb;cb('first') end
 end})
 L0_1=event
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1(key) log[#log+1]='event:'..key end
 L0_1(L1_1,L2_1)
 L0_1=0
 L1_1=0
 L2_1=0
 later('second')
 return table.concat(log,',')`;
 const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);assert.match(result.code,/event:Connect\(function\(key\)/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(source));}finally{engine.global.close();}
});

test('negative numeric argument substitutions preserve values and call order',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const source=`local L0_1,L1_1,L2_1,L3_1
 local obj={} local log={}
 local Vector3={new=function(a,b,c) log[#log+1]=a..','..b..','..c;return a+b+c end}
 L0_1=Vector3.new
 L1_1=-90
 L2_1=200
 L3_1=-90
 obj.Rotation=L0_1(L1_1,L2_1,L3_1)
 L0_1=0
 L1_1=0
 L2_1=0
 L3_1=0
 return obj.Rotation..':'..table.concat(log)`;
 const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
 assert.match(result.code,/obj\.Rotation=Vector3\.new\(-90,200,-90\)/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(source));}finally{engine.global.close();}
});

test('branch-local liveness and receiver inlining preserve iteration and evaluation order',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1,L1_1,L2_1,L3_1 local part={} local log={}
 local Vector3=setmetatable({}, {__index=function(_,k) log[#log+1]='lookup:'..k;return function(a,b,c) log[#log+1]=a..':'..b..':'..c;return a+b+c end end})
 if true then
  L0_1=Vector3.new
  L1_1=0
  L2_1=-1.5
  L3_1=1
  L0_1=L0_1(L1_1,L2_1,L3_1)
  part.Position=L0_1
 end
 return tostring(part.Position)..':'..table.concat(log,',')`,
 `local L0_1 local part={} local log={} local count=0
 while count<2 do
  log[#log+1]=tostring(L0_1)
  L0_1=count+10
  part.Value=L0_1
  count=count+1
 end
 return table.concat(log,',')..':'..part.Value`,
 `local L0_1 local old={} local current=old local log={}
 local function compute() log[#log+1]='rhs';current={};return 9 end
 L0_1=current
 L0_1.Value=compute()
 L0_1=0
 return tostring(old.Value)..':'..tostring(current.Value)..':'..table.concat(log)`,
 `local L0_1 local part={} local n=0
 while n<2 do
  n=n+1
  goto later
  L0_1=n+3
  ::later::
  part.Value=L0_1
 end
 return tostring(part.Value)`,
 ];
 const engine=await new LuaFactory().createEngine();try {
  for(const [i,source] of cases.entries()) {
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/part\.Position=Vector3\.new\(0,-1\.5,1\)/);
   if(i===2)assert.doesNotMatch(result.code,/current\.Value=compute\(\)/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{engine.global.close();}
});

test('key callback role renames preserve lexical shadowing and captured table values',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const source=`local L0_1 local output=''
 local mouse={KeyDown={Connect=function(self,cb) cb('q');cb('e') end}}
 L0_1={}
 L0_1.Ex1='hello'
 mouse.KeyDown:Connect(function(A0_2)
   if A0_2=='q' then output=output..L0_1.Ex1 end
 end)
 return output`;
 const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
 assert.match(result.code,/local ex1Entries=\{\}/);assert.match(result.code,/function\(key\)/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(source));}finally{engine.global.close();}
});

test('callback liveness across loops preserves old register reads and zero-iteration paths',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const prefix=`local L0_1,L1_1,L2_1
 local result={}
 local ev={Connect=function(self,cb) result[#result+1]='connect';cb() end}
 L0_1=ev
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1() result[#result+1]='callback' end
 L0_1(L1_1,L2_1)
 `;
 const tails=[
 `local go=true\nwhile go do L0_1=ev;L1_1=L0_1;result[#result+1]=tostring(L1_1==ev);go=false end\nreturn table.concat(result,',')`,
 `while L0_1 do result[#result+1]='old';break end\nreturn table.concat(result,',')`,
 `local flag=false\nif flag then L0_1=0 end\nresult[#result+1]=type(L0_1)\nreturn table.concat(result,',')`,
 `local flag=false\nwhile flag do L0_1=0 end\nresult[#result+1]=type(L0_1)\nreturn table.concat(result,',')`,
 ];
 const engine=await new LuaFactory().createEngine();try {
  for(const [i,tail] of tails.entries()){
   const source=prefix+tail,first=cleanPsuLua52(source);assert.equal(first.ok,true);
   const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/ev:Connect\(function/);else assert.doesNotMatch(result.code,/ev:Connect\(function/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{engine.global.close();}
});
test('generic iterator setup preserves snapshots, iteration order and later register uses',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const prefix=`local L0_1,L1_1,L2_1 local entries={a=1,b=2} local total=0
 L0_1=next
 L1_1=entries
 L2_1=nil
 `;
 const tails=[
 `for k,v in L0_1,L1_1,L2_1 do total=total+v end\nL0_1=0\nL1_1=0\nL2_1=0\nreturn total`,
 `for k,v in L0_1,L1_1,L2_1 do total=total+v end\nlocal same=L1_1==entries\nL0_1=0\nL1_1=0\nL2_1=0\nreturn total..':'..tostring(same)`,
 ];
 const engine=await new LuaFactory().createEngine();try{
  for(const [i,tail] of tails.entries()){
   const source=prefix+tail,first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/in next,entries,nil/);else assert.doesNotMatch(result.code,/in next,entries,nil/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{engine.global.close();}
});

test('string table stores preserve metamethod order, captured mutations and dynamic selection',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const source=`local L0_1,L1_1,L2_1
 local log={} local values={}
 local tbl=setmetatable({}, {__newindex=function(_,k,v)
  log[#log+1]=k..':'..v
  values[k]=v
  L0_1='mutated'
 end})
 L0_1='captured'
 L1_1='uncaptured'
 L2_1='third\\nline'
 tbl[1]=L1_1
 tbl[2]=L0_1
 tbl[3]=L2_1
 L1_1='after'
 L2_1='end'
 local index=2
 return table.concat(log,'|')..':'..values[index]..':'..L1_1..':'..L2_1`;
 const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
 assert.match(result.code,/\[1\]='uncaptured'/);assert.match(result.code,/\[3\]='third\\nline'/);
 const engine=await new LuaFactory().createEngine();try{assert.equal(await engine.doString(result.code),await engine.doString(source));}finally{engine.global.close();}
});

test('folded table index preserves call effects and captured table-base updates',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1 local log={} local pool=setmetatable({}, {__index=function(_,k) log[#log+1]='index'..k;return 'result' end})
 local function choose() log[#log+1]='call';return 2 end
 L0_1=choose()\nL0_1=pool[L0_1]\nreturn L0_1..':'..table.concat(log,',')`,
 `local L0_1 local pool={'old'} local function choose() pool={'new'};return 1 end
 L0_1=choose()\nL0_1=pool[L0_1]\nreturn L0_1`
 ];
 const engine=await new LuaFactory().createEngine();try{
  for(const [i,source] of cases.entries()){
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.match(result.code,/pool\[choose\(\)\]/);else assert.doesNotMatch(result.code,/pool\[choose\(\)\]/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{engine.global.close();}
});

test('lifetime splitting does not sever closures created inside an initializer',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const {readablePsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-readable52.js')).href);
 const cases=[
 `local L0_1 local saved
 local function factory(cb) saved=cb;return {WaitForChild=function() return 'new' end} end
 L0_1=factory(function() return L0_1 end):WaitForChild("Child")
 return tostring(saved())..':'..L0_1`,
 `local L0_1 local saved
 Instance={new=function(name,cb) saved=cb;return name end}
 L0_1=Instance.new('Part',function() return L0_1 end)
 return tostring(saved())..':'..L0_1`,
 `local L0_1,L1_1 local log={} local parent={}
 Instance={new=function(name,p,extra) log[#log+1]=name..':'..tostring(p==parent)..':'..tostring(extra);return {} end}
 L0_1=Instance.new
 L0_1=L0_1('Attachment',parent)
 L1_1=Instance.new
 L1_1=L1_1('AlignPosition',parent,42)
 L0_1.Name='one' L1_1.Name='two'
 return table.concat(log,',')..':'..L0_1.Name..':'..L1_1.Name`
 ];
 const engine=await new LuaFactory().createEngine();try{
  for(const [i,source] of cases.entries()){
   const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);
   if(i===0)assert.doesNotMatch(result.code,/local child\s*=/);
   if(i===1)assert.doesNotMatch(result.code,/local part\s*=/);
   if(i===2)assert.match(result.code,/local attachment=Instance\.new\('Attachment',parent\)/);
   assert.equal(await engine.doString(result.code),await engine.doString(source));
  }
 }finally{engine.global.close();}
});
