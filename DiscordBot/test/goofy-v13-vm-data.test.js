'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {exportGoofyV13,exportGoofyV13Candidate,runGoofyAdaptive}=require('../src/goofy');
const root=path.resolve(__dirname,'../..');
const report={schema:'goofy-v13-vm-export-v1',status:'unverified_static_candidates_not_decompiled',opcode_map:[],constants_stage_0_candidate:[],
  vm_stages:{bootstrap:{vm:{}},stage_0_candidate:{vm:{}},stage_1_candidate:{vm:{}}}};
function job(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-vm-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const deps=path.join(dir,'deps');fs.mkdirSync(deps);const input=path.join(dir,'input.lua');fs.writeFileSync(input,'return 1');
  return {dir,deps,input,output:path.join(dir,'output.lua')};
}
function runner(content){return async (_cmd,args)=>{assert.equal(args[2],'vm-v13');fs.writeFileSync(path.join(args[1],'result.vm.json'),content);return {stderr:'GOOFY_SANDBOX_READY\n',stdout:''};};}
test('VM JSON uses the isolated sandbox and returns an unverified partial',async t=>{
  const j=job(t);
  const result=await exportGoofyV13(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,runProcess:runner(JSON.stringify(report))});
  assert.equal(result.goofyVmData,true);assert.equal(result.partialKind,'vm-data');assert.equal(result.analysisStatus,'UNVERIFIED_VM_DATA');
  assert.equal(fs.existsSync(j.output),false);assert.deepEqual(JSON.parse(fs.readFileSync(result.outputPath,'utf8')),report);
});
test('VM JSON rejects malformed output, bad markers and output size violations',async t=>{
  const j=job(t);
  for(const content of ['not JSON',JSON.stringify({...report,status:'complete'})]){
    await assert.rejects(exportGoofyV13(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,runProcess:runner(content)}),{code:'GOOFY_FAILED'});
    assert.equal(fs.existsSync(j.output+'.v13.vm.json'),false);
  }
  await assert.rejects(exportGoofyV13(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,runProcess:runner(JSON.stringify(report)),maxOutputBytes:100}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(j.output+'.v13.vm.json'),false);
});

test('oversized unclassified inputs never fall back to the v11 executor',async t=>{
  const j=job(t);fs.writeFileSync(j.input,Buffer.alloc(1024*1024+1,65));
  let invoked=false;
  await assert.rejects(runGoofyAdaptive(j.input,j.output,{toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath,runProcess:async()=>{invoked=true;}}),{code:'GOOFY_FAILED'});
  assert.equal(invoked,false);assert.equal(fs.existsSync(j.output),false);
});

test('Luau candidate uses sandbox, enforces its marker and output limit',async t=>{
  const j=job(t);
  const header='-- GoofyScrator V13.3 BETA - UNVERIFIED LUAU CANDIDATE; NOT A RECOVERED PROGRAM\n';
  const mock=content=>async (_cmd,args)=>{assert.equal(args[2],'luau-v13');fs.writeFileSync(path.join(args[1],'result.candidate.luau'),content);return {stderr:'GOOFY_SANDBOX_READY\n'};};
  const options={toolsRoot:root,dependenciesPath:j.deps,pythonExecutable:process.execPath};
  const result=await exportGoofyV13Candidate(j.input,j.output,{...options,runProcess:mock(header+'do error("disabled") end\n')});
  assert.equal(result.goofyCandidateLuau,true);assert.equal(result.analysisStatus,'UNVERIFIED_LUAU_CANDIDATE');assert.match(result.outputPath,/\.luau$/);
  assert.equal(fs.existsSync(j.output+'.v13.vm.json'),false);
  await assert.rejects(exportGoofyV13Candidate(j.input,j.output,{...options,runProcess:mock('return 1')}),{code:'GOOFY_FAILED'});
  await assert.rejects(exportGoofyV13Candidate(j.input,j.output,{...options,runProcess:mock(header+'x'.repeat(200)),maxOutputBytes:100}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(j.output+'.v13.candidate.luau'),false);
});
