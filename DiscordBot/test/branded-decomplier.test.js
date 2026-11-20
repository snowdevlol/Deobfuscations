'use strict';
const test=require('node:test'); const assert=require('node:assert/strict');
const fs=require('node:fs/promises'); const path=require('node:path'); const os=require('node:os');
const {runDecomplier}=require('../src/decomplier-pipeline'); const {brandSource}=require('../src/output-branding');
const root=path.resolve(__dirname,'../..');
test('uniform Goofy header and family filename route to its static decompiler',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'branded-decompiler-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'out.lua');
  const sample=await fs.readFile(path.join(root,'GoofyScrator/results/v11-validated/obfuscated (13).deobfuscated.lua'),'utf8');
  const data=brandSource(sample,'goofy');await fs.writeFile(input,data);
  const result=await runDecomplier(input,output,{sourceFilename:'input.goofy.deobfuscated.lua',root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000});
  assert.equal(result.family,'Goofy');assert.equal(result.mode,'formatted');assert.match(await fs.readFile(output,'utf8'),/task\.defer/);assert.match(await fs.readFile(output,'utf8'),/print\("Hello World"\)/);
  assert.equal(await fs.readFile(input,'utf8'),data);
  await assert.rejects(fs.stat(path.join(dir,'decomplier-branded-input.lua')),{code:'ENOENT'});
});
test('uniform Luast header and family filename keep .decomplier routing',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'branded-luast-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.luau'),output=path.join(dir,'out.lua');
  const source=brandSource('-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)\nprint("hello")\n','luast');
  await fs.writeFile(input,source);
  const result=await runDecomplier(input,output,{sourceFilename:'input.luast.deobfuscated.luau',root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000});
  assert.equal(result.family,'Luast'); assert.equal(result.mode,'formatted');
});
test('unmarked or ambiguously named generic code is never routed by filename alone', async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'branded-decompiler-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'out.lua');await fs.writeFile(input,'print(1)');
  await assert.rejects(runDecomplier(input,output,{sourceFilename:'input.goofy.deobfuscated.lua',root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000}),{code:'DECOMPLIER_UNKNOWN'});
});
