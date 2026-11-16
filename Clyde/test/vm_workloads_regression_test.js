'use strict';
// Hand-assembled trusted VM programs vs independent Luau source references.
// The user's protected script and its lift are never executed.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler');
const {liftProgram:bundled}=require('../../Tests/Clyde/deob/clyde/lift2');
function asm(items){const labels=new Map();let pc=0;for(const x of items)if(typeof x==='string')labels.set(x,pc);else pc+=x.length;return items.flatMap(x=>typeof x==='string'?[]:x.map(y=>typeof y==='string'?labels.get(y):y));}
const counter={K:[],code:[35,1,31,1],protos:[{nParams:1,C:[35,1,35,2,35,3,31,3],P:[
 {nParams:1,U:[[1,0]],C:[37,0,5,0,9,38,0,37,0,31,1]},
 {nParams:1,U:[[1,0]],C:[37,0,5,0,10,38,0,37,0,31,1]},
 {U:[[1,0]],C:[37,0,31,1]},
]}]};
const fibonacci={K:['coroutine','create','yield',0,1],code:[35,1,31,1],protos:[{nParams:1,C:[7,0,4,1,28,35,1,30,1,31,1],P:[
 {U:[[1,0]],C:asm([[4,3],[6,0],[4,4],[6,1],[4,3],[6,2],
 'loop',[5,2],[37,0],[18],[33,'done'],[7,0],[4,2],[28],[5,0],[30,1],[34,1],
 [5,1],[6,3],[5,0],[5,1],[9],[6,1],[5,3],[6,0],[5,2],[4,4],[9],[6,2],[32,'loop'],
 'done',[31,0]])},
]}]};
const retry={K:[1,'pcall','task','wait',0.1],code:[35,1,31,1],protos:[{nParams:2,C:asm([
 [4,0],[6,2],[1],[6,3], 'loop',[5,2],[5,1],[19],[33,'done'],
 [7,1],[5,0],[5,2],[39,2,2],[6,4],[6,5],[5,5],[33,'failed'],[5,4],[5,2],[31,2],
 'failed',[5,4],[6,3],[7,2],[4,3],[28],[4,4],[5,2],[11],[30,1],[34,1],
 [5,2],[4,0],[9],[6,2],[32,'loop'], 'done',[1],[5,3],[31,2],
])}]};
const names=['counter','fibonacci','retry'], programs=[counter,fibonacci,retry], outputs=[];
for(let i=0;i<programs.length;i++){const p=programs[i],r=decompile(p),b=bundled({...p,jumpKey:0,ctxBits:null});assert.equal(r.success,true,names[i]+': '+r.reason);assert.equal(b.bad,null,b.bad);assert.equal(r.output,b.out);outputs.push(r.output);}
if(!process.env.LUAU_EXECUTABLE){console.log('VM workloads: structural checks OK (Luau skipped)');process.exit(0);}
let script=names.map((n,i)=>`local ${n}=(function()\n${outputs[i]}\nend)()`).join('\n')+`
local function refCounter(n)
 local function inc(v) n=n+v;return n end
 local function dec(v) n=n-v;return n end
 local function read() return n end
 return inc,dec,read
end
local function counterTrace(make)
 local a,b,c=make(10);local x={a(4),b(3),a(1),c(),b(7),c()};return table.concat(x,',')
end
assert(counterTrace(counter)==counterTrace(refCounter))
local function refFibonacci(n)
 return coroutine.create(function()
  local a,b,i=0,1,0
  while i<n do coroutine.yield(a);a,b=b,a+b;i=i+1 end
 end)
end
local function fibTrace(make,n)
 local co=make(n);local out={};while coroutine.status(co)~='dead' do
  local ok,v=coroutine.resume(co);assert(ok);if v~=nil then table.insert(out,v) end
 end;return table.concat(out,',')
end
for n=0,12 do assert(fibTrace(fibonacci,n)==fibTrace(refFibonacci,n)) end
local function refRetry(fn,limit)
 local last=nil;for attempt=1,limit do local ok,value=pcall(fn,attempt)
  if ok then return value,attempt end;last=value;task.wait(0.1*attempt)
 end;return nil,last
end
local waits={};task={wait=function(x) table.insert(waits,x) end}
local function retryTrace(f,limit,succeed)
 waits={};local seen={};local function callback(i)
  table.insert(seen,i);if i==succeed then return false,nil,'ignored' end;error('failure'..i,0)
 end
 local out=table.pack(f(callback,limit));return table.concat(seen,','),table.concat(waits,','),out.n,tostring(out[1]),tostring(out[2])
end
for limit=0,5 do for success=1,6 do
 local a,b,c,d,e=retryTrace(refRetry,limit,success)
 local A,B,C,D,E=retryTrace(retry,limit,success)
 assert(a==A and b==B and c==C and d==D and e==E,'retry '..limit..':'..success..' '..a..'/'..A..' '..b..'/'..B..' '..d..'/'..D..' '..e..'/'..E)
end end
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-vm-workloads-'));try{const file=path.join(dir,'test.luau');fs.writeFileSync(file,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('VM workloads: shared counter, coroutine Fibonacci and retry traces matched');
