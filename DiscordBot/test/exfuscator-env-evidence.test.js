'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {correlate, runWithEnvEvidence} = require('../src/exfuscator-env-evidence');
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

test('private user wrapper combines static barrier with bounded sandbox call evidence',
  {skip:!process.env.EXF_USER_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:150000}, async t => {
    const input=process.env.EXF_USER_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), 'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-env-evidence-test-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const out=path.join(dir,'result.lua');
    const result=await runWithEnvEvidence(input,out,{timeoutMs:120000});
    assert.equal(result.envEvidence.status,'completed');
    assert.ok(result.envEvidence.matches >= 4);
    assert.deepEqual(result.exfSourceCandidate.fallback,{stage:'RECONSTRUCTION',prototype:0,instruction:450});
    const text=fs.readFileSync(out,'utf8');
    assert.match(text,/model pc 4: GetService\("Players"\) observed in simulation/);
    assert.match(text,/model pc 18: WaitForChild\("PlayerGui"\) observed in simulation/);
    assert.match(text,/error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
    assert.match(text,/UNRESOLVED_INSTRUCTION\(164, 450\)/);
    assert.doesNotMatch(text,/SYNTHETIC callback scenario/);
  });
