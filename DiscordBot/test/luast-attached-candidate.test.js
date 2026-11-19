'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');
const { runDecomplier } = require('../src/decomplier-pipeline');

test('the supplied Luast output gets a separate partial candidate through both routes', {skip:!process.env.LUAST_OUTPUT_SAMPLE}, async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'luast-attached-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'), out=path.join(dir,'out.lua'), adapter=path.join(dir,'adapter.py');
  const source=fs.readFileSync(process.env.LUAST_OUTPUT_SAMPLE,'utf8');
  fs.writeFileSync(input,'-- test input'); fs.writeFileSync(adapter,'# test stub');
  const result=await runTool('luast',input,out,{tmpDir:dir,timeoutMs:30000,paths:{luastAdapter:adapter},
    runProcess:async()=>{fs.writeFileSync(out,source);return {stdout:'LUAST_V1:MODE=source\n',stderr:'',code:0};}});
  assert.ok(result.luastReadableCandidate);
  const baseline=fs.readFileSync(out,'utf8'), candidate=fs.readFileSync(result.luastReadableCandidate.outputPath,'utf8');
  assert.equal((baseline.match(/while true do/g)||[]).length,28);
  assert.equal((candidate.match(/while true do/g)||[]).length,11);
  assert.match(candidate,/^-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified/);
  const standalone=path.join(dir,'decomplier.luau');
  const plugin=await runDecomplier(process.env.LUAST_OUTPUT_SAMPLE,standalone,{tmpDir:dir,timeoutMs:30000});
  assert.equal(plugin.mode,'decompiled');
  assert.equal((fs.readFileSync(standalone,'utf8').match(/while true do/g)||[]).length,11);
});
