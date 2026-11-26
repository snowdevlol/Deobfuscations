'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {parseCommand} = require('../src/commands');
const {runEatfuscator} = require('../src/eatfuscator');
const {runTool} = require('../src/tools');
const root = path.resolve(__dirname, '../..');
const alias = path.join(root, 'Eatfuscator/tests/fixtures/v050_sample_aliasing.lua');
const escapes = path.join(root, 'Eatfuscator/samples/sample_escapes.lua');
async function temporary(fn) { const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eat-test-')); try { await fn(dir); } finally {fs.rmSync(dir,{recursive:true,force:true});} }

test('eat command parses optional validated seed and layout',()=>{
  assert.equal(parseCommand('.eat').tool.key,'eat');
  const parsed=parseCommand('.eat --seed=3053701286 --layout=1,2,3,0 https://example.org/a.lua');
  assert.equal(parsed.eatSeed,3053701286); assert.equal(parsed.eatLayout,'1,2,3,0'); assert.equal(parsed.remainder,'https://example.org/a.lua');
  for(const s of ['.eat --seed=1','.eat --layout=1,2,3,0','.eat --seed=1 --layout=1,1,2,3','.eat --seed=4294967296 --layout=1,2,3,0','.eat --foo']) assert.equal(parseCommand(s).kind,'invalid');
});
test('official alias sample is pseudocode, not falsely reported as recovered source',async()=>temporary(async dir=>{
  const out=path.join(dir,'out.txt'); const result=await runTool('eat',alias,out,{tmpDir:dir});
  assert.equal(result.eatMode,'pseudo');assert.equal(result.officialSampleMetadata,true);assert.equal(result.inspectionOnly,true);
  const text=fs.readFileSync(out,'utf8');
  assert.match(text,/function prototype_0/);assert.doesNotMatch(text,/^\s*--/m);
  assert.doesNotMatch(text,/::\s*--|-- symbolic|-- candidate jump/);
  assert.match(text,/UNLIFTED\(UNKNOWN/);
}));
test('official state machine sample is recognized and cleaned, with warning metadata',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v050_sample_state_machine.lua'), out=path.join(dir,'out.txt');
  const result=await runTool('eat',input,out,{tmpDir:dir});
  assert.equal(result.eatMode,'pseudo');assert.equal(result.officialSampleMetadata,true);assert.equal(result.reviewWarning,true);
  const text=fs.readFileSync(out,'utf8');assert.match(text,/function prototype_0/);
  assert.doesNotMatch(text,/^\s*--/m);assert.doesNotMatch(text,/::\s*--|-- symbolic|-- candidate jump/);
  assert.match(text,/UNRESOLVED_CONTINUATION\(\)/);
}));
test('seedless inspection and seeded source candidate stay explicitly unverified',async()=>temporary(async dir=>{
  const a=path.join(dir,'report.txt'), b=path.join(dir,'candidate.txt');
  const report=await runEatfuscator(escapes,a,{tmpDir:dir});assert.equal(report.eatMode,'analysis');
  const json=JSON.parse(fs.readFileSync(a));assert.equal(json.classification,'unverified-sealed-vm-image');
  assert.ok(json.structure.prototypes.some(p=>p.constants.some(c=>c.candidate_utf8==='abcd')));
  const result=await runEatfuscator(escapes,b,{tmpDir:dir,eatSeed:2363405184,eatLayout:'1,2,3,0'});
  assert.equal(result.eatMode,'candidate');assert.equal(result.inspectionOnly,true);assert.match(fs.readFileSync(b,'utf8'),/abcd/);
}));
test('official v0.29 strings sample produces inspection, not a full recovery claim',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v029_strings.lua'), out=path.join(dir,'report.txt');
  const result=await runEatfuscator(input,out,{tmpDir:dir});
  assert.equal(result.eatMode,'analysis');assert.equal(result.inspectionOnly,true);
  const json=JSON.parse(fs.readFileSync(out));assert.equal(json.input_sha256,'6b5025e0c6fe7a50a39344a352d8ed4a1b8bd01e7e94fb30760a5f0dc3880768');
  assert.equal(json.structure.prototypes.length,6);
}));
test('known v0.29 synthetic seed and layout produce an unverified source candidate',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/Samples/v0.29.0/hello.obfuscated.lua'), out=path.join(dir,'candidate.txt');
  const result=await runTool('eat',input,out,{tmpDir:dir,eatSeed:721600,eatLayout:'1,2,3,0'});
  assert.equal(result.eatMode,'candidate');assert.equal(result.reviewWarning,true);
  assert.equal(fs.readFileSync(out,'utf8'),'print("hello", 42)\n');
}));
test('child-written cell is a warned candidate while nested closures fall back to pseudocode',async()=>temporary(async dir=>{
  for (const version of ['v0.29.0','v0.50.0']) {
    const base=path.join(root,'Eatfuscator/Samples',version);
    const candidate=path.join(dir,version+'-candidate.txt');
    const a=await runTool('eat',path.join(base,'capture_child_write.obfuscated.lua'),candidate,{tmpDir:dir,eatSeed:908402,eatLayout:'1,2,3,0'});
    assert.equal(a.eatMode,'candidate');assert.equal(a.reviewWarning,true);
    assert.equal(fs.readFileSync(candidate,'utf8'),fs.readFileSync(path.join(base,'capture_child_write.candidate.lua'),'utf8'));
    const repeated=path.join(dir,version+'-repeated.txt');
    const c=await runTool('eat',path.join(base,'repeated_dynamic.obfuscated.lua'),repeated,{tmpDir:dir,eatSeed:908301,eatLayout:'1,2,3,0'});
    assert.equal(c.eatMode,'candidate');assert.equal(c.reviewWarning,true);
    assert.equal(fs.readFileSync(repeated,'utf8'),fs.readFileSync(path.join(base,'repeated_dynamic.candidate.lua'),'utf8'));
    const child=path.join(dir,version+'-child.txt');
    const d=await runTool('eat',path.join(base,'child_call.obfuscated.lua'),child,{tmpDir:dir,eatSeed:908300,eatLayout:'1,2,3,0'});
    assert.equal(d.eatMode,'candidate');assert.equal(d.reviewWarning,true);
    assert.equal(fs.readFileSync(child,'utf8'),fs.readFileSync(path.join(base,'child_call.candidate.lua'),'utf8'));
    assert.doesNotMatch(fs.readFileSync(child,'utf8'),/^\s*--/m);
    const pseudo=path.join(dir,version+'-pseudo.txt');
    const b=await runTool('eat',path.join(base,'capture_nested.obfuscated.lua'),pseudo,{tmpDir:dir,eatSeed:909102,eatLayout:'1,2,3,0'});
    assert.equal(b.eatMode,'pseudo');assert.equal(b.reviewWarning,true);
    assert.equal(fs.readFileSync(pseudo,'utf8'),fs.readFileSync(path.join(base,'capture_nested.pseudo.txt'),'utf8'));
    assert.doesNotMatch(fs.readFileSync(pseudo,'utf8'),/^\s*--/m);
  }
}));
test('invalid input, wrong seed, existing output and size limits fail closed',async()=>temporary(async dir=>{
  const bad=path.join(dir,'bad.lua'), out=path.join(dir,'out.txt');fs.writeFileSync(bad,'print(1)');
  await assert.rejects(runEatfuscator(bad,out,{tmpDir:dir}),{code:'EAT_FAILED'});assert.equal(fs.existsSync(out),false);
  await assert.rejects(runEatfuscator(escapes,out,{tmpDir:dir,eatSeed:0,eatLayout:'1,2,3,0'}),{code:'EAT_FAILED'});
  await assert.rejects(runEatfuscator(escapes,out,{tmpDir:dir,maxInputBytes:4}),{code:'INPUT_LIMIT'});
  fs.writeFileSync(out,'keep');await assert.rejects(runEatfuscator(escapes,out,{tmpDir:dir}),{code:'EAT_FAILED'});assert.equal(fs.readFileSync(out,'utf8'),'keep');
}));
test('empty readable candidates are returned without an added comment',async()=>temporary(async dir=>{
  const out=path.join(dir,'out.txt');
  const result=await runEatfuscator(escapes,out,{tmpDir:dir,eatSeed:1,eatLayout:'1,2,3,0',runProcess:async()=>({stdout:''})});
  assert.equal(result.eatMode,'candidate');assert.equal(result.reviewWarning,true);assert.equal(fs.readFileSync(out,'utf8'),'return\n');
}));
test('worker uses resource limits and sanitized environment',async()=>temporary(async dir=>{
  const out=path.join(dir,'out.txt');
  const result=await runEatfuscator(escapes,out,{tmpDir:dir,runProcess:async(cmd,args,options)=>{
    assert.equal(cmd,'/usr/bin/prlimit');assert.ok(args.includes('--as=3221225472'));assert.ok(args.includes('--structure'));
    assert.equal(options.cleanupProcessGroup,true);assert.equal(options.env.DISCORD_TOKEN,undefined);
    return {stdout:JSON.stringify({classification:'unverified-sealed-vm-image',structure:{prototypes:[]}})};
  }}); assert.equal(result.eatMode,'analysis');
}));
