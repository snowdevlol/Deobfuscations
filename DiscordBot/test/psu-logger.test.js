'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {runPsuLogger}=require('../src/psu-logger');
const {runProcess}=require('../src/process-runner');
const {parseCommand}=require('../src/commands');
const root=path.resolve(__dirname,'../..');
async function files(t,source) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'psu-logger-test-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'output.json');
  await fs.writeFile(input,source);return {input,output};
}
function report(){return JSON.stringify({kind:'psu-environment-observation',partial:true,trace:{kind:'arena-env-trace',trace:{events:[]},stats:{}}});}
test('separate psulog command and mandatory sandbox arguments',async t=>{
 const parsed=parseCommand('.psulog');assert.equal(parsed.tool.key,'psulog');
 const {input,output}=await files(t,'print("trusted")');
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
  await runPsuLogger(input,output,{runProcess:async(cmd,args,opts)=>{
   assert.equal(cmd,'/usr/bin/python3');assert.ok(args.includes('--unshare-all'));assert.ok(args.includes('--unshare-user'));
   assert.ok(args.includes('--disable-userns'));assert.ok(args.includes('--clearenv'));assert.ok(args.includes('--cap-drop'));
   assert.ok(!args.includes('--share-net'));assert.ok(!args.includes(root));assert.equal(opts.env.SECRET,undefined);
   return {stdout:report()};
  }},{toolsRoot:root});
  assert.equal(JSON.parse(await fs.readFile(output)).partial,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('missing sandbox or sandbox failure never runs unisolated, and clears stale output',async t=>{
 const {input,output}=await files(t,'print("private")');
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/not/a/sandbox';
 try {await fs.writeFile(output,'stale');await assert.rejects(runPsuLogger(input,output,{runProcess:async()=>assert.fail('must not run')},{toolsRoot:root}),{code:'PSU_LOGGER_UNAVAILABLE'});
 await assert.rejects(fs.stat(output),{code:'ENOENT'});
 process.env.PSU_LOGGER_BWRAP='/bin/true';
 await assert.rejects(runPsuLogger(input,output,{runProcess:async()=>{throw Object.assign(Error('private source'),{code:'ENGINE_EXIT',stderr:'bwrap failure'});}},{toolsRoot:root}),e=>e.code==='PSU_LOGGER_UNAVAILABLE'&&!e.message.includes('private'));
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('invalid input, broken report, output limit and timeout fail closed',async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
  const {input,output}=await files(t,Buffer.from([0xff]));
  await assert.rejects(runPsuLogger(input,output,{}, {toolsRoot:root}),{code:'INVALID_UTF8'});
  await fs.writeFile(input,'return 1');
  await assert.rejects(runPsuLogger(input,output,{runProcess:async()=>({stdout:'not json'})},{toolsRoot:root}),{code:'PSU_LOGGER_FAILED'});
  for(const code of ['ETIMEDOUT','OUTPUT_LIMIT']) await assert.rejects(runPsuLogger(input,output,{runProcess:async()=>{throw Object.assign(Error('secret'),{code});}},{toolsRoot:root}),{code});
  await assert.rejects(fs.stat(output),{code:'ENOENT'});
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
const sandbox=process.env.PSU_LOGGER_TEST_BWRAP;
test('actual sandbox logs only observed synthetic names and calls', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const {input,output}=await files(t,`local env=getgenv()\nlocal k="is_".."beta"\nlocal value=env[k]\nif false then print("never") end\ngame:GetService("Players")\ngame:HttpGet("https://example.invalid/test")\n`);
  const r=await runPsuLogger(input,output,{timeoutMs:20000},{toolsRoot:root});
  const doc=JSON.parse(await fs.readFile(output));const events=doc.trace.trace.events;
  assert.equal(r.stats.diagnostics.status,'completed');assert.ok(events.some(e=>e.type==='global_missing'&&e.name==='is_beta'));
  assert.ok(events.some(e=>e.type==='property_read'&&e.name==='GetService'));assert.ok(events.some(e=>e.type==='call'&&e.path==='game:GetService'&&e.args.includes('Players')));
  assert.ok(events.some(e=>e.type==='call'&&e.path==='game:HttpGet'&&e.note.includes('simulated')));
  assert.ok(!JSON.stringify(events).includes('never'));
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('sandbox hides host files and environment and has no network', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const {input,output}=await files(t,'return 1');
  await runPsuLogger(input,output,{timeoutMs:20000,runProcess:async(cmd,args,opts)=>{
   const probe=`const fs=require('fs'),net=require('net');const s=net.connect(443,'1.1.1.1');let sent=false;function done(ok){if(sent)return;sent=true;s.destroy();process.stdout.write(JSON.stringify({home:fs.existsSync('/home/user'),passwd:fs.existsSync('/etc/passwd'),secret:process.env.PSU_LOGGER_PROBE_SECRET||null,network:ok}));}s.on('connect',()=>done(true));s.on('error',()=>done(false));setTimeout(()=>done(false),500);`;
   const copy=[...args];copy.splice(copy.length-1,1,'-e',probe);const result=await runProcess(cmd,copy,{...opts,input:''});
   assert.deepEqual(JSON.parse(result.stdout),{home:false,passwd:false,secret:null,network:false});return {stdout:report()};
  }},{toolsRoot:root});
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('synthetic encoded dispatcher exposes decoded observed names, not dead paths', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const source=`local bytes = {{71,101,116,83,101,114,118,105,99,101},{80,108,97,121,101,114,115},{115,101,99,114,117,110}}
local function decode(t) local r="" for _,n in ipairs(t) do r..=string.char(n) end return r end
local method=decode(bytes[1]) local arg=decode(bytes[2]) local missing=decode(bytes[3])
local observed=getgenv()[missing] local f=game[method] f(game,arg)
if false then game["NotReached"](game) end`;
  const {input,output}=await files(t,source);
  await runPsuLogger(input,output,{timeoutMs:20000},{toolsRoot:root});
  const d=JSON.parse(await fs.readFile(output));const ev=d.trace.trace.events;
  assert.ok(ev.some(e=>e.type==='global_missing'&&e.name==='secrun'));
  assert.ok(ev.some(e=>e.type==='property_read'&&e.name==='GetService'));
  assert.ok(ev.some(e=>e.type==='call'&&e.path==='game:GetService'&&e.args==='"Players"'));
  assert.ok(!JSON.stringify(ev).includes('NotReached'));
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('sandbox reports partial runtime errors and never returns stale output on syntax error or timeout', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const {input,output}=await files(t,'game:GetService("Players")\nerror("stopped")');
  await runPsuLogger(input,output,{timeoutMs:15000},{toolsRoot:root});
  const doc=JSON.parse(await fs.readFile(output));assert.equal(doc.trace.diagnostics.status,'runtime_error');assert.equal(doc.trace.trace.complete,false);
  await fs.writeFile(input,'goto x\n::x::\nreturn 1');
  await assert.rejects(runPsuLogger(input,output,{timeoutMs:15000},{toolsRoot:root}),{code:'PSU_LOGGER_SYNTAX'});
  await assert.rejects(fs.stat(output),{code:'ENOENT'});
  await fs.writeFile(input,'while true do end');
  await assert.rejects(runPsuLogger(input,output,{timeoutMs:1000},{toolsRoot:root}),{code:'ETIMEDOUT'});
  await assert.rejects(fs.stat(output),{code:'ENOENT'});
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('runTool routes psulog into the sandbox and produces JSON', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const {input,output}=await files(t,'game:GetService("Players")');
  const {runTool}=require('../src/tools');
  const result=await runTool('psulog',input,output,{timeoutMs:15000,paths:{toolsRoot:root}});
  assert.equal(result.logger,'psu');assert.equal(JSON.parse(await fs.readFile(output)).kind,'psu-environment-observation');
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('summary groups only actual events and bounds distinct names without prototype collisions',()=>{
 const {summarize}=require('../../PSU/psu-log-summary.cjs');
 const result=summarize([
  {sequence:1,type:'global_raw_read',name:'__proto__',value:'non-nil'},
  {sequence:2,type:'global_raw_read',name:'__proto__',value:'non-nil'},
  {sequence:3,type:'global_raw_read',name:'x',value:'nil'},
  {sequence:4,type:'property_read',path:'game',name:'GetService'},
  {sequence:5,type:'call',path:'game:GetService'},
  {sequence:6,type:'unknown',name:'not-observed'},
 ],1);
 assert.deepEqual(result.names.rawGlobalReads,[{name:'__proto__',state:'non-nil',count:2,firstSequence:1}]);
 assert.equal(result.limits.omittedEvents.rawGlobalReads,1);
 assert.equal(result.names.propertyReads[0].name,'GetService');assert.equal(result.names.calls[0].path,'game:GetService');
 assert.ok(!JSON.stringify(result).includes('not-observed'));
});
test('PSU environment probes preserve synthetic rawget results and errors and group observed names', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const source=`local e=getfenv(0)
e.known=false
local k="un".."available"
local a=rawget(e,"known") local b=rawget(e,k)
local other=setmetatable({known=17},{__index=function() error("unexpected") end})
local v=rawget(other,"known") local ok=pcall(rawget)
print(tostring(a),type(b),v,ok)
local z=getgenv() game["Get".."Service"](game,"Players")`;
  const {input,output}=await files(t,source);
  await runPsuLogger(input,output,{timeoutMs:20000},{toolsRoot:root});
  const report=JSON.parse(await fs.readFile(output));const events=report.trace.trace.events, names=report.observations.names;
  assert.equal(report.trace.diagnostics.status,'completed');
  assert.ok(events.some(e=>e.type==='invoke'&&e.name==='print'&&e.args==='"false", "nil", 17, false'));
  assert.ok(names.rawGlobalReads.some(e=>e.name==='known'&&e.state==='non-nil'));
  assert.ok(names.rawGlobalReads.some(e=>e.name==='unavailable'&&e.state==='nil'));
  assert.equal(names.rawGlobalReads.filter(e=>e.name==='known').length,1);
  assert.ok(names.environmentCalls.some(e=>e.name==='getfenv'));assert.ok(names.environmentCalls.some(e=>e.name==='getgenv'));
  assert.ok(names.propertyReads.some(e=>e.receiver==='game'&&e.name==='GetService'));
  assert.ok(names.calls.some(e=>e.path==='game:GetService'));
  for(const group of Object.values(names))for(const item of group)assert.ok(events.some(e=>e.sequence===item.firstSequence));
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('PSU synthetic callback exploration is explicit and remains separate from baseline observations', {skip:!sandbox},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=sandbox;
 try {
  const source=`local players=game:GetService("Players")
players.PlayerAdded:Connect(function(player) print("inside_callback",player) end)`;
  const {input,output}=await files(t,source);
  await runPsuLogger(input,output,{timeoutMs:15000,exploreEvents:true},{toolsRoot:root});
  const report=JSON.parse(await fs.readFile(output));
  assert.ok(!report.trace.trace.events.some(e=>e.type==='invoke'&&e.args.includes('inside_callback')));
  assert.ok(!report.observations.names.calls.some(e=>e.path==='print'));
  assert.equal(report.trace.scenarios.length,1);assert.equal(report.trace.scenarios[0].synthetic,true);
  assert.match(report.trace.scenarios[0].trace,/inside_callback/);
  const normal=await runPsuLogger(input,output,{timeoutMs:15000},{toolsRoot:root});
  assert.equal(normal.stats.explored,0);assert.equal(JSON.parse(await fs.readFile(output)).trace.scenarios.length,0);
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
