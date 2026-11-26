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
test('only the generated trailing opcode footer is removed',()=>temp(async dir=>{
  const out=path.join(dir,'footer');
  const source='local text = [[-- unresolved pc=1 opcode=AA operand=000000]]\n-- useful comment\nprint(text)\n-- unresolved pc=1 opcode=AA operand=000000\n';
  const runProcess=async(_command,args)=>{fs.writeFileSync(args.at(-1),source);return {stdout:'XHIDER_MISSING_OR_UNKNOWN=1\nXHIDER_EMIT_UNKNOWN=0\n'};};
  const result=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:process.execPath},runProcess});
  assert.equal(result.xhiderMissing,1);
  const text=fs.readFileSync(out,'utf8');
  assert.match(text,/\[\[-- unresolved pc=1 opcode=AA operand=000000\]\]/);
  assert.match(text,/-- useful comment/);
  assert.equal((text.match(/-- unresolved pc=/g)||[]).length,1);
}));
test('partial image output is explicitly identified',()=>temp(async dir=>{
  const output=path.join(dir,'partial');
  const runProcess=async (_cmd,args)=>{fs.writeFileSync(args.at(-1),'-- raw image only\n');return {stdout:'XHIDER_PARTIAL_IMAGE=1\nXHIDER_MISSING_OR_UNKNOWN=12\nXHIDER_EMIT_UNKNOWN=0\n'};};
  const result=await runXHider(fixture,output,{tmpDir:dir,paths:{xhiderExecutable:process.execPath},runProcess});
  assert.equal(result.xhiderMode,'partial_image');assert.equal(result.xhiderMissing,12);assert.equal(result.reviewWarning,true);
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
test('actual XHider engine handles candidate, partial and unsupported inputs', {skip:!process.env.XHIDER_TEST_EXECUTABLE},()=>temp(async dir=>{
  const exe=process.env.XHIDER_TEST_EXECUTABLE;
  const out=path.join(dir,'candidate');
  const a=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(a.xhiderMode,'candidate');assert.equal(a.reviewWarning,true);
  assert.match(fs.readFileSync(out,'utf8'),/print\(/);
  assert.ok(Number.isInteger(a.xhiderMissing));assert.ok(Number.isInteger(a.xhiderUnknown));
  const variant=path.resolve(__dirname,'../../XHider/tests/fixtures/other_variant.lua');
  const out2=path.join(dir,'quoted');
  const b=await runXHider(variant,out2,{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(b.xhiderMode,'candidate');assert.equal(b.xhiderMissing,1);
  assert.match(fs.readFileSync(out2,'utf8'),/print\("hi"\)/);
  assert.doesNotMatch(fs.readFileSync(out2,'utf8'),/-- unresolved pc=/);
  assert.doesNotMatch(fs.readFileSync(out2,'utf8'),/base64=|Static evidence follows/);
  const unsupported=path.join(dir,'unsupported.lua');fs.writeFileSync(unsupported,'return 0');
  const c=await runXHider(unsupported,path.join(dir,'unchanged'),{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(c.xhiderMode,'unchanged');assert.equal(c.xhiderReason,'no_xhd_container');
  assert.deepEqual(fs.readFileSync(c.outputPath),fs.readFileSync(unsupported));
  const nested=path.resolve(__dirname,'../../XHider/tests/fixtures/direct_basic_b1.lua');
  const nestedResult=await runXHider(nested,path.join(dir,'nested.lua'),{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(nestedResult.xhiderMode,'candidate'); assert.equal(nestedResult.xhiderMissing,1);
  const nestedSource=fs.readFileSync(nestedResult.outputPath,'utf8');
  assert.equal(nestedSource,fs.readFileSync(path.resolve(__dirname,'../../XHider/Samples/comparison/basic-b1-fibo.cleaned.lua'),'utf8'));
  assert.match(nestedSource,/while \(v2\) <= \(10000\)/);
  // Compare static structure to the independent basic-mode candidate; this
  // checks the lifter's emitted shape, not behavioral equivalence.
  const parse=require('luaparse').parse;
  const basicSource=fs.readFileSync(path.resolve(__dirname,'../../XHider/Samples/comparison/fibo.candidate.lua'),'utf8');
  assert.deepEqual(parse(nestedSource,{luaVersion:'5.1',comments:false}),parse(basicSource,{luaVersion:'5.1',comments:false}));
  {
    const input=path.resolve(__dirname,'../../XHider/tests/fixtures/direct_basic_1.lua');
    const result=await runXHider(input,path.join(dir,'multi.lua'),{tmpDir:dir,paths:{xhiderExecutable:exe}});
    const source=fs.readFileSync(result.outputPath,'utf8');
    assert.equal(result.xhiderMode,'candidate'); assert.equal(result.xhiderMissing,2);
    assert.equal(source,fs.readFileSync(path.resolve(__dirname,'../../XHider/Samples/comparison/direct-basic.cleaned.lua'),'utf8'));
    assert.match(source,/pcall\(function/); assert.match(source,/loadstring/);
    assert.ok(source.includes('https://github.com/TlDinhKhoi/Util/raw/refs/heads/main/ThongBao/ApiNoEncodeDuyBeo'));
    assert.doesNotMatch(source,/-- unresolved pc=/);
  }
  {
    const input=path.resolve(__dirname,'../../XHider/Samples/synthetic/link.synthetic.lua');
    const result=await runXHider(input,path.join(dir,'synthetic-link.lua'),{tmpDir:dir,paths:{xhiderExecutable:exe}});
    const source=fs.readFileSync(result.outputPath,'utf8');
    assert.equal(result.xhiderMode,'candidate'); assert.equal(result.xhiderMissing,0);
    assert.match(source,/print\("https:\/\/example\.invalid\/library\.lua\?version=2&mode=test"\)/);
  }
  const truncated=path.join(dir,'truncated.lua');
  fs.writeFileSync(truncated,fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/direct_basic_1.lua'),'utf8').replace(/(XHD:).{20}/,'$1!!!!!'));
  const bad=await runXHider(truncated,path.join(dir,'truncated.out'),{tmpDir:dir,paths:{xhiderExecutable:exe}});
  assert.equal(bad.xhiderMode,'unchanged');assert.deepEqual(fs.readFileSync(bad.outputPath),fs.readFileSync(truncated));
}));
test('missing worker returns unchanged input and output paths cannot overwrite',()=>temp(async dir=>{
  const out=path.join(dir,'out');
  const r=await runXHider(fixture,out,{tmpDir:dir,paths:{xhiderExecutable:path.join(dir,'absent')}});
  assert.equal(r.xhiderMode,'unchanged');assert.equal(r.xhiderReason,'worker_unavailable');
  assert.deepEqual(fs.readFileSync(out),fs.readFileSync(fixture));
  await assert.rejects(runXHider(fixture,out,{tmpDir:dir}),{code:'XHIDER_FAILED'});
  await assert.rejects(runXHider(fixture,fixture,{tmpDir:dir}),{code:'XHIDER_FAILED'});
}));
