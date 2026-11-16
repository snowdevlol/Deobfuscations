'use strict';
// Trusted canonical instructions and handwritten VM-protocol reference only.
const assert=require('node:assert/strict');
const fs=require('node:fs'); const os=require('node:os'); const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler');
const {lowerGenericLoops}=require('../clyde/generic-loops');
const bundled=require('../../Tests/Clyde/deob/clyde/generic-loops');
function asm(items) {const labels=new Map();let pc=0;for(const x of items) if(typeof x==='string') labels.set(x,pc); else pc+=x.length;return items.flatMap(x=>typeof x==='string'?[]:x.map(y=>typeof y==='string'?labels.get(y):y));}
const body=asm(['head',[53,2,'cleanup'],[6,5],[6,4],[5,4],[3],[16],[33,'consume'],[32,'head'],
 'consume',[5,3],[5,4],[5,5],[30,2],[34,1],[32,'head'],'cleanup',[34,5],[31,0]]);
const program={K:[],code:[35,1,31,1],protos:[{nParams:4,C:[5,0,5,1,5,2,...body.map((x,i)=>x)]}]};
// The assembler labels are relative to body; relocate all control targets by 6.
const code=program.protos[0].C; for(let i=6;i<code.length;) {const op=code[i], count=({53:2,6:1,5:1,33:1,32:1,30:1,34:1,31:1})[op]||0;if(op===53) code[i+2]+=6; else if(op===32||op===33) code[i+1]+=6;i+=1+count;}
const lowered=lowerGenericLoops(code,[]);assert(lowered,'branching loop must be lowered');assert.deepEqual(bundled.lowerGenericLoops(code,[]),lowered);
const output=decompile(program);assert.equal(output.success,true,output.reason);
// An external entry bypassing iterator-triple initialization is unsafe.
const external=asm([[32,'inside'],[5,0],[5,1],[5,2],'head',[53,2,'cleanup'],'inside',[34,2],[32,'head'],'cleanup',[34,5],[31,0]]);
assert.equal(lowerGenericLoops(external,[]),null);
// Escaping a body bypasses the VM's triple cleanup; reject even if balanced.
const escape=asm([[5,0],[5,1],[5,2],'head',[53,2,'cleanup'],[34,2],[32,'after'],[32,'head'],'cleanup',[34,5],'after',[31,0]]);
assert.equal(lowerGenericLoops(escape,[]),null);
// Nested TFORs and unreachable edges into the middle are deliberately rejected.
const nested=asm([[5,0],[5,1],[5,2],'outer',[53,2,'outerCleanup'],[34,2],[5,0],[5,1],[5,2],
 'inner',[53,1,'innerCleanup'],[34,1],[32,'inner'],'innerCleanup',[34,4],[32,'outer'],
 'outerCleanup',[34,5],[31,0]]);
assert.equal(lowerGenericLoops(nested,[]),null);
const unreachable=asm([[32,'entry'],[32,'inside'],'entry',[5,0],[5,1],[5,2],
 'head',[53,2,'cleanup'],'inside',[34,2],[32,'head'],'cleanup',[34,5],[31,0]]);
assert.equal(lowerGenericLoops(unreachable,[]),null);
// Unequal stack depths at a branch join must be rejected.
const mismatch=asm([[5,0],[5,1],[5,2],'head',[53,2,'cleanup'],[34,2],[2],[33,'join'],[2],'join',[32,'head'],'cleanup',[34,5],[31,0]]);
assert.equal(lowerGenericLoops(mismatch,[]),null);
if(!process.env.LUAU_EXECUTABLE){console.log('Iterator branching regression: structural OK (runtime skipped)');process.exit(0);}
const script=`local actual=(function()\n${output.output}\nend)()\n`+`
local function reference(it,state,control,consume)
  while true do
    local k,v = it(state,control)
    if k == nil then break end
    control=k
    if k ~= false then consume(k,v) end
  end
end
local function run(loop, it, state, control)
  local out={}; loop(it,state,control,function(k,v) table.insert(out,tostring(k)..':'..tostring(v)) end); return table.concat(out,',')
end
local function mk()
  return function(_,key) if key==nil then return false,'skip' elseif key==false then return 0,nil elseif key==0 then return 2,'last' end end
end
assert(run(actual,mk(),nil,nil)==run(reference,mk(),nil,nil))
assert(run(actual,mk(),nil,nil)=='0:nil,2:last')
local t={'a','b','c'}
local a,b,c=ipairs(t); local d,e,f=ipairs(t)
assert(run(actual,a,b,c)==run(reference,d,e,f))
local table1={one=1}; local x,y,z=pairs(table1); local X,Y,Z=pairs(table1)
assert(run(actual,x,y,z)==run(reference,X,Y,Z))
local callable=setmetatable({}, {__call=function(_,state,key) return mk()(state,key) end})
assert(run(actual,callable,nil,nil)==run(reference,callable,nil,nil))
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-it-branch-'));try{const file=path.join(dir,'test.luau');fs.writeFileSync(file,script);const run=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});assert.equal(run.status,0,run.stderr||run.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Iterator branching regression: original VM-protocol behavior matched');
