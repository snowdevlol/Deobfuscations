'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {runGoofyEnv}=require('../src/goofy-env');
const {parseCommand}=require('../src/commands');
const {assertToolAllowed}=require('../src/safe-mode');
const root=path.resolve(__dirname,'../..');
const sampleReport={kind:'psu-environment-observation',partial:true,trace:{kind:'arena-env-trace',trace:{events:[]},stats:{},diagnostics:{status:'runtime_error',error:'test guard'},observationComplete:false,renderedTrace:'print(\"test\")\n'}};
async function makeFiles(t) {const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gof14-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const input=path.join(dir,'input.luau'),output=path.join(dir,'output.luau');await fs.writeFile(input,'print("test")');return {input,output};}
test('Goofy logger uses sandbox and returns only an honest observation, not recovered code',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
 const r=await runGoofyEnv(input,output,{runProcess:async(cmd,args,opts)=>{assert.ok(args.includes('--unshare-all'));assert.ok(args.includes('--clearenv'));assert.ok(args.includes('--disable-userns'));assert.ok(args.includes('/app/runner.js'));assert.equal(opts.input.toString(),'print("test")');return {stdout:JSON.stringify(sampleReport)}}},{toolsRoot:root});
 const d=await fs.readFile(output,'utf8');assert.match(d,/NOT deobfuscated source/);assert.match(d,/Observation complete: no/);assert.match(d,/Runtime error: test guard/);assert.match(d,/print\(\"test\"\)/);assert.equal(require('../src/luau-syntax').parseLuau(d).ok,true);assert.equal(r.observationStatus,'runtime_error');
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('missing isolation fails closed, same path is refused, safe mode blocks the logger',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/missing/bwrap';
 try {await assert.rejects(runGoofyEnv(input,output,{runProcess:async()=>assert.fail('must not run')},{toolsRoot:root}),{code:'PSU_LOGGER_UNAVAILABLE'});await assert.rejects(fs.stat(output),{code:'ENOENT'});await assert.rejects(runGoofyEnv(input,input),{code:'GOOFY_ENV_FAILED'});assert.throws(()=>assertToolAllowed('goofyenv',{SAFE_MODE:'1'}),{code:'SAFE_MODE'});assert.equal(parseCommand('.gof14 example').tool.key,'goofyenv');}finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('real sandbox records a simulated call and reports runtime errors', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try{await fs.writeFile(input,'game:GetService("Players")\nerror("stopped")');const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const d=await fs.readFile(output,'utf8');assert.equal(r.observationStatus,'runtime_error');assert.match(d,/Observation complete: no/);assert.match(d,/game:GetService\(\"Players\"\)/);assert.equal(require('../src/luau-syntax').parseLuau(d).ok,true);}finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('broken trace and multiline diagnostics cannot invalidate or escape the output',()=>{
 const {renderObservation}=require('../src/goofy-env');
 const data=renderObservation({diagnostics:{status:'runtime_error',error:'guard\nprint("injected")'},observationComplete:false,trace:{events:[]},renderedTrace:'local =\nprint("observed")\n'});
 assert.match(data.source,/rendered as comments/);
 assert.match(data.source,/-- local =/);
 assert.match(data.source,/-- print\("observed"\)/);
 assert.doesNotMatch(data.source,/\nprint\("injected"\)/);
 assert.equal(require('../src/luau-syntax').parseLuau(data.source).ok,true);
});
test('timeout returns an honest status-only Luau file, without fabricating a trace',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {const r=await runGoofyEnv(input,output,{runProcess:async()=>{throw Object.assign(new Error('timed out'),{code:'ETIMEDOUT'});}},{toolsRoot:root});const data=await fs.readFile(output,'utf8');assert.equal(r.observationStatus,'timeout');assert.match(data,/Observation complete: no/);assert.match(data,/no trace was returned/);assert.match(data,/Recorded events: 0/);assert.equal(require('../src/luau-syntax').parseLuau(data).ok,true);}finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('observation exposes unavailable loop instrumentation and scheduler limitations',()=>{
 const {renderObservation}=require('../src/goofy-env');const data=renderObservation({diagnostics:{status:'runtime_error',taskYielded:true,taskErrors:1,pendingTasks:2,schedulerLimit:true,loopGuard:{instrumented:false,reason:'unavailable'}},observationComplete:false,trace:{events:[]},renderedTrace:'-- trace'}).source;
 assert.match(data,/Yielded simulated task not resumed: yes/);assert.match(data,/Simulated task errors: 1/);assert.match(data,/Pending simulated tasks: 2/);assert.match(data,/Reported limits: schedulerLimit/);assert.match(data,/Loop instrumentation: not enabled \(unavailable\)/);
});
test('real sandbox keeps observations before stopping an infinite loop', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:20000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {await fs.writeFile(input,'print("before loop")\nwhile true do end');const r=await runGoofyEnv(input,output,{timeoutMs:10000},{toolsRoot:root});const data=await fs.readFile(output,'utf8');assert.equal(r.observationStatus,'loop_budget');assert.match(data,/Loop instrumentation: enabled/);assert.match(data,/before loop/);assert.equal(require('../src/luau-syntax').parseLuau(data).ok,true);} finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('Goofyscator logger command is an alias of the isolated observation backend',()=>{
 const parsed=parseCommand('.gofenv https://example.org/sample.lua');
 assert.equal(parsed.tool.key,'goofyenv');
 assert.equal(parsed.tool.outputExtension,'.luau');
 assert.equal(parseCommand('.gof14 https://example.org/sample.lua').tool.key,'goofyenv');
});
test('simulated client service probes return explicit booleans', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`local r=game:GetService("RunService")
local f=game:GetService("ReplicatedFirst")
assert(r:IsA("RunService") and not r:IsA("Folder"))
assert(r:IsClient() == true and r:IsServer() == false)
assert(f:IsA("ReplicatedFirst") and not f:IsA("Folder"))
print("service probes passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  assert.equal(r.observationStatus,'completed');
  assert.match(await fs.readFile(output,'utf8'),/service probes passed/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});

test('Goofyscator logger explores callbacks as explicitly synthetic scenarios', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input, 'game:GetService("Players").PlayerAdded:Connect(function(player) print("callback reached",player) end)');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  const source=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed');
  assert.equal(r.stats.explored,1);
  assert.match(source,/synthetic exploration/);
  assert.match(source,/not an observed event/);
  assert.match(source,/callback reached/);
  assert.equal(require('../src/luau-syntax').parseLuau(source).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
