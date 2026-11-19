'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');

test('bad and oversized isolated sidecars cannot replace constants or be attached', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hercules-sidecar-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'), output=path.join(dir,'out.lua'), adapter=path.join(dir,'adapter.py');
  fs.writeFileSync(input,'-- data');fs.writeFileSync(adapter,'# test');
  const report='HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n\n"x"\n';
  for (const sidecar of ['bogus', '-- HERCULES ISOLATED CANDIDATES — NOT THE RECOVERED PROGRAM\n' + 'x'.repeat(3000)]) {
    const r=await runTool('hercules',input,output,{tmpDir:dir,timeoutMs:30000,maxOutputBytes:1024,
      paths:{herculesAdapter:adapter},runProcess:async()=>{
        fs.writeFileSync(output+'.partial.txt',report);
        fs.writeFileSync(output+'.partial.txt.isolated.txt',sidecar);
        throw Object.assign(new Error('partial'),{code:'ENGINE_EXIT',exitCode:2,stderr:'HERCULES_V1:ERROR=CONSTANTS'});
      }});
    assert.equal(r.herculesIsolatedCandidates,undefined);
    assert.equal(fs.readFileSync(r.outputPath,'utf8'),report);
    assert.equal(fs.existsSync(output+'.partial.txt.isolated.txt'),false);
  }
  const collision=output+'.partial.txt.isolated.txt'; fs.writeFileSync(collision,'preserve input');
  await assert.rejects(runTool('hercules',collision,output,{tmpDir:dir,paths:{herculesAdapter:adapter}}),{code:'HERCULES_FAILED'});
  assert.equal(fs.readFileSync(collision,'utf8'),'preserve input');
});
