'use strict';
// Trusted synthetic programs. Verifies the *pipeline*, not just helper text.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {liftProgram}=require('../clyde/lift2');
const {liftProgram:mirrored}=require('../../Tests/Clyde/deob/clyde/lift2');
const {renderHelpers,OPS}=require('../clyde/inner_vm/arithmetic');
const ids=Object.values(OPS).map(([id])=>id), programs=[];
for(const mode of ['live','captured']) for(const id of ids){
 const input={K:[9,2],code:[4,0,4,1,id,31,1],protos:[],jumpKey:0,ctxBits:null,arithmeticMode:mode};
 const r=liftProgram(input),m=mirrored(input);assert.equal(r.bad,null,r.bad);assert.equal(m.bad,null,m.bad);
 assert.match(r.out,new RegExp('local function __clyde_vm_op'+id+'\\b'),`${mode}/${id}: live helper was removed`);
 assert.equal(r.out,m.out,`${mode}/${id}: mirror differs`);
 programs.push({mode,id,lift:r.out,reference:renderHelpers(new Set([id]),mode,[])+'return __clyde_vm_op'+id+'(9, 2)'});
}
if(!process.env.LUAU_EXECUTABLE){console.log('Arithmetic observability: structural checks OK (runtime skipped)');process.exit(0);}
let script=`local environment=getfenv()\nlocal builtinType, builtinMath=type,math\nlocal log={}\nlocal function monitored(v) table.insert(log,'type:'..builtinType(v)); return builtinType(v) end\nlocal function run(f)\n table.clear(log); environment.type=monitored; environment.math=setmetatable({floor=function(x) table.insert(log,'floor:'..tostring(x)); return builtinMath.floor(x) end},{__index=builtinMath})\n local ok,v=pcall(f); local trace=table.concat(log,','); environment.type=builtinType; environment.math=builtinMath; return ok,v,trace\nend\n`;
for(const {mode,id,lift,reference} of programs){script+=`do\nlocal function reference()\n${reference}\nend\nlocal function output()\n${lift}\nend\nlocal ok,a,x=run(reference); local yes,b,y=run(output); assert(ok==yes and a==b and x==y,${JSON.stringify(mode+'/'+id)}..':'..tostring(a)..'/'..tostring(b)..' '..x..'/'..y)\nend\n`;}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-arith-observe-'));
try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Arithmetic observability: all 8 helpers match reference calls in live and captured modes');
