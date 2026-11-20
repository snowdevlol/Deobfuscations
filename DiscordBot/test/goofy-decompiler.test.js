'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {transform,MAX_INPUT}=require('../../Decompliers/Goofy/bot-adapter');
const {decompile}=require('../src/decomplier');
const root=path.resolve(__dirname,'../..');
const MARKER='-- Arena Goofy v11 reconstructed source; behavior not verified.\n';

test('known guard templates and helpers remain byte-for-byte unchanged',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  for(const file of ['guard-pattern.lua','guard-pattern-19.lua','guard-pattern-28.lua','guard-pattern-beta.lua','guard-pattern-beta-phi.lua']) {
    const guard=fs.readFileSync(path.join(root,'Decompliers/Goofy',file),'utf8');
    const text=helpers+guard+'\nprint("payload")\n';
    assert.deepEqual(transform(text),{mode:'formatted',source:text});
  }
});
test('tuple and adjacent check rewrites are disabled; input bounds and parse still enforced',()=>{
  for(const text of ['local check=f()\nif check then print(1) end',
    'local function pack_values(...) return {...} end\nlocal p=pack_values(f())\nreturn p[1]'])
    assert.deepEqual(transform(text),{mode:'formatted',source:text});
  assert.throws(()=>transform('x'.repeat(MAX_INPUT+1)));
  assert.throws(()=>transform('local x = ='));
});
test('installed plugin returns unchanged input and does not execute it',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-safe-test-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'out.lua'),never=path.join(dir,'never');
  const data=MARKER+`os.execute('touch ${never}')\nprint('not executed')\n`;
  fs.writeFileSync(input,data);
  const result=await decompile(input,output,{root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000});
  assert.equal(result.family,'Goofy');assert.equal(result.mode,'formatted');
  assert.equal(fs.readFileSync(output,'utf8'),data);assert.equal(fs.existsSync(never),false);
});
test('optional pass preserves main source when it fails or is skipped',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-fallback-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const goofy=require('../src/goofy'),old=goofy.runGoofy;
  goofy.runGoofy=async (_input,out)=>{fs.writeFileSync(out,'local x = = invalid');return {provider:'local',size:19};};
  t.after(()=>{goofy.runGoofy=old;});
  const {runTool}=require('../src/tools'),input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,'print(1)');
  for(const opt of [{},{skipGoofyDecompiler:true}]) {
    const r=await runTool('goofy',input,output,{...opt,tmpDir:dir,timeoutMs:10000});
    assert.equal(r.goofyReadableCandidate,undefined);assert.equal(fs.readFileSync(output,'utf8'),'local x = = invalid');
  }
});
