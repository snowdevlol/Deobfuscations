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
