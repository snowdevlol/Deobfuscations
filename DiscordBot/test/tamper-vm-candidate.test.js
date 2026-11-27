'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {tryTamperVmCandidate}=require('../src/tamper-vm-candidate');
const {runDump}=require('../src/tools');
const original=fs.readFileSync(path.resolve(__dirname,'../../Env/examples/larp-tamper/input.lua'),'utf8');
function variant(value) {
 // Independent encoder for a synthetic instance of this four-instruction VM.
 const key=[191,51,57,152,250,27,57,6,205,193,208,24,242,222,170,223];
 const bytes=Buffer.from(value,'utf8');
 const data=[0,0,1,2,4,0,19,0,0,0,0,0,4,1,0,0,1,0,24,0,2,0,1,0,32,0,1,0,0,0,2,0,4,5,0,...Buffer.from('print'),4,bytes.length,0,...bytes,0,0];
 const cipher=data.map((n,i)=>(n-((key[i%key.length]+((i+1)*7)%251)%256)+256)%256);
 const quote=arr=>'"'+arr.map(v=>'\\'+String(v).padStart(3,'0')).join('')+'"';
 return original.replace(/(local JJJlS_, kkkImnrnhjIj\s*=\s*)"(?:\\.|[^"\\])*"\s*,\s*"(?:\\.|[^"\\])*"/,`$1${quote(cipher)}, ${quote(key)}`);
}
test('static decoder extracts the original and an independently encoded variant',async()=>{
 const first=await tryTamperVmCandidate(original);assert.match(first,/print\("larp"\)/);assert.match(first,/not observed execution or a tamper bypass/);
 const next=await tryTamperVmCandidate(variant('independent test'));assert.match(next,/print\("independent test"\)/);
});
test('rejects changed dispatch, nested decoys, malformed images and unrelated files',async()=>{
 // None of these may be decoded into a candidate. A recognised-but-altered
 // sample may still produce the honest, clearly labelled VM-shape report; the
 // contract is that no `print("larp")` candidate is manufactured from them.
 for(const source of [original.replace('eSGGte_cttsv == 13','eSGGte_cttsv == 14'),
  original.replace('local JJJlS_, kkkImnrnhjIj','do local JJJlS_, kkkImnrnhjIj')+' end',
  original.replace(/(local JJJlS_, kkkImnrnhjIj\s*=\s*)"(?:\\.|[^"\\])*"/,'$1"x"'),
  'print("hello")']) {
  const result=await tryTamperVmCandidate(source);
  if (result !== null) assert.match(result,/static VM-shape report|not observed execution or a tamper bypass/);
  assert.doesNotMatch(result || '',/print\("larp"\)/);
 }
 assert.equal(await tryTamperVmCandidate('print("hello")'),null);
});

test('an altered sample yields a bounded shape report, never decoded output',async()=>{
 const altered=original.replace(/JJJlS_/g,'QQQ');
 const report=await tryTamperVmCandidate(altered);
 assert.match(report,/static VM-shape report/);
 assert.match(report,/No reviewed decoder signature matched/);
 assert.match(report,/Observed shape: numeric-runs=\d+ long-strings=\d+/);
 assert.doesNotMatch(report,/print\(/);
 assert.ok(report.length<2000);
});
// A sample whose loops are instrumentable no longer times out, so this fallback
// path is exercised by disabling the loop guard explicitly.
test('after timeout .dump offers static candidate without reporting observed trace', {timeout:10000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamper-vm-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const out=path.join(dir,'out.lua');
 const r=await runDump(path.resolve(__dirname,'../../Env/examples/larp-tamper/input.lua'),out,{timeoutMs:1000,staticTamperFallback:true,loopGuard:false});
 assert.equal(r.recoveredFrom,'static-vm-candidate'); assert.equal(r.stats.diagnostics.status,'timeout');
 assert.match(fs.readFileSync(out,'utf8'),/print\("larp"\)/);
});
test('trace mode never returns static output as runtime JSON', {timeout:10000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tamper-trace-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const out=path.join(dir,'out.json');
 // A dynamic chunk cannot be instrumented, so only the wall clock stops it;
 // that keeps this test focused on the trace/static-output boundary.
 const hanging=path.join(dir,'hang.lua');
 fs.writeFileSync(hanging,'print("larp")\nloadstring("while true do end")()\n');
 await assert.rejects(runDump(hanging,out,{timeoutMs:900,staticTamperFallback:true,trace:true}),{code:'ETIMEDOUT'});
 assert.equal(fs.existsSync(out),false);
});
