'use strict';
// Regression: removed third-party engine must not be invoked, even when stale
// deployment variables are set. Only trusted synthetic inputs are used.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {runIronBrew2} = require('../src/ironbrew2-axom');
const root = path.resolve(__dirname, '../..');
const input = path.join(root, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
async function temporary(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ib2-removed-engine-test-'));
  try { return await fn(dir); } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}

test('stale alternative executable settings cannot redirect the original worker', async () => temporary(async dir => {
  const exe=path.join(dir,'engine'), jar=path.join(dir,'unluac.jar'); fs.writeFileSync(exe,''); fs.writeFileSync(jar,'');
  let calls=0, call;
  const result=await runIronBrew2(input,path.join(dir,'out.lua'),{tmpDir:dir,paths:{ironbrewAlternative:exe,unluacJar:jar},
    runProcess:async (cmd,args,opts)=>{calls++; call={cmd,args,opts}; return {stdout:'return 1\n'};}});
  assert.equal(calls,1); assert.ok(call.args.includes('-B')); assert.ok(!call.args.includes(exe));
  assert.equal(result.syntax,'lua51'); assert.equal(result.unverifiedAlternative,undefined);
}));

test('a failed primary worker never turns into a third-party result', async () => temporary(async dir => {
  const exe=path.join(dir,'engine'),jar=path.join(dir,'unluac.jar');fs.writeFileSync(exe,'');fs.writeFileSync(jar,'');
  let calls=0;const out=path.join(dir,'out.lua');
  await assert.rejects(runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewAlternative:exe,unluacJar:jar},
    runProcess:async()=>{calls++;throw Object.assign(new Error('unsupported'),{code:'ENGINE_EXIT',exitCode:2,stderr:''});}}),{code:'IRONBREW2_UNSUPPORTED'});
  assert.equal(calls,1);assert.equal(fs.existsSync(out),false);
}));

test('malformed primary output is rejected without an attachment', async () => temporary(async dir => {
  const out=path.join(dir,'out.lua');
  await assert.rejects(runIronBrew2(input,out,{tmpDir:dir,runProcess:async()=>({stdout:'return ('})}),{code:'IRONBREW2_FAILED'});
  assert.equal(fs.existsSync(out),false);
}));
