'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runXHider}=require('../src/xhider');
const {parseCommand}=require('../src/commands');
const fixture=path.resolve(__dirname,'../../XHider/tests/fixtures/fibo.lua');
async function temp(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xh-test-'));try{return await fn(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}}

test('xh command is available',()=>assert.equal(parseCommand('.xh https://example.org/a.lua').tool.key,'xhider'));
test('candidate with unknown instructions is delivered with counts',()=>temp(async dir=>{
  const out=path.join(dir,'out');
  const runProcess=async(command,args,options)=>{
    assert.equal(command,'/usr/bin/prlimit');assert.ok(args.includes('--as=6442450944'));
    assert.equal(options.cleanupProcessGroup,true);
    fs.writeFileSync(args.at(-1),'print("partial")\n');
    return {stdout:'XHIDER_MISSING_OR_UNKNOWN=3\nXHIDER_EMIT_UNKNOWN=2\n'};
  };
  const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:process.execPath},runProcess});
  assert.equal(r.xhiderMode,'candidate');assert.equal(r.xhiderMissing,3);assert.equal(r.xhiderUnknown,2);
  assert.equal(r.reviewWarning,true);assert.equal(fs.readFileSync(out,'utf8'),'print("partial")\n');
}));
test('failure or timeout returns labelled unchanged input, never a partial worker file',()=>temp(async dir=>{
  for(const code of ['ENGINE_EXIT','ETIMEDOUT']){
    const out=path.join(dir,code);
    const runProcess=async(command,args)=>{fs.writeFileSync(args.at(-1),'partial');throw Object.assign(new Error(code),{code});};
    const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:process.execPath},runProcess});
    assert.equal(r.xhiderMode,'unchanged');assert.equal(r.xhiderReason,code==='ETIMEDOUT'?'timeout':'worker_failed');
    assert.deepEqual(fs.readFileSync(out),fs.readFileSync(fixture));
  }
}));
test('missing worker returns unchanged input and output paths cannot overwrite',()=>temp(async dir=>{
  const out=path.join(dir,'out');
  const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:path.join(dir,'absent')}});
  assert.equal(r.xhiderMode,'unchanged');assert.equal(r.xhiderReason,'worker_unavailable');
  assert.deepEqual(fs.readFileSync(out),fs.readFileSync(fixture));
  await assert.rejects(runXHider(fixture,out,{tmpDir:dir}),{code:'XHIDER_FAILED'});
  await assert.rejects(runXHider(fixture,fixture,{tmpDir:dir}),{code:'XHIDER_FAILED'});
}));
