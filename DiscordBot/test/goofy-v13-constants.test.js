'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {extractGoofyV13Constants,runGoofyAdaptive}=require('../src/goofy');
const root=path.resolve(__dirname,'../..');
const header='GOOFY V13.3 - PARTIAL UNVERIFIED CANDIDATE CONSTANTS\n';
function job(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-constants-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const deps=path.join(dir,'deps');fs.mkdirSync(deps);
  const input=path.join(dir,'input.lua');fs.writeFileSync(input,'return 1');
  return {dir,deps,input,output:path.join(dir,'output.lua')};
}
test('v13 constants use sandbox and return one clearly marked partial result',async t=>{
  const j=job(t);
  const result=await extractGoofyV13Constants(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,
    runProcess:async (_cmd,args)=>{assert.equal(args[2],'constants-v13');fs.writeFileSync(path.join(args[1],'result.constants.txt'),header+'L1: candidate string\n');return {stderr:'GOOFY_SANDBOX_READY\n',stdout:''};}});
  assert.equal(result.partialAnalysis,true);assert.equal(result.goofyCandidateConstants,true);
  assert.equal(result.analysisStatus,'UNVERIFIED_CONSTANTS');assert.equal(result.partialKind,'constants');
  assert.ok(fs.readFileSync(result.outputPath,'utf8').startsWith(header));assert.equal(fs.existsSync(j.output),false);
});
test('recognized v13 extraction failure does not fall back to the execution-based v11 engine',async t=>{
  const j=job(t);
  await assert.rejects(runGoofyAdaptive(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,
    runProcess:async()=>{throw Object.assign(new Error('synthetic failure'),{stderr:'GOOFY_SANDBOX_READY\nCandidate constant extraction failed or is unsupported.\n'});}}),{code:'GOOFY_FAILED'});
  assert.equal(fs.existsSync(j.output),false);assert.equal(fs.existsSync(j.output+'.v13.constants.txt'),false);
});
test('missing marker or oversized output fails closed',async t=>{
  const j=job(t);
  for(const text of ['not a constants report',header+'x'.repeat(100)]){
    await assert.rejects(extractGoofyV13Constants(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,maxOutputBytes:80,
      runProcess:async (_cmd,args)=>{fs.writeFileSync(path.join(args[1],'result.constants.txt'),text);return {stderr:'GOOFY_SANDBOX_READY\n'};}}),{code:'GOOFY_FAILED'});
    assert.equal(fs.existsSync(j.output+'.v13.constants.txt'),false);
  }
});
test('Luau-annotated private v13 sample runs the static sandbox path',
  {skip:!process.env.GOOFY_V13_SAMPLE||!process.env.GOOFY_DEPS||process.getuid?.()===0,timeout:30000},async t=>{
    const j=job(t);
    const source=fs.readFileSync(process.env.GOOFY_V13_SAMPLE);
    fs.writeFileSync(j.input,Buffer.concat([Buffer.from('type FixtureAlias = number\n'),source]));
    const result=await runGoofyAdaptive(j.input,j.output,{timeoutMs:25000});
    assert.equal(result.goofyCandidateLuau,true);
    assert.match(result.outputPath,/\.luau$/);
    assert.ok(fs.readFileSync(result.outputPath,'utf8').startsWith('-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE'));
    assert.equal(fs.existsSync(j.output+'.v13.vm.json'),false);
  });

test('external v13 sample returns structured Luau candidate without JSON',
  {skip:!process.env.GOOFY_V13_SAMPLE||!process.env.GOOFY_DEPS||process.getuid?.()===0,timeout:30000},async t=>{
    const j=job(t);
    const result=await runGoofyAdaptive(process.env.GOOFY_V13_SAMPLE,j.output,{timeoutMs:25000});
    assert.equal(result.goofyCandidateLuau,true);assert.equal(fs.existsSync(j.output),false);
    assert.match(result.outputPath,/\.luau$/);
    assert.ok(fs.readFileSync(result.outputPath,'utf8').startsWith('-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE'));
    assert.equal(fs.existsSync(j.output+'.v13.vm.json'),false);
  });
