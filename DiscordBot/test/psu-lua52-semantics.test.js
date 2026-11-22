'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {LuaFactory}=require('wasmoon');

test('trusted synthetic Lua keeps results and side-effect order after literal propagation',async()=>{
 const {cleanPsuLua52}=await import(pathToFileURL(path.join(__dirname,'../../ArenaCleaner/src/psu-lua52.js')).href);
 const scripts=[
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
  for(const source of scripts) {
   const out=cleanPsuLua52(source);assert.equal(out.ok,true);assert.ok(out.summary.changes>0);
   assert.equal(await engine.doString(out.code),await engine.doString(source));
  }
 } finally {engine.global.close();}
});
