'use strict';
// User samples are optional, not distributed in this repository. The emitted
// print is an observation in a simulated environment, not proof of equivalence.
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), crypto=require('node:crypto');
const {runDump}=require('../src/tools');
const dir=process.env.TAMPER_SAMPLE_DIR;
for (const [name,hash] of [
  ['output2.snowveil.txt','44657a5177e27086ae93922fab2d1c853324168bb7db7bc71b5cee23c853b0d5'],
  ['output3.snowveil.txt','b9bdee4115b8d6a3494f02cbe6e97a22925f6be24efdd0411ce381084f79832c'],
]) test(`SnowVeil v3.9 user sample ${name} produces observed print under mock`,{skip:!dir,timeout:30000},async t=>{
  const input=path.join(dir,name);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),hash);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-snow39-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  for(const mode of ['default','luau','compat']) {
    const output=path.join(tmp,mode+'.luau');
    const options={timeoutMs:12000};
    if(mode==='luau') options.runtime='luau';
    if(mode==='compat') options.compat=true;
    const result=await runDump(input,output,options);
    const trace=fs.readFileSync(output,'utf8');
    assert.equal(result.stats.diagnostics.status,'completed');
    assert.equal(result.stats.diagnostics.outputLimit,false);
    assert.match(trace,/Roblox values and proxy returns are simulated/);
    assert.match(trace,/Path2D uses a simulated two-point offset-only cubic curve/);
    assert.match(trace,/print\("v3\.9 passed lmao"\)/);
    if(mode==='compat') assert.match(trace,/COMPAT: debug\.info/);
  }
});
