'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runLph}=require('../src/lph');
const {parseCommand}=require('../src/commands');
const {isToolCommand}=require('../src/index');
async function temporary(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lph-unit-'));try{return await fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
function prepare(dir){const bin=path.join(dir,'bin');fs.mkdirSync(bin);for(const n of ['luau','luau-ast'])fs.writeFileSync(path.join(bin,n),'mock');const input=path.join(dir,'sample.lua');fs.writeFileSync(input,'return 1');return {bin,input,output:path.join(dir,'out.luau')};}
test('.lph selects the v15 worker without changing .lur',()=>{
  assert.equal(parseCommand('.lph https://example.com/a.lua').tool.key,'lph');assert.equal(parseCommand('.lur').tool.key,'luraph');assert.ok(isToolCommand('.lph'));
});
test('bounded worker preserves raw result, including invalid source, byte for byte',async()=>temporary(async dir=>{
  const {bin,input,output}=prepare(dir),bytes=Buffer.from([0x2d,0x2d,0xff,0,0x78]);
  const result=await runLph(input,output,{tmpDir:dir,luauBinDir:bin,runProcess:async(cmd,args,opts)=>{
    assert.equal(cmd,'/usr/bin/python3.11');assert.match(args[0],/lph-sandbox\.py$/);assert.equal(opts.cleanupProcessGroup,true);assert.ok(opts.timeoutMs<=180000);
    fs.writeFileSync(path.join(args[1],'result.luau'),bytes);return {stderr:'LPH_SANDBOX_READY\n'};
  }});
  assert.equal(result.size,bytes.length);assert.deepEqual(fs.readFileSync(output),bytes);
}));
test('worker fails closed if isolation fails, timeouts, or output exceeds limit',async()=>temporary(async dir=>{
  const {bin,input,output}=prepare(dir);
  await assert.rejects(runLph(input,output,{tmpDir:dir,luauBinDir:bin,runProcess:async(_c,a)=>{fs.writeFileSync(path.join(a[1],'result.luau'),'unsafe');return {stderr:''};}}),{code:'LPH_UNAVAILABLE'});
  await assert.rejects(runLph(input,output,{tmpDir:dir,luauBinDir:bin,runProcess:async()=>{throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'});}}),{code:'ETIMEDOUT'});
  await assert.rejects(runLph(input,output,{tmpDir:dir,luauBinDir:bin,maxOutputBytes:2,runProcess:async(_c,a)=>{fs.writeFileSync(path.join(a[1],'result.luau'),'too large');return {stderr:'LPH_SANDBOX_READY\n'};}}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(output),false);
}));
test('trusted synthetic Lua reaches the actual worker inside isolation', {skip:!process.env.LPH_LUAU_BIN_DIR},async()=>temporary(async dir=>{
  const input=path.join(dir,'trusted.lua'),output=path.join(dir,'output.luau');fs.writeFileSync(input,'print("trusted hello")\n');
  const result=await runLph(input,output,{tmpDir:dir,timeoutMs:30000});assert.ok(result.size);assert.match(fs.readFileSync(output,'utf8'),/trusted hello/);
}));
test('isolation failures log only safe diagnostic labels, never worker stderr',async()=>temporary(async dir=>{
  const {bin,input,output}=prepare(dir), logs=[], original=console.error;
  console.error=message=>logs.push(message);
  try {
    await assert.rejects(runLph(input,output,{tmpDir:dir,luauBinDir:bin,runProcess:async()=>{throw Object.assign(Error('exit'),{code:'ENGINE_EXIT',exitCode:1,stderr:'unshare: unshare failed: Operation not permitted\nprivate-data'});}}),{code:'LPH_UNAVAILABLE'});
    await assert.rejects(runLph(input,output,{tmpDir:dir,luauBinDir:bin,runProcess:async()=>{throw Object.assign(Error('exit'),{code:'ENGINE_EXIT',exitCode:125,stderr:'LPH_SANDBOX_UNAVAILABLE stage=landlock errno=38\nprivate-data'});}}),{code:'LPH_UNAVAILABLE'});
    assert.deepEqual(logs,['[lph] unavailable: sandbox failed before initialization','[lph] unavailable: sandbox stage=landlock errno=38']);
    assert.equal(fs.existsSync(output),false);
  } finally {console.error=original;}
}));
