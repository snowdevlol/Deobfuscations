'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {runTool} = require('../src/tools');
const {runExfuscatorEnv} = require('../../ExFuscatorEnv');
const base = path.join(__dirname, '../../ExFuscator/examples/simple-gui');
const cases = [
  {name:'black-gui', seed:2, hash:'237e7b87eea2570f4b45f90a758b626d77846cfe91a81a6ec7e248d6f9080e0e'},
  {name:'black-panel', seed:6, hash:'08b91215a21e48b5a8c2cad7bc70e0b7705baf8d25c21c3c7aa0a75a820b05fd', discard:true},
  {name:'black-frame', seed:5, hash:'dcea63142129cd38b9ef4321e1f6e83517409d131227afd75a41243e470e42f1', pc:44, opcode:123},
  {name:'title-label', seed:12, hash:'10fdacf310d8c86e7a4e84673d1ae9e5cc7ee36a07e866ac7c459ebec15e4142', pc:72, opcode:190},
];
for (const sample of cases) test(`simple GUI: ${sample.name} generated wrapper and cleaned output`,
  {skip:!process.env.EXFUSCATOR_BIN || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t => {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exf-simple-gui-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const source=path.join(base,sample.name), wrapper=path.join(dir,'protected.lua');
    const gen=spawnSync(process.env.EXFUSCATOR_BIN, [path.join(source,'original.lua'), '--preset','light',
      '--seed',String(sample.seed),'-o',wrapper,'-q'], {encoding:'utf8',timeout:20000});
    assert.equal(gen.status,0,gen.stderr || gen.error?.message);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(wrapper)).digest('hex'),sample.hash);
    const output=path.join(dir,'output.lua');
    const result=await runTool('exfuscator',wrapper,output,{timeoutMs:90000,exfEnv:true});
    assert.equal(result.outputCleaner.status,'completed');
    if (sample.pc) {
      assert.equal(result.exfSourceCandidate.status,'unavailable');
      assert.equal(result.exfSourceCandidate.fallback.instruction,sample.pc);
      const inspection=fs.readFileSync(output,'utf8');
      assert.equal(inspection,fs.readFileSync(path.join(source,'inspection.lua'),'utf8'));
      assert.match(inspection,new RegExp(`UNRESOLVED_INSTRUCTION\\(${sample.opcode}, ${sample.pc}\\)`));
      return;
    }
    assert.equal(result.exfSourceCandidate.status,'partial_model_reconstructed');
    assert.equal(Boolean(result.exfSourceCandidate.wrapperDiscardsResults),Boolean(sample.discard));
    const cleaned=fs.readFileSync(result.exfSourceCandidate.outputPath,'utf8');
    assert.equal(cleaned,fs.readFileSync(path.join(source,'cleaned.lua'),'utf8'));
    const replay=path.join(dir,'replay.lua');
    fs.writeFileSync(replay,'local f = (function()\n'+cleaned+'\nend)()\nreturn f(getfenv(), function(k) return getfenv()[k] end)\n');
    const traces=[];
    for (const [i,file] of [path.join(source,'original.lua'),wrapper,replay].entries()) {
      const result=await runExfuscatorEnv(file,path.join(dir,`trace-${i}.luau`),{timeoutMs:20000});
      assert.equal(result.diagnostic.status,'completed');
      const text=fs.readFileSync(result.outputPath,'utf8');
      assert.equal(text,fs.readFileSync(path.join(source,`trace-${['original','protected','cleaned'][i]}.luau`),'utf8'));
      traces.push(text);
    }
    assert.equal(traces[0],traces[2]);
    if (sample.discard) {
      assert.equal(traces[0].replace('-- Arena Env: observed top-level return values\nreturn v1\n',''),traces[1]);
    } else assert.equal(traces[0],traces[1]);
  });
