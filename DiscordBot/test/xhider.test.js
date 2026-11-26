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
test('known worker diagnostics are reported without leaking arbitrary stderr',()=>temp(async dir=>{
  for (const [stderr, expected] of [['XHIDER_REASON=NO_XHD_CONTAINER\n','no_xhd_container'],['secret from input','worker_failed']]) {
    const out=path.join(dir,expected);
    const runProcess=async()=>{throw Object.assign(new Error('failed'),{code:'ENGINE_EXIT',stderr});};
    const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:process.execPath},runProcess});
    assert.equal(r.xhiderMode,'unchanged');assert.equal(r.xhiderReason,expected);
  }
}));
test('actual XHider engine processes the known fixture or explains unsupported variant', {skip:!process.env.XHIDER_TEST_EXECUTABLE},()=>temp(async dir=>{
  const exe=process.env.XHIDER_TEST_EXECUTABLE;
  const out=path.join(dir,'candidate');
  const a=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(a.xhiderMode,'candidate');assert.equal(a.reviewWarning,true);
  assert.match(fs.readFileSync(out,'utf8'),/print\(/);
  assert.ok(Number.isInteger(a.xhiderMissing));assert.ok(Number.isInteger(a.xhiderUnknown));
  const variant=path.resolve(__dirname,'../../XHider/tests/fixtures/other_variant.lua');
  const out2=path.join(dir,'unchanged');
  const b=await runXHider(variant,out2,{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(b.xhiderMode,'unchanged');assert.equal(b.xhiderReason,'no_xhd_container');
  assert.deepEqual(fs.readFileSync(out2),fs.readFileSync(variant));
}));
test('missing worker returns unchanged input and output paths cannot overwrite',()=>temp(async dir=>{
  const out=path.join(dir,'out');
  const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:path.join(dir,'absent')}});
  assert.equal(r.xhiderMode,'unchanged');assert.equal(r.xhiderReason,'worker_unavailable');
  assert.deepEqual(fs.readFileSync(out),fs.readFileSync(fixture));
  await assert.rejects(runXHider(fixture,out,{tmpDir:dir}),{code:'XHIDER_FAILED'});
  await assert.rejects(runXHider(fixture,fixture,{tmpDir:dir}),{code:'XHIDER_FAILED'});
}));
