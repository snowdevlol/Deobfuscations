'use strict';
// Canonical VM microprogram and handwritten eager-stack reference only.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler'),{liftProgram:bundled}=require('../../Tests/Clyde/deob/clyde/lift2');
const program={K:['install'],code:[35,1,31,1],protos:[{nParams:3,P:[{U:[[1,2]],C:[40,1,38,0,31,0]}],
 C:[7,0,35,1,30,1,34,1,5,0,46,5,1,5,2,50,1,34,1,5,2,31,1]}]};
const r=decompile(program),m=bundled({...program,jumpKey:0,ctxBits:null});assert.equal(r.success,true,r.reason);assert.equal(m.bad,null,m.bad);assert.equal(r.output,m.out);
const open={K:[],code:[35,1,31,1],protos:[{nParams:3,C:[5,0,46,5,1,5,2,39,0,-1,50,1,34,1,31,0]}]};
const openResult=decompile(open),openMirror=bundled({...open,jumpKey:0,ctxBits:null});assert.equal(openResult.success,true,openResult.reason);assert.equal(openMirror.out,openResult.output);
if(!process.env.LUAU_EXECUTABLE){console.log('SETLIST snapshots: structural checks (runtime skipped)');process.exit(0);}
const script=`local lifted=(function()\n${r.output}\nend)()\nlocal liftedOpen=(function()\n${openResult.output}\nend)()\n`+String.raw`
local setter
function install(f) setter=f end
local function reference(t,first,second)
 install(function(v) second=v end)
 local snapshot1,snapshot2=first,second
 t[1]=snapshot1
 t[2]=snapshot2
 return second
end
local function run(f)
 local trace={}
 local t=setmetatable({}, {__newindex=function(_,key,value)
  table.insert(trace,tostring(key)..':'..tostring(value))
  if key==1 then setter(99) end
 end})
 local result=f(t,false,3)
 return result,table.concat(trace,',')
end
local a,b=run(reference);local c,d=run(lifted)
assert(a==c and b==d and b=='1:false,2:3',b..' ~= '..d)
local function openReference(t,first,f)
 local values=table.pack(f())
 t[1]=first
 for i=1,values.n do t[i+1]=values[i] end
end
local function runOpen(f)
 local trace={}
 local t=setmetatable({}, {__newindex=function(_,k,v) table.insert(trace,'write:'..k..':'..tostring(v)) end})
 f(t,false,function() table.insert(trace,'call');return nil,7,nil end)
 return table.concat(trace,',')
end
local expected=runOpen(openReference);local actual=runOpen(liftedOpen)
assert(expected=='call,write:1:false,write:2:nil,write:3:7,write:4:nil',expected)
assert(expected==actual,expected..' ~= '..actual)
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-setlist-'));try{const file=path.join(dir,'test.luau');fs.writeFileSync(file,script);const p=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});assert.equal(p.status,0,p.stderr||p.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('SETLIST preserves eager stack snapshots through __newindex');
