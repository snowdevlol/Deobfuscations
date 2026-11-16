'use strict';
// Handwritten, trusted VM-operation references; never execute protected input.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler');
const {liftProgram:bundled}=require('../../Tests/Clyde/deob/clyde/lift2');
const {E,render}=require('../clyde/luaemit');
const {removeUnusedHelpers}=require('../clyde/quality');
const mirroredQuality=require('../../Tests/Clyde/deob/clyde/quality');
const helperAst=[
 {k:'localfunc',name:'__clyde_vm_op69',params:[],vararg:false,body:[{k:'return',values:[E.bool(false)]}]},
 {k:'localfunc',name:'__clyde_vm_op68',params:[],vararg:false,body:[{k:'return',values:[E.name('__clyde_vm_op69')]}]},
 {k:'localfunc',name:'__clyde_vm_op70',params:[],vararg:false,body:[{k:'return',values:[E.num(3)]}]},
 {k:'return',values:[E.name('__clyde_vm_op68')]},
];
const helperResult=render(removeUnusedHelpers(helperAst));
assert.equal(helperResult,render(mirroredQuality.removeUnusedHelpers(helperAst)));
assert.match(helperResult,/local function __clyde_vm_op68/);
assert.match(helperResult,/local function __clyde_vm_op69/);
assert.doesNotMatch(helperResult,/local function __clyde_vm_op70/);
const programs=[
 {name:'discardIndex',params:1,K:['key'],C:[5,0,4,0,28,34,1,31,0]},
 {name:'discardCall',params:1,K:[],C:[5,0,30,0,34,1,31,0]},
 {name:'discardOnReturn',params:1,K:[],C:[5,0,30,0,31,0]},
 {name:'swapCalls',params:2,K:[],C:[5,0,30,0,5,1,30,0,51,31,2]},
 {name:'swapIndex',params:2,K:['a','b'],C:[5,0,4,0,28,5,1,4,1,28,51,31,2]},
 {name:'orderAndValue',params:2,K:['a'],C:[5,0,4,0,28,5,1,30,0,31,2]},
 {name:'snapshotCallee',params:1,K:['callee'],C:[7,0,5,0,30,0,30,1,31,1]},
 {name:'discardCompare',params:2,K:[],C:[5,0,5,1,18,34,1,31,0]},
 {name:'discardMethod',params:1,K:['method'],C:[5,0,52,0,31,0]},
 {name:'returnMulti',params:1,K:[],C:[5,0,39,0,3,31,3]},
];
for(const p of programs) {
 const program={K:p.K,code:[35,1,31,1],protos:[{nParams:p.params,C:p.C}]};
 const result=decompile(program),other=bundled({...program,jumpKey:0,ctxBits:null});
 assert.equal(result.success,true,p.name+': '+result.reason);
 assert.equal(other.bad,null,p.name+': '+other.bad);
 assert.equal(result.output,other.out,p.name+' mirrored output');
 p.output=result.output;
}
// ITER_PREP may call a metamethod which mutates a captured local that is
// already on the VM stack. Its old value must be frozen before preparation.
const iterProgram={K:[],code:[35,1,31,1],protos:[{nParams:2,
 C:[5,1,35,1,30,1,6,2,5,0,56,2,3,4,31,1],P:[{U:[[1,0]],C:[3,38,0,31,0]}]}]};
const iterResult=decompile(iterProgram);assert.equal(iterResult.success,true,iterResult.reason);
const iterBundled=bundled({...iterProgram,jumpKey:0,ctxBits:null});assert.equal(iterResult.output,iterBundled.out);
if (!process.env.LUAU_EXECUTABLE) {console.log('Eager VM effects: structural checks OK (Luau skipped)');process.exit(0);}
let script=programs.map(p=>`local ${p.name}=(function()\n${p.output}\nend)()`).join('\n')+`
local function traceRun(f, spec)
 local log={}
 local function record(x) table.insert(log,x) end
 local obj=setmetatable({}, {__index=function(_,k) record('index:'..k); if k=='a' then return false end; return 7 end,
   __lt=function() record('lt'); return false end})
 local function f1() record('first'); return false,nil,'extra' end
 local function f2() record('second'); return nil end
 local env=getfenv(); local prior=env.callee
 env.callee=function(v) record('old:'..tostring(v)); return v end
 local function mutate() record('mutate'); env.callee=function() record('new') end; return 'arg' end
 local result
 if spec=='discardIndex' then result=table.pack(f(obj))
 elseif spec=='discardCall' or spec=='discardOnReturn' then result=table.pack(f(f1))
 elseif spec=='swapCalls' then result=table.pack(f(f1,f2))
 elseif spec=='swapIndex' then result=table.pack(f(obj,obj))
 elseif spec=='orderAndValue' then result=table.pack(f(obj,f1))
 elseif spec=='snapshotCallee' then result=table.pack(f(mutate))
 elseif spec=='discardCompare' then result=table.pack(f(obj,obj))
 elseif spec=='discardMethod' then result=table.pack(f(obj))
 else result=table.pack(f(f1)) end
 env.callee=prior
 local values={tostring(result.n)}; for i=1,result.n do table.insert(values,tostring(result[i])) end
 return table.concat(log,','),table.concat(values,'|')
end
local references={
 discardIndex=function(obj) local x=obj.key end,
 discardCall=function(f) local x=f() end,
 discardOnReturn=function(f) local x=f(); return end,
 swapCalls=function(f,g) local a=f(); local b=g(); return b,a end,
 swapIndex=function(a,b) local x=a.a; local y=b.b; return y,x end,
 orderAndValue=function(a,f) local x=a.a; local y=f(); return x,y end,
 snapshotCallee=function(f) local c=callee; local a=f(); return c(a) end,
 discardCompare=function(a,b) local x=a<b end,
 discardMethod=function(a) local x=a.method end,
 returnMulti=function(f) local a,b,c=f(); return a,b,c end,
}
`;
for(const p of programs) script+=`do local a,b=traceRun(references.${p.name},'${p.name}'); local x,y=traceRun(${p.name},'${p.name}'); assert(a==x and b==y,${JSON.stringify(p.name)}..':'..a..'/'..b..' vs '..x..'/'..y) end\n`;
script+=`local iterPrep=(function()\n${iterResult.output}\nend)()\nlocal function setup(write) return setmetatable({}, {__iter=function() write(); return function() end end}) end\nassert(iterPrep(true,setup)==true)\n`;
script+=`local function helpers()\n${helperResult}\nend\nassert(helpers()()()==false)\n`;
script+=`local ok1=pcall(function() discardIndex(nil) end); local ok2=pcall(function() local x=nil.key end); assert(ok1==ok2 and not ok1)\n`;
// nil.key is not a legal Luau token sequence; use a variable in the reference.
script=script.replace('local x=nil.key','local n=nil; local x=n.key');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-eager-'));
try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Eager VM effects: event order, errors, false/nil and return counts matched');
