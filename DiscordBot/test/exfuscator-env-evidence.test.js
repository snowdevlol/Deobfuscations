'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {correlate, correlateInstances, runWithEnvEvidence} = require('../src/exfuscator-env-evidence');
const {parseCommand} = require('../src/commands');

test('sandbox execution is explicit and restricted to .exf', () => {
  assert.equal(parseCommand('.exf').exfEnv, undefined);
  assert.equal(parseCommand('.exf --env --report https://example.org/a.lua').exfEnv, true);
  assert.deepEqual(parseCommand('.exf --env --report https://example.org/a.lua').exfFlags, ['--report']);
  assert.equal(parseCommand('.exf --env --env').kind, 'invalid');
  assert.equal(parseCommand('.deobf --env').kind, 'invalid');
});

test('correlation accepts only actual typed call events and strict static call shapes', () => {
  const model = 'local method_4 = environment_value_4["GetService"]\nlocal call_result_4 = method_4(environment_value_4, "Players")\n';
  const event = {type:'call', path:'game:GetService', args:'"Players"'};
  assert.deepEqual(correlate(model, [event]), [{instruction:4,method:'GetService',argument:'Players'}]);
  assert.deepEqual(correlate(model, [{type:'line',text:'local v1 = game:GetService("Players")'}]), []);
  assert.deepEqual(correlate(model, [{...event,args:'"Players", 1'}]), []);
  assert.deepEqual(correlate(model.replace('method_4(environment_value_4', 'method_4(other'), [event]), []);
  assert.deepEqual(correlate(model.replace('"Players"', '"Players\\nattack"'), [event]), []);
});

test('instance and name cross-check rejects ambiguous or forged observations', () => {
  const model = 'local resolved_global_21 = resolve_global("Instance")\nlocal global_field_21 = resolved_global_21["new"]\nlocal call_result_22 = global_field_21("ScreenGui")\n;(call_result_22)["Name"] = "SkyHub"\n';
  const events = [{type:'call',name:'v5',path:'Instance.new',args:'"ScreenGui"'}, {type:'set',path:'v5.Name',value:'"SkyHub"'}];
  assert.deepEqual(correlateInstances(model,events), {calls:[{instruction:22,method:'Instance.new',argument:'ScreenGui'}],names:[{instruction:22,className:'ScreenGui',name:'SkyHub'}]});
  assert.deepEqual(correlateInstances(model,[{type:'line',text:'local v5 = Instance.new("ScreenGui")'},events[1]]), {calls:[],names:[]});
  assert.equal(correlateInstances(model,[...events,{...events[0],name:'v6'}]).names.length,0);
  assert.equal(correlateInstances(model,[...events,{...events[1],value:'"Other"'}]).names.length,0);
  assert.equal(correlateInstances(model.replace('resolve_global("Instance")','resolve_global("Other")'),events).calls.length,0);
  assert.equal(correlateInstances(model.replace('"SkyHub"','"SkyHub\\n-- attack"'),events).names.length,0);
});

test('unavailable sandbox preserves static artifact without executing fallback', async t => {
  const staticModule=require('../src/exfuscator');
  const envModule=require('../../ExFuscatorEnv');
  const modulePath=require.resolve('../src/exfuscator-env-evidence');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-evidence-fail-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'in.lua'), out=path.join(dir,'out.lua');
  fs.writeFileSync(input,'print(1)');
  const savedStatic=staticModule.runExfuscator, savedEnv=envModule.runExfuscatorEnv;
  let snapshot;
  staticModule.runExfuscator=async p=>{ snapshot=p; assert.equal(fs.readFileSync(p,'utf8'),'print(1)'); fs.writeFileSync(out,'error("stop")\n'); return {outputPath:out}; };
  envModule.runExfuscatorEnv=async p=>{ assert.equal(p,snapshot); throw Object.assign(new Error('sandbox unavailable'),{code:'EXF_ENV_UNAVAILABLE'}); };
  delete require.cache[modulePath];
  try {
    const local=require(modulePath);
    const result=await local.runWithEnvEvidence(input,out,{timeoutMs:20000});
    assert.equal(result.envEvidence.status,'unavailable');
    assert.equal(fs.readFileSync(out,'utf8'),'error("stop")\n');
    assert.equal(fs.existsSync(snapshot),false);
  } finally {
    staticModule.runExfuscator=savedStatic; envModule.runExfuscatorEnv=savedEnv;
    delete require.cache[modulePath];
  }
});

test('incomplete event recording suppresses object uniqueness claims', async t => {
  const staticModule=require('../src/exfuscator'), envModule=require('../../ExFuscatorEnv');
  const modulePath=require.resolve('../src/exfuscator-env-evidence');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-evidence-limited-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'in.lua'), out=path.join(dir,'out.lua');
  fs.writeFileSync(input,'print(1)');
  const oldStatic=staticModule.runExfuscator, oldEnv=envModule.runExfuscatorEnv;
  staticModule.runExfuscator=async ()=>{
    fs.writeFileSync(out,'local resolved_global_1 = resolve_global("Instance")\nlocal global_field_1 = resolved_global_1["new"]\nlocal call_result_2 = global_field_1("ScreenGui")\n;(call_result_2)["Name"] = "Demo"\n');
    return {outputPath:out};
  };
  envModule.runExfuscatorEnv=async ()=>({diagnostic:{status:'completed',outputLimit:true},events:[
    {type:'call',name:'v1',path:'Instance.new',args:'"ScreenGui"'}, {type:'set',path:'v1.Name',value:'"Demo"'}]});
  delete require.cache[modulePath];
  try {
    const result=await require(modulePath).runWithEnvEvidence(input,out,{timeoutMs:20000});
    assert.deepEqual(result.envEvidence,{status:'completed',matches:1,names:0});
    assert.doesNotMatch(fs.readFileSync(out,'utf8'),/model object pc/);
  } finally { staticModule.runExfuscator=oldStatic; envModule.runExfuscatorEnv=oldEnv; delete require.cache[modulePath]; }
});

test('private user wrapper combines static barrier with bounded sandbox call evidence',
  {skip:!process.env.EXF_USER_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:150000}, async t => {
    const input=process.env.EXF_USER_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), 'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-env-evidence-test-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const out=path.join(dir,'result.lua');
    const result=await runWithEnvEvidence(input,out,{timeoutMs:120000});
    assert.equal(result.envEvidence.status,'completed');
    assert.ok(result.envEvidence.matches >= 6);
    assert.equal(result.envEvidence.names, 1);
    assert.deepEqual(result.exfSourceCandidate.fallback,{stage:'RECONSTRUCTION',prototype:0,instruction:450});
    const text=fs.readFileSync(out,'utf8');
    assert.match(text,/model pc 4: GetService\("Players"\) observed in simulation/);
    assert.match(text,/model pc 18: WaitForChild\("PlayerGui"\) observed in simulation/);
    assert.match(text,/model pc 22: Instance.new\("ScreenGui"\)/);
    assert.match(text,/model object pc 22: ScreenGui.Name = "SkyHub"/);
    assert.match(text,/error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
    assert.match(text,/UNRESOLVED_INSTRUCTION\(164, 450\)/);
    assert.doesNotMatch(text,/SYNTHETIC callback scenario/);
  });
