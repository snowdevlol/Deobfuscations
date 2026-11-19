'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {inspectGoofyV13,validateInspectionReport,INSPECTION_STATUS}=require('../src/goofy');
const root=path.resolve(__dirname,'../..');
const report={status:INSPECTION_STATUS,decoded_bytes:2048,second_stage_transport_bytes:256,serialized_values:40,root_fields:8,
  bootstrap_vm:{prototypes:3,blocks:17,edges:15,unreachable_blocks:0,slots:22,referenced_slots:18},
  constant_types:{eager_string:2},tag_counts:{'138':2}};

function jobDir(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-v13-inspection-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const deps=path.join(dir,'deps');fs.mkdirSync(deps);
  const input=path.join(dir,'input.lua');fs.writeFileSync(input,'return 1');
  return {dir,deps,input,output:path.join(dir,'report.json')};
}

test('Goofy v13 inspection uses the sandbox mode and emits bounded metadata JSON only',async t=>{
  const job=jobDir(t);let invoked=false;
  const runProcess=async(command,args,options)=>{
    invoked=true;assert.equal(command,process.execPath);assert.equal(args[0],path.join(root,'DiscordBot/src/goofy-sandbox.py'));
    assert.equal(args[2],'inspect-v13');assert.equal(options.maxOutputBytes,64*1024);
    return {stdout:JSON.stringify(report),stderr:'GOOFY_SANDBOX_READY\n'};
  };
  const result=await inspectGoofyV13(job.input,job.output,{toolsRoot:root,dependenciesPath:job.deps,pythonExecutable:process.execPath,runProcess,timeoutMs:2000});
  assert.equal(invoked,true);assert.equal(result.inspectionOnly,true);assert.equal(result.inspectionStatus,INSPECTION_STATUS);
  assert.equal(fs.existsSync(job.output),true);assert.deepEqual(JSON.parse(fs.readFileSync(job.output,'utf8')),report);
  assert.equal(fs.existsSync(path.join(job.dir,'result.lua')),false);
});

test('Goofy v13 inspection rejects a report containing candidate source fields',async t=>{
  const candidate={...report,recovered_source:'print(1)'};
  assert.equal(validateInspectionReport(candidate),false);
  const job=jobDir(t);
  await assert.rejects(inspectGoofyV13(job.input,job.output,{toolsRoot:root,dependenciesPath:job.deps,pythonExecutable:process.execPath,
    runProcess:async()=>({stdout:JSON.stringify(candidate),stderr:'GOOFY_SANDBOX_READY\n'})}),{code:'GOOFY_FAILED'});
  assert.equal(fs.existsSync(job.output),false);
});

test('Goofy v13 inspection enforces the one-MiB input cap before invoking Python',async t=>{
  const job=jobDir(t);fs.writeFileSync(job.input,Buffer.alloc(1024*1024+1,0x41));let invoked=false;
  await assert.rejects(inspectGoofyV13(job.input,job.output,{toolsRoot:root,dependenciesPath:job.deps,pythonExecutable:process.execPath,runProcess:async()=>{invoked=true;}}),{code:'GOOFY_FAILED'});
  assert.equal(invoked,false);assert.equal(fs.existsSync(job.output),false);
});
