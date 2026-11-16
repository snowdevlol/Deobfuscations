'use strict';
// Trusted synthetic VM and explicit reference, never a protected payload.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler');
const {liftProgram:bundled}=require('../../Tests/Clyde/deob/clyde/lift2');
// Pass a closure to install; type/getmetatable overrides invoke it during
// ITER_PREP. The original handler snapshots the iterator before either call.
const program={K:['install'],code:[35,1,31,1],protos:[{nParams:1,C:[7,0,35,1,30,1,34,1,56,0,1,2,5,0,5,1,5,2,31,3],
P:[{U:[[1,0]],C:[40,1,38,0,31,0]}]}]};
const r=decompile(program), m=bundled({...program,jumpKey:0,ctxBits:null});assert.equal(r.success,true,r.reason);assert.equal(m.bad,null,m.bad);assert.equal(m.out,r.output);
// Overlapping slot indices must retain the handler's sequential write order.
const aliases=[];
for(const ids of [[0,0,1],[0,1,0],[0,0,0],[0,1,1]]) {
 const p={K:[],code:[35,1,31,1],protos:[{nParams:1,C:[56,...ids,5,0,5,1,31,2]}]};
 const a=decompile(p),b=bundled({...p,jumpKey:0,ctxBits:null});assert.equal(a.success,true,a.reason);assert.equal(b.out,a.output);
 aliases.push({ids,out:a.output});
}
if(!process.env.LUAU_EXECUTABLE){console.log('Iterator snapshot: structural checks (runtime skipped)');process.exit(0);}
const harness=`local lifted=(function()\n${r.output}\nend)()\n`+aliases.map((p,i)=>`local alias${i}=(function()\n${p.out}\nend)()\n`).join('')+String.raw`
local env=getfenv()
local oldtype,oldgm=type,getmetatable
local setter, replacement, count
function install(f) setter=f end
local function reference(it)
 install(function(v) it=v end)
 local state,control
 local original=it
 if type(original)=='table' then
  local ok,mt=pcall(getmetatable,original)
  if ok and type(mt)=='table' and mt.__iter then it=mt.__iter(original)
  elseif ok and type(mt)=='table' and mt.__call then
  else it=next;state=original;control=nil end
 end
 return it,state,control
end
local function test(f, trigger, obj)
 replacement={id='replacement'};count=0
 env.type=function(v) if trigger=='type' and count==0 then count+=1;setter(replacement) end;return oldtype(v) end
 env.getmetatable=function(v) if trigger=='getmetatable' and count==0 then count+=1;setter(replacement) end;return oldgm(v) end
 local ok,a,b,c=pcall(f,obj)
 env.type,env.getmetatable=oldtype,oldgm
 return ok,a,b,c,count
end
for _,trigger in ipairs({'type','getmetatable'}) do
 local obj={id='original'}
 local a,b,c,d,n=test(reference,trigger,obj)
 local x,y,z,w,m=test(lifted,trigger,obj)
 assert(a==x and b==y and c==z and d==w and n==m and c==obj, trigger..' snapshot mismatch')
end
local old={id='old'}
local iter=function() end
local obj=setmetatable({}, {__iter=function(v) assert(v==old);return iter end})
old=obj
local a,b,c,d,n=test(reference,'getmetatable',obj)
local x,y,z,w,m=test(lifted,'getmetatable',obj)
assert(a==x and b==y and c==z and d==w and y==iter and n==m,'__iter receiver mismatch')
-- Identical operand slots: set iterator, then state, then control.
local plain={}
local x0,x1=alias0(plain); assert(x0==plain and x1==nil)
local x2,x3=alias1(plain); assert(x2==nil and x3==plain)
local x4,x5=alias2(plain); assert(x4==nil and x5==nil)
local x6,x7=alias3(plain); assert(x6==next and x7==nil)
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-iter-snapshot-'));try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,harness);const p=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(p.status,0,p.stderr||p.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Iterator preparation snapshots original iterator across mutable environment calls');
