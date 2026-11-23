'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {decompileLuauBytecode}=require('../src/luau-bytecode');const {parseCommand}=require('../src/commands');const {validateFilename}=require('../src/download');
const root=path.join(__dirname,'fixtures/luau-bytecode');
test('explicit .lbc command permits binary filenames only for Luau bytecode requests',()=>{
 assert.equal(parseCommand('.lbc').tool.key,'luau-bytecode');
 for(const name of ['script.bin','script.luauc']) {assert.throws(()=>validateFilename(name));assert.throws(()=>validateFilename(name,{allowBytecode:true}));assert.equal(validateFilename(name,{allowBytecode:true,allowLuauBytecode:true}),name);}
});
test('real decompiler handles three official Luau v14 synthetic bytecode files without executing them',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'arena-lbc-'));
 try {for(const name of ['basic','loop','closure']){
   const target=path.join(dir,name+'.luau');const result=await decompileLuauBytecode(path.join(root,name+'.luauc'),target,{tmpDir:dir,timeoutMs:15000});
   assert.equal(result.bytecodeVersion,14);assert.equal(result.syntax,'luau');assert.equal(result.hasWarnings,false);
   const out=await fs.readFile(target,'utf8');assert.ok(out.length>10);
   // Execute only our checked-in, trusted synthetic source and output; this is
   // test-only and does not execute any submitted bytecode.
   const original=await fs.readFile(path.join(root,name+'.luau'),'utf8');
   const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
   try {await state.loadstring(`local beforePrints,afterPrints={},{}\nlocal function before() local print=function(...) table.insert(beforePrints,table.pack(...)) end\n${original}\nend\nlocal function after() local print=function(...) table.insert(afterPrints,table.pack(...)) end\n${out}\nend\nlocal a,b=table.pack(before()),table.pack(after());assert(a.n==b.n);for i=1,a.n do assert(a[i]==b[i]) end;assert(#beforePrints==#afterPrints);for i=1,#beforePrints do assert(beforePrints[i].n==afterPrints[i].n);for j=1,beforePrints[i].n do assert(beforePrints[i][j]==afterPrints[i][j]) end end`, '=trusted-synthetic',true)();}
   finally {state.destroy();}
 }} finally {await fs.rm(dir,{recursive:true,force:true});}
});
test('invalid, truncated, trailing and oversized bytecode fail closed and preserve previous output',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'arena-lbc-'));const source=await fs.readFile(path.join(root,'basic.luauc'));
 try {const input=path.join(dir,'input'),output=path.join(dir,'output');
   for(const bytes of [Buffer.from('print("text")'),Buffer.from([255,0,0]),source.subarray(0,8),Buffer.concat([source,Buffer.from([1,2,3])]),Buffer.alloc(4*1024*1024+1,14)]){
     await fs.writeFile(input,bytes);await fs.writeFile(output,'prior');
     await assert.rejects(decompileLuauBytecode(input,output,{tmpDir:dir,timeoutMs:5000}),{code:'LUAU_BYTECODE_FAILED'});
     assert.equal(await fs.readFile(output,'utf8'),'prior');
   }
   await fs.writeFile(input,source);await assert.rejects(decompileLuauBytecode(input,input,{tmpDir:dir}),{code:'LUAU_BYTECODE_FAILED'});assert.deepEqual(await fs.readFile(input),source);
   await assert.rejects(decompileLuauBytecode(input,output,{tmpDir:dir,runProcess:async()=>{throw new Error('timeout');}}),{code:'LUAU_BYTECODE_FAILED'});assert.equal(await fs.readFile(output,'utf8'),'prior');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
