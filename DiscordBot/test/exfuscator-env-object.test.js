'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {runTool}=require('../src/tools');
const {runExfuscatorEnv}=require('../../ExFuscatorEnv');

test('owned original, protected wrapper and conditional reconstruction record the same object behavior',
  {skip:!process.env.EXF_OBJECT_SAMPLE || !process.env.EXFUSCATOR_DEPS,timeout:120000}, async t=>{
    const input=process.env.EXF_OBJECT_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), '2cf680c745b72e2608b8e45eae21128476a2844c58031eed10a3edb35d975a26');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-object-regression-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const result=await runTool('exfuscator',input,path.join(dir,'static.lua'),{timeoutMs:90000,exfEnv:true});
    assert.equal(result.exfSourceCandidate.status,'partial_model_reconstructed');
    assert.deepEqual(result.envEvidence,{status:'completed',matches:1,names:1});
    assert.equal(result.outputCleaner.status,'completed');
    assert.ok(result.outputCleaner.changes > 0);
    const source=fs.readFileSync(result.exfSourceCandidate.outputPath,'utf8');
    const expected=fs.readFileSync(path.join(__dirname,'../../ExFuscator/examples/env-object-regression/cleaned.lua'),'utf8');
    assert.equal(source,expected);
    const replay=path.join(dir,'replay.lua');
    fs.writeFileSync(replay,'local f = (function()\n'+source+'\nend)()\nreturn f(getfenv(), function(k) return getfenv()[k] end)\n');
    const original=path.join(__dirname,'../../ExFuscator/examples/env-object-regression/original.lua');
    const traces=[];
    for (const [i,file] of [original,input,replay].entries()) {
      const run=await runExfuscatorEnv(file,path.join(dir,`trace-${i}.luau`),{timeoutMs:20000});
      assert.equal(run.diagnostic.status,'completed');
      traces.push(fs.readFileSync(run.outputPath,'utf8'));
    }
    assert.equal(traces[0],traces[1]);
    assert.equal(traces[1],traces[2]);
    assert.match(traces[0],/Instance.new\("ScreenGui"\)/);
    assert.match(traces[0],/v1.Name = "EvidenceDemo"/);
    assert.match(traces[0],/return "EvidenceDemo"/);
  });
