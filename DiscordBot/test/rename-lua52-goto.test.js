'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {runTool}=require('../src/tools');const {detectSyntax}=require('../src/lua-formatter');const {renameRegistersSemantically}=require('../src/semantic-renamer');
test('rename supports Lua 5.2 goto and keeps labels and lexical bindings intact',async()=>{
 const source=`local v1 = 0\nlocal total = 0\n::again::\nv1 = v1 + 1\ndo local v2 = v1 * 2; total = total + v2 end\nif v1 < 4 then goto again end\nreturn total\n`;
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'goto-rename-'));
 try{const input=path.join(dir,'in.lua'),output=path.join(dir,'out.lua');await fs.writeFile(input,source);const result=await runTool('rename',input,output,{tmpDir:dir});const renamed=await fs.readFile(output,'utf8');
 assert.equal(result.syntax,'lua52');assert.equal(detectSyntax(renamed),'lua52');assert.match(renamed,/::again::/);assert.match(renamed,/goto again/);assert.doesNotMatch(renamed,/\bv1\b/);
 const {LuaFactory}=require('wasmoon');const lua=await new LuaFactory().createEngine();try {const values=await lua.doString(`local function before()\n${source}\nend\nlocal function after()\n${renamed}\nend\nreturn before()==after() and before()==20`);assert.equal(values,true);}finally{lua.global.close();}
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('goto in strings/comments is not Lua 5.2; invalid labels are not rewritten',()=>{
 assert.equal(detectSyntax('local v1="goto label" -- ::label::\nreturn v1'),'lua51');
 const invalid='local v1 = 1\ngoto missing\nreturn v1';assert.equal(renameRegistersSemantically(invalid),invalid);
});
test('typed Luau with compound writes and interpolation remains Luau and preserves behavior',async()=>{
 const source='local v1: number = 4\nv1 += 3\nreturn `value={v1}`';const renamed=renameRegistersSemantically(source);
 assert.equal(detectSyntax(renamed),'luau');assert.match(renamed,/Variable1/);assert.doesNotMatch(renamed,/\bv1\b/);
 const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();try{await state.loadstring(`local function before()\n${source}\nend\nlocal function after()\n${renamed}\nend\nassert(before()==after() and before()=="value=7")`,'=trusted-synthetic',true)();}finally{state.destroy();}
});
test('explicit rename handles Luau decompiler local_N names, lexical shadowing and literal fields',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'luau-local-rename-'));
 try{const input=path.join(dir,'in.luau'),output=path.join(dir,'out.luau');
 const source=`local local_1: number = 3\nlocal t={local_1=9}\nlocal function f(local_1: number) return local_1 + t.local_1 end\nreturn f(local_1), t.local_1, "local_1"`;
 await fs.writeFile(input,source);const result=await runTool('rename',input,output,{tmpDir:dir});const out=await fs.readFile(output,'utf8');
 assert.equal(result.syntax,'luau');assert.doesNotMatch(out,/local local_1:/);assert.match(out,/t\.local_1/);assert.match(out,/"local_1"/);
 const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();try{await state.loadstring(`local function a()\n${source}\nend\nlocal function b()\n${out}\nend\nlocal x,y,z=a();local p,q,r=b();assert(x==p and y==q and z==r and x==12)`,'=trusted',true)();}finally{state.destroy();}
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
