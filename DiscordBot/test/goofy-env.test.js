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
test('isolated logger models service, curve and property guard probes', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`assert(getmetatable(game)=="The metatable is locked")
assert(getmetatable(workspace)=="The metatable is locked")
local rs=game:GetService("RunService")
assert(type(rs.IsClient)=="function" and rs:IsClient() and not rs:IsServer())
local storage=game:GetService("ReplicatedStorage")
assert(storage:IsA("ReplicatedStorage") and storage:IsA("Instance") and not storage:IsA("Players"))
local tw=game:GetService("TweenService")
local p,v=tw:SmoothDamp(0,10,0,2,100,0.125)
assert(p>0 and p<10 and v>0)
local vp,vv=tw:SmoothDamp(Vector3.new(0,0,0),Vector3.new(10,20,30),Vector3.zero,2,100,0.125)
assert(vp.X>0 and vp.Y>vp.X and vv.Z>vv.Y)
local c=Instance.new("Vector3Curve")
local x,y,z=c:X(),c:Y(),c:Z()
assert(x==c:X() and x.Parent==c and x:IsA("FloatCurve"))
local mode=Enum.KeyInterpolationMode.Linear
for i,axis in ipairs({x,y,z}) do axis:InsertKey(FloatCurveKey.new(0,0,mode)); axis:InsertKey(FloatCurveKey.new(10,100*i,mode)) end
local values=c:GetValueAtTime(5)
assert(values[1]==50 and values[2]==100 and values[3]==150)
assert(x:GetValueAtTime(5)==50)
local inserted=x:InsertKey(FloatCurveKey.new(2,3,Enum.KeyInterpolationMode.Cubic))
assert(inserted[1] and x:GetValueAtTime(3)>3)
c:Destroy()
local part=Instance.new("Part")
assert(not part:IsPropertyModified("Transparency"))
part.Transparency=0.5
assert(part:IsPropertyModified("Transparency"))
part:ResetPropertyToDefault("Transparency")
assert(part.Transparency==0 and not part:IsPropertyModified("Transparency"))
print("mock guards passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);
  assert.match(await fs.readFile(output,'utf8'),/mock guards passed/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('provided Goofyscator hello-world sample reaches its observed print', {skip:!process.env.PSU_LOGGER_TEST_BWRAP||!process.env.GOOFY_SAMPLE_PATH,timeout:55000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.copyFile(process.env.GOOFY_SAMPLE_PATH,input);
  const r=await runGoofyEnv(input,output,{timeoutMs:40000},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);
  assert.match(text,/print\("Hello,, world!"\)/);
  assert.match(text,/simulated/);
  assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('isolated logger models reference handles and material override state', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`local first, second, holder=Instance.new("Folder"),Instance.new("Folder"),Instance.new("Folder")
local a,b,c=InstanceHandle.new(first),InstanceHandle.new(first),InstanceHandle.new(second)
assert(typeof(a)=="InstanceHandle" and a==b and a~=c)
assert(a:Get()==first and a:Wait(0)==first and tostring(a)=="Folder")
assert(InstanceHandle.new(nil)==InstanceHandle.new(nil))
assert(InstanceHandle.new(nil):Get()==nil)
assert(not pcall(InstanceHandle.new,123))
holder:SetAttribute("ref",a)
assert(holder:GetAttribute("ref")==b)
holder:SetAttribute("ref",second)
assert(holder:GetAttribute("ref")==c)
holder:SetAttribute("ref",nil)
assert(holder:GetAttribute("ref")==nil)
local mat=game:GetService("MaterialService")
local kind=Enum.Material.SmoothPlastic
mat:SetBaseMaterialOverride(kind,"MyMaterial")
assert(mat:GetBaseMaterialOverride(kind)=="MyMaterial")
mat:SetBaseMaterialOverride(kind,"")
assert(mat:GetBaseMaterialOverride(kind)=="")
assert(type(elapsedTime())=="number" and type(ElapsedTime())=="number")
first:Destroy()
assert(a:Get()==nil and a==b and a~=c)
print("references and materials passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);
  const text=await fs.readFile(output,'utf8');
  assert.match(text,/references and materials passed/);
  assert.match(text,/no streaming is simulated/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('missing font metrics stop a trace rather than invent a text size', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,'print("before measurement")\nlocal x=game:GetService("TextService"):GetTextSize("hi",67,Enum.Font.TitilliumWeb,Vector2.new(1,10000))\nprint("not reached",x.X)');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'runtime_error');
  assert.match(text,/font metrics/);assert.match(text,/before measurement/);
  assert.doesNotMatch(text,/print\("not reached"/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('caught unsupported font request still reports incomplete observation', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,'pcall(function() game:GetService("TextService"):GetTextSize("hi",67,Enum.Font.TitilliumWeb,Vector2.new(1,10000)) end)\nprint("handled")');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed');assert.equal(r.limitation,'font_metrics');
  assert.match(text,/Observation complete: no/);assert.match(text,/print\("handled"\)/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('untrusted error text cannot forge the font limitation flag', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,'error("Arena Env: TextService:GetTextSize requires unavailable Roblox font metrics",0)');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  assert.equal(r.observationStatus,'runtime_error');assert.equal(r.limitation,null);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('provided Goofyscator v14 sample identifies the actual font metric limit', {skip:!process.env.PSU_LOGGER_TEST_BWRAP||!process.env.GOOFY_V14_SAMPLE_PATH,timeout:55000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  const bytes=await fs.readFile(process.env.GOOFY_V14_SAMPLE_PATH);
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),'33a3f1e51349655f5168dedf63151554483a39760a70c365702e30f2613aaf83');
  await fs.writeFile(input,bytes);
  const r=await runGoofyEnv(input,output,{timeoutMs:40000},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'runtime_error');assert.equal(r.limitation,'font_metrics');
  assert.match(text,/GetBaseMaterialOverride/);assert.match(text,/TextService:GetTextSize requires unavailable Roblox font metrics/);
  assert.doesNotMatch(text,/runtime error-1010/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('Clean Result removes only standalone proxy-read comments and preserves strings and warnings',()=>{
 const {cleanGoofyObservation}=require('../src/goofy-env-cleaner');
 const source='-- Goofyscator environment observation (partial, simulated; NOT deobfuscated source).\nerror("Environment observation only; do not execute this trace.")\n-- Environment logger: simulated proxy read game["Name"]\nlocal x = [=[\n-- Environment logger: simulated proxy read this is inside a string\n]=]\n-- Arena Env: yielded task was not resumed by the simulated scheduler\nprint("Hello,, world!")\n';
 const r=cleanGoofyObservation(source);
 assert.equal(r.status,'completed');assert.equal(r.removed,1);
 assert.doesNotMatch(r.source,/proxy read game/);assert.match(r.source,/proxy read this is inside a string/);
 assert.match(r.source,/yielded task was not resumed/);assert.match(r.source,/error\("Environment observation only/);
 assert.match(r.source,/print\("Hello,, world!"\)/);assert.equal(require('../src/luau-syntax').parseLuau(r.source).ok,true);
});
test('Clean Result keeps an invalid trace unchanged',()=>{
 const {cleanGoofyObservation}=require('../src/goofy-env-cleaner');const input='-- Environment logger: simulated proxy read x\nlocal =\n';
 const r=cleanGoofyObservation(input);assert.equal(r.status,'skipped');assert.equal(r.source,input);
});
test('Goofy logger exposes the actual Clean Result pipeline stage',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';const stages=[];
 try {
  const report={kind:'psu-environment-observation',partial:true,trace:{kind:'arena-env-trace',trace:{events:[]},stats:{},diagnostics:{status:'completed'},observationComplete:false,renderedTrace:'-- PSU logger: simulated proxy read game["Name"]\nprint("hello")\n'}};
  await runGoofyEnv(input,output,{onStage:s=>stages.push(s),runProcess:async()=>({stdout:JSON.stringify(report)})},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');assert.ok(stages.includes('Clean Result'));assert.match(text,/Clean Result: omitted 1/);assert.match(text,/print\("hello"\)/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('Goofyscator progress includes Clean Result in the correct sequence',()=>{
 assert.deepEqual(require('../src/progress').stagesFor('goofyenv'),['Running the engine','Clean Result','Verifying the result','Preparing download']);
});
test('syntax-invalid samples return a clear status-only observation without inventing events', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,'local = invalid');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'syntax_error');assert.match(text,/Run status: syntax_error/);
  assert.match(text,/no trace was returned/);assert.match(text,/Recorded events: 0/);assert.match(text,/Observation complete: no/);
  assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('worker output limit returns a truthful status-only report',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
  const r=await runGoofyEnv(input,output,{runProcess:async()=>{throw Object.assign(new Error('too much output'),{code:'OUTPUT_LIMIT'});}},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');assert.equal(r.observationStatus,'output_limit');assert.match(text,/Run status: output_limit/);
  assert.match(text,/no trace was returned/);assert.match(text,/Recorded events: 0/);assert.match(text,/Observation complete: no/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('different source samples produce distinct isolated traces without protection detection', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:60000},async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  for(const [source,expected] of [
   ['print("sample-alpha")',/print\("sample-alpha"\)/],
   ['local p=Instance.new("Part") p.Name="sample-beta" print(p.Name)',/sample-beta/],
   ['game:GetService("ReplicatedStorage") print("sample-gamma")',/sample-gamma/],
  ]) {
   const {input,output}=await makeFiles(t);await fs.writeFile(input,source);
   const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
   const text=await fs.readFile(output,'utf8');assert.equal(r.observationStatus,'completed');assert.match(text,expected);
   assert.match(text,/NOT deobfuscated source/);assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
  }
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('raw option is scoped to Goofyscator logger aliases and preserves input selection',()=>{
 for(const cmd of ['.gofenv','.gof14']) {
  const parsed=parseCommand(`${cmd} --raw https://example.org/file.lua`);
  assert.equal(parsed.rawGoofyEnv,true);assert.equal(parsed.remainder,'https://example.org/file.lua');
  assert.equal(parseCommand(`${cmd} --raw`).rawGoofyEnv,true);
  assert.equal(parseCommand(`${cmd} https://example.org/file.lua`).rawGoofyEnv,undefined);
  assert.equal(parseCommand(`${cmd} \`\`\`lua\n--raw\nprint(1)\n\`\`\``).rawGoofyEnv,undefined);
 }
 assert.equal(parseCommand('.gof --raw').rawGoofyEnv,undefined);
});
test('raw mode keeps proxy-read comments, warnings, and execution barrier',async t=>{
 const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
  const report={kind:'psu-environment-observation',partial:true,trace:{kind:'arena-env-trace',trace:{events:[]},stats:{},diagnostics:{status:'completed'},observationComplete:false,renderedTrace:'-- PSU logger: simulated proxy read game["Name"]\n-- Arena Env: simulated return\nprint("hello")\n'}};
  const runProcess=async()=>({stdout:JSON.stringify(report)});
  const a=await makeFiles(t), b=await makeFiles(t);
  await runGoofyEnv(a.input,a.output,{rawGoofyEnv:true,runProcess},{toolsRoot:root});
  await runGoofyEnv(b.input,b.output,{runProcess},{toolsRoot:root});
  const raw=await fs.readFile(a.output,'utf8'),clean=await fs.readFile(b.output,'utf8');
  assert.match(raw,/disabled by --raw/);assert.match(raw,/Environment logger: simulated proxy read game/);
  assert.doesNotMatch(clean,/Environment logger: simulated proxy read game/);assert.match(clean,/omitted 1/);
  for(const text of [raw,clean]) {assert.match(text,/Arena Env: simulated return/);assert.match(text,/print\("hello"\)/);assert.match(text,/error\("Environment observation only/);assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);}
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('EulerRotationCurve axis methods, key snapshots and bounded interpolation', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`local c=Instance.new("EulerRotationCurve")
assert(type(c.X)=="function" and c:X()==c:X())
local x,y,z=c:X(),c:Y(),c:Z()
assert(x.Parent==c and y.Parent==c and z.Parent==c)
local a,b=FloatCurveKey.new(0,2,Enum.KeyInterpolationMode.Linear),FloatCurveKey.new(10,12,Enum.KeyInterpolationMode.Constant)
assert(x:SetKeys({b,a})==2 and x.Length==2)
assert(x:GetValueAtTime(5)==7 and x:GetKeys()[1].Time==0)
local k=x:GetKeyIndicesAtTime(5) assert(k[1]==1 and k[2]==2)
local flag=x:InsertKey(FloatCurveKey.new(0,3,Enum.KeyInterpolationMode.Constant))
assert(flag[1]==false and flag[2]==1 and x:GetValueAtTime(5)==3)
assert(x:RemoveKeyAtIndex(2)==1 and x.Length==1)
local angles=c:GetAnglesAtTime(0) assert(angles[1]==3 and angles[2]==nil and angles[3]==nil)
c.RotationOrder=Enum.RotationOrder.ZXY
assert(typeof(c:GetRotationAtTime(0))=="CFrame")
local cc=Instance.new("FloatCurve")
local l,r=FloatCurveKey.new(0,0,Enum.KeyInterpolationMode.Cubic),FloatCurveKey.new(2,2,Enum.KeyInterpolationMode.Linear)
l.RightTangent=1 r.LeftTangent=1 cc:SetKeys({l,r})
assert(math.abs(cc:GetValueAtTime(1)-1)<0.00001)
local fail=Instance.new("FloatCurve") local default=FloatCurveKey.new(0,0)
assert(default.Interpolation==Enum.KeyInterpolationMode.Cubic and default.LeftTangent==nil and default.RightTangent==nil)
fail:SetKeys({default,FloatCurveKey.new(1,1,Enum.KeyInterpolationMode.Linear)})
assert(math.abs(fail:GetValueAtTime(0.5)-0.5)<0.00001)
local lin=FloatCurveKey.new(0,0,Enum.KeyInterpolationMode.Linear)
assert(not pcall(function() lin.RightTangent=1 end))
default.RightTangent=1 default.Interpolation=Enum.KeyInterpolationMode.Linear assert(default.RightTangent==nil)
print("curve simulation checks passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed');assert.equal(r.curveLimited,true);assert.match(text,/curve simulation checks passed/);assert.match(text,/cubic FloatCurve uses approximate Hermite interpolation/);assert.match(text,/Observation complete: no/);assert.match(text,/Reported limits: curveLimited/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('provided EulerRotationCurve protected sample progresses beyond axis probes', {skip:!process.env.PSU_LOGGER_TEST_BWRAP||!process.env.GOOFY_EULER_SAMPLE_PATH,timeout:55000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  const bytes=await fs.readFile(process.env.GOOFY_EULER_SAMPLE_PATH);
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),'8eba94bb7982905f16170a0acdda4cf0dcdb489cd5b073b36715540480693649');
  await fs.writeFile(input,bytes);await runGoofyEnv(input,output,{timeoutMs:40000,rawGoofyEnv:true},{toolsRoot:root});
  const text=await fs.readFile(output,'utf8');assert.match(text,/EulerRotationCurve/);assert.match(text,/:GetRotationAtTime\(18\)/);
  assert.match(text,/simulated floating-point CFrame math/);assert.match(text,/NOT deobfuscated source/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('curve axes follow named child hierarchy instead of a stale cached reference', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`for _,class in ipairs({"Vector3Curve","EulerRotationCurve"}) do
 local c=Instance.new(class)
 if class=="EulerRotationCurve" then
  assert(c.RotationOrder==Enum.RotationOrder.XYZ)
  assert(not pcall(function() c.RotationOrder=Enum.Material.Plastic end))
 end
 local part=Instance.new("Part") part.Name="X" part.Parent=c
 local x=Instance.new("FloatCurve") x.Name="X" x.Parent=c
 x:InsertKey(FloatCurveKey.new(0,7,Enum.KeyInterpolationMode.Linear))
 assert(c:X()==x and x.Length==1)
 assert(not pcall(function() x.Length=999 end))
 local sample=class=="Vector3Curve" and c:GetValueAtTime(0) or c:GetAnglesAtTime(0)
 assert(sample[1]==7 and sample[2]==nil)
 x.Name="FormerX"
 local fresh=c:X() assert(fresh~=x and fresh.Parent==c and fresh.Length==0)
 fresh:InsertKey(FloatCurveKey.new(0,9,Enum.KeyInterpolationMode.Linear))
 fresh.Parent=nil
 local after=class=="Vector3Curve" and c:GetValueAtTime(0) or c:GetAnglesAtTime(0)
 assert(after[1]==nil)
 local another=c:X() assert(another~=fresh and another~=x)
 another:Destroy() assert(c:X()~=another)
 c:Destroy()
end
print("curve child lifecycle passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);assert.match(text,/curve child lifecycle passed/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('curve trace records bounded simulated results, including missing axes', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`local c=Instance.new("EulerRotationCurve")
local x=c:X() x:SetKeys({FloatCurveKey.new(0,2,Enum.KeyInterpolationMode.Linear),FloatCurveKey.new(10,12,Enum.KeyInterpolationMode.Linear)})
assert(x:GetValueAtTime(5)==7) local angles=c:GetAnglesAtTime(5) assert(angles[1]==7 and angles[2]==nil)
c:GetRotationAtTime(5)
local v=Instance.new("Vector3Curve") v:X():InsertKey(FloatCurveKey.new(0,4,Enum.KeyInterpolationMode.Linear))
v:GetValueAtTime(0) print("curve observations done")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed');assert.match(text,/simulated FloatCurve:GetValueAtTime at 5 => 7/);
  assert.match(text,/simulated EulerRotationCurve:GetAnglesAtTime at 5 => 7, nil, nil/);
  assert.match(text,/simulated EulerRotationCurve:GetRotationAtTime matrix at 5 =>/);
  assert.match(text,/simulated Vector3Curve:GetValueAtTime at 0 => 4, nil, nil/);
  assert.match(text,/curve observations done/);assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('simulated CFrame world and object transforms compose translation and rotation', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,`local parent=CFrame.new(10,20,30)*CFrame.Angles(0,0,math.pi/2)
local child=CFrame.new(2,3,4)*CFrame.Angles(math.pi/4,0,0)
local result=parent:ToWorldSpace(child)
local product=parent*child
local a={result:GetComponents()} local b={product:GetComponents()}
for i=1,12 do assert(math.abs(a[i]-b[i])<1e-9) end
assert(math.abs(result.Position.X-7)<1e-9 and math.abs(result.Position.Y-22)<1e-9 and math.abs(result.Position.Z-34)<1e-9)
local back=parent:ToObjectSpace(result) local d={back:GetComponents()} local e={child:GetComponents()}
for i=1,12 do assert(math.abs(d[i]-e[i])<1e-9) end
print("CFrame composition passed")`);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);assert.match(await fs.readFile(output,'utf8'),/CFrame composition passed/);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('curve fidelity probe runs in isolation and records all six rotation orders', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.copyFile(path.join(root,'Env/examples/curve-fidelity-probe.luau'),input);
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed',r.stats?.diagnostics?.error);
  for(const order of ['XYZ','XZY','YZX','YXZ','ZXY','ZYX']) assert.match(text,new RegExp(`ARENA_CURVE ${order} 0 `));
  assert.match(text,/ARENA_CURVE complete/);assert.match(text,/Observation complete: no/);
  assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('probe evidence is bounded, inert and does not claim anti-tamper extraction',()=>{
 const {renderObservation}=require('../src/goofy-env');
 const events=[
  {type:'environment_call',name:'getfenv',args:'nil',sequence:2},
  {type:'global_missing',name:'bad\nprint("injected")',sequence:3},
  {type:'global_missing',name:'bad\nprint("injected")',sequence:4},
  {type:'global_raw_read',name:'hookfunction',value:'nil',sequence:5},
  {type:'call',path:'game:IsA',sequence:6},
  ...Array.from({length:30},(_,i)=>({type:'global_missing',name:`extra${i}`,sequence:i+7})),
 ];
 const r=renderObservation({diagnostics:{status:'runtime_error'},observationComplete:false,trace:{events},renderedTrace:'-- trace'});
 assert.match(r.source,/Potential environment-check evidence \(not proof of anti-tamper/);
 assert.match(r.source,/missing simulated global: bad print\("injected"\) \| count 2 \| first event 3/);
 assert.match(r.source,/rawget simulated global: hookfunction \(nil\)/);
 assert.match(r.source,/environment method: game:IsA/);
 assert.doesNotMatch(r.source,/extra29/);
 assert.equal(require('../src/luau-syntax').parseLuau(r.source).ok,true);
});
test('isolated logger indexes observed environment checks without changing their results', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try {
  await fs.writeFile(input,'local e=getfenv() assert(rawget(e,"hookfunction")==nil) assert(game:IsA("DataModel")) print("guard finished")');
  const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root}); const text=await fs.readFile(output,'utf8');
  assert.equal(r.observationStatus,'completed');assert.match(text,/getfenv\(nil\) \| count/);
  assert.match(text,/rawget simulated global: hookfunction \(nil\)/);assert.match(text,/environment method: game:IsA/);
  assert.match(text,/guard finished/);assert.equal(require('../src/luau-syntax').parseLuau(text).ok,true);
 } finally {if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
