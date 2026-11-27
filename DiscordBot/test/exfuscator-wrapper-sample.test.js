'use strict';
// Optional owned upstream fixture; analysis is static and never executes input.
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {runExfuscator}=require('../src/exfuscator');

test('discarded wrapper results are reported in a real sandbox job',
  {skip:!process.env.EXF_WRAPPER_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-wrapper-test-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const output=path.join(dir,'output.lua');
    const result=await runExfuscator(process.env.EXF_WRAPPER_SAMPLE,output,{timeoutMs:90000});
    assert.equal(result.exfSourceCandidate.status,'partial_model_reconstructed');
    assert.equal(result.exfSourceCandidate.wrapperDiscardsResults,true);
    assert.match(fs.readFileSync(result.exfSourceCandidate.outputPath,'utf8'),/Outer wrapper syntax discards call results/);
    const report=JSON.parse(fs.readFileSync(result.exfSourceCandidate.reportPath,'utf8'));
    assert.equal(report.wrapper_result.classification,'discarded-call-results');
  });
