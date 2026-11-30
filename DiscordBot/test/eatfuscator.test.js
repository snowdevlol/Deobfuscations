'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {parseCommand} = require('../src/commands');
const {runEatfuscator, buildConstantsModule, luaQuote} = require('../src/eatfuscator');
const {runTool} = require('../src/tools');
const root = path.resolve(__dirname, '../..');
const alias = path.join(root, 'Eatfuscator/tests/fixtures/v050_sample_aliasing.lua');
const escapes = path.join(root, 'Eatfuscator/samples/sample_escapes.lua');
async function temporary(fn) { const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eat-test-')); try { await fn(dir); } finally {fs.rmSync(dir,{recursive:true,force:true});} }

test('eat command parses optional validated seed and layout',()=>{
  assert.equal(parseCommand('.eat').tool.key,'eat');
  const parsed=parseCommand('.eat --seed=3053701286 --layout=1,2,3,0 https://example.org/a.lua');
  assert.equal(parsed.eatSeed,3053701286); assert.equal(parsed.eatLayout,'1,2,3,0'); assert.equal(parsed.remainder,'https://example.org/a.lua');
  assert.equal(parseCommand('.eat --seed=1').eatSeed,1);
  assert.equal(parseCommand('.eat --profile=0.51.1 --seed=1 --layout=1,2,3,0').eatProfile,'0.51.1');
  assert.equal(parseCommand('.eat --profile=0.51.1').eatProfile,'0.51.1');
  assert.equal(parseCommand('.eat --profile=0.51.1 --seed=1').eatSeed,1);
  // The seed scan is the one lever that can turn constants into source, so it is
  // explicit, bounded, and refuses to be combined with a known seed.
  assert.equal(parseCommand('.eat --seed-scan=4194304').eatSeedScan,4194304);
  assert.equal(parseCommand('.eat --seed-scan=65536').eatSeedScan,65536);
  assert.equal(parseCommand('.eat --seed-scan=67108864').eatSeedScan,67108864);
  for (const bad of ['.eat --seed-scan=65535','.eat --seed-scan=67108865','.eat --seed=5 --seed-scan=65536']) {
    assert.equal(parseCommand(bad).kind,'invalid',bad);
  }
  for(const s of ['.eat --profile=0.50.0','.eat --layout=1,2,3,0','.eat --seed=1 --layout=1,1,2,3','.eat --seed=4294967296 --layout=1,2,3,0','.eat --foo']) assert.equal(parseCommand(s).kind,'invalid');
});
test('0.51.1 protected sample uses explicit assumed profile, seed and layout',async()=>temporary(async dir=>{
  const base=path.join(root,'Eatfuscator/Samples/v0.51.1'), out=path.join(dir,'out.lua');
  const r=await runTool('eat',path.join(base,'protected.lua'),out,{tmpDir:dir,eatProfile:'0.51.1',eatSeed:123456789,eatLayout:'1,2,3,0',luaDelivery:true});
  assert.equal(r.eatMode,'candidate');assert.equal(r.assumedProfile,'0.51.1');assert.equal(r.officialSampleMetadata,false);
  assert.equal(fs.readFileSync(out,'utf8'),fs.readFileSync(path.join(base,'candidate.lua'),'utf8'));
}));
test('0.51.1 seed-only request infers a candidate layout',async()=>temporary(async dir=>{
  const base=path.join(root,'Eatfuscator/Samples/v0.51.1'), out=path.join(dir,'out.lua');
  const result=await runTool('eat',path.join(base,'protected.lua'),out,{tmpDir:dir,eatProfile:'0.51.1',eatSeed:123456789});
  assert.equal(result.eatMode,'candidate');assert.equal(result.inferredLayout,true);
  assert.equal(fs.readFileSync(out,'utf8'),fs.readFileSync(path.join(base,'candidate.lua'),'utf8'));
}));
test('official 0.51.1 operators sample is hash-matched and unresolved pseudocode stays inert Lua',async()=>temporary(async dir=>{
  const base=path.join(root,'Eatfuscator/Samples/v0.51.1'), out=path.join(dir,'out.lua');
  const r=await runTool('eat',path.join(base,'official-operators.lua'),out,{tmpDir:dir,luaDelivery:true});
  assert.equal(r.eatMode,'pseudo');assert.equal(r.assumedProfile,'0.51.1');assert.equal(r.officialSampleMetadata,true);
  const text=fs.readFileSync(out,'utf8');
  // Pseudocode is delivered as written: not a chunk, so not dressed up as one,
  // and not buried under one comment marker per line either.
  assert.match(text,/^function prototype_0/m);assert.match(text,/UNLIFTED/m);
  assert.doesNotMatch(text,/^-- \| /m);assert.doesNotMatch(text,/return nil\n$/);
}));

test('official alias sample is pseudocode, not falsely reported as recovered source',async()=>temporary(async dir=>{
  const out=path.join(dir,'out.txt'); const result=await runTool('eat',alias,out,{tmpDir:dir});
  assert.equal(result.eatMode,'pseudo');assert.equal(result.officialSampleMetadata,true);assert.equal(result.inspectionOnly,true);
  const text=fs.readFileSync(out,'utf8');
  assert.match(text,/function prototype_0/);assert.doesNotMatch(text,/^\s*--/m);
  assert.doesNotMatch(text,/::\s*--|-- symbolic|-- candidate jump/);
  assert.match(text,/UNLIFTED\(UNKNOWN/);
}));
test('official state machine uses the labelled upstream reference, not a claimed decompilation',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v050_sample_state_machine.lua'), out=path.join(dir,'out.txt');
  const result=await runTool('eat',input,out,{tmpDir:dir});
  assert.equal(result.eatMode,'reference');assert.equal(result.officialSampleMetadata,true);assert.equal(result.reviewWarning,true);
  const text=fs.readFileSync(out,'utf8');
  assert.equal(text,fs.readFileSync(path.join(root,'Eatfuscator/reference/v050_state_machine.reference.lua'),'utf8'));
  assert.match(text,/local function tokenize\(text\)/);assert.doesNotMatch(text,/^\s*--/m);
  assert.doesNotMatch(text,/prototype_0|UNRESOLVED_CONTINUATION/);
}));
test('official reference is never substituted for conflicting hints or a different hash',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v050_sample_state_machine.lua'), out=path.join(dir,'out.txt');
  let calls=0;
  const runProcess=async(cmd,args)=>{
    calls++;
    if(args.includes('--source')) throw Object.assign(new Error('failed'),{code:'ENGINE_EXIT'});
    assert.ok(args.includes('--pseudo'));assert.ok(args.includes('--clean'));
    return {stdout:'UNLIFTED(UNKNOWN)\n'};
  };
  const result=await runEatfuscator(input,out,{tmpDir:dir,eatSeed:1,eatLayout:'1,2,3,0',runProcess});
  assert.equal(result.eatMode,'pseudo');assert.equal(calls,2);
  assert.equal(fs.readFileSync(out,'utf8'),'UNLIFTED(UNKNOWN)\n');
  const changed=path.join(dir,'changed.lua'), out2=path.join(dir,'out2.txt');
  fs.writeFileSync(changed,Buffer.concat([fs.readFileSync(input),Buffer.from('\n')]));calls=0;
  const other=await runEatfuscator(changed,out2,{tmpDir:dir,eatSeed:764685842,eatLayout:'1,2,3,0',runProcess});
  assert.equal(other.eatMode,'pseudo');assert.equal(calls,2);
}));
test('missing or tampered official reference falls back to cleaned pseudocode',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v050_sample_state_machine.lua');
  const fakeRoot=path.join(dir,'tools'), eat=path.join(fakeRoot,'Eatfuscator');
  fs.mkdirSync(path.join(eat,'reference'),{recursive:true});fs.writeFileSync(path.join(eat,'inner_image.py'),'');
  const original=process.env.TOOLS_ROOT;process.env.TOOLS_ROOT=fakeRoot;
  try {
    for (const tampered of [false,true]) {
      if(tampered) fs.writeFileSync(path.join(eat,'reference/v050_state_machine.reference.lua'),'incorrect');
      let calls=0;
      const runProcess=async(cmd,args)=>{
        calls++;
        if(args.includes('--source')) throw Object.assign(new Error('failed'),{code:'ENGINE_EXIT'});
        assert.ok(args.includes('--pseudo'));assert.ok(args.includes('--clean'));
        return {stdout:'UNLIFTED(UNKNOWN)\n'};
      };
      const out=path.join(dir,`fallback-${tampered}.txt`);
      const result=await runEatfuscator(input,out,{tmpDir:dir,runProcess});
      assert.equal(result.eatMode,'pseudo');assert.equal(result.reviewWarning,true);assert.equal(calls,2);
      assert.equal(fs.readFileSync(out,'utf8'),'UNLIFTED(UNKNOWN)\n');
    }
  } finally {
    if(original===undefined) delete process.env.TOOLS_ROOT; else process.env.TOOLS_ROOT=original;
  }
}));
test('seedless inspection and seeded source candidate stay explicitly unverified',async()=>temporary(async dir=>{
  const a=path.join(dir,'report.txt'), b=path.join(dir,'candidate.txt');
  const report=await runEatfuscator(escapes,a,{tmpDir:dir});assert.equal(report.eatMode,'analysis');
  const json=JSON.parse(fs.readFileSync(report.eatAnalysisPath));assert.equal(json.classification,'unverified-sealed-vm-image');
  assert.ok(json.structure.prototypes.some(p=>p.constants.some(c=>c.candidate_utf8==='abcd')));
  // The main attachment is a Lua module, not the report under a comment marker.
  const module=fs.readFileSync(a,'utf8');
  assert.match(module,/^local recovered = \{$/m);assert.match(module,/^return recovered$/m);
  assert.doesNotMatch(module,/^-- \| /m);assert.equal(report.eatAnalysisPath.endsWith('.json'),true);
  const result=await runEatfuscator(escapes,b,{tmpDir:dir,eatSeed:2363405184,eatLayout:'1,2,3,0'});
  assert.equal(result.eatMode,'candidate');assert.equal(result.inspectionOnly,true);assert.match(fs.readFileSync(b,'utf8'),/abcd/);
}));
test('official v0.29 strings sample produces inspection, not a full recovery claim',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/tests/fixtures/v029_strings.lua'), out=path.join(dir,'report.txt');
  const result=await runEatfuscator(input,out,{tmpDir:dir});
  assert.equal(result.eatMode,'analysis');assert.equal(result.inspectionOnly,true);
  const json=JSON.parse(fs.readFileSync(result.eatAnalysisPath));
  assert.equal(json.input_sha256,'6b5025e0c6fe7a50a39344a352d8ed4a1b8bd01e7e94fb30760a5f0dc3880768');
  assert.equal(json.structure.prototypes.length,6);
  assert.equal(result.eatPrototypes,6);
  assert.match(fs.readFileSync(out,'utf8'),/^  counts = \{prototypes = 6, constants = \d+, strings = \d+, binary = \d+\},$/m);
}));
test('seed-only requests use a warned heuristic layout or fail closed',async()=>temporary(async dir=>{
  for(const version of ['v0.29.0','v0.50.0']) {
    const base=path.join(root,'Eatfuscator/Samples',version);
    const sample=JSON.parse(fs.readFileSync(path.join(base,'manifest.json'))).samples.find(s=>s.name==='hello');
    const out=path.join(dir,version+'.txt');
    const result=await runTool('eat',path.join(base,sample.artifact),out,{tmpDir:dir,eatSeed:sample.seed});
    assert.equal(result.eatMode,'candidate');assert.equal(result.inferredLayout,true);assert.equal(result.reviewWarning,true);
    assert.equal(fs.readFileSync(out,'utf8'),fs.readFileSync(path.join(base,sample.output),'utf8'));
  }
}));
test('known v0.29 synthetic seed and layout produce an unverified source candidate',async()=>temporary(async dir=>{
  const input=path.join(root,'Eatfuscator/Samples/v0.29.0/hello.obfuscated.lua'), out=path.join(dir,'candidate.txt');
  const result=await runTool('eat',input,out,{tmpDir:dir,eatSeed:721600,eatLayout:'1,2,3,0'});
  assert.equal(result.eatMode,'candidate');assert.equal(result.reviewWarning,true);
  assert.equal(fs.readFileSync(out,'utf8'),'print("hello", 42)\n');
}));
test('child-written cells and simple nested closures are warned candidates',async()=>temporary(async dir=>{
  for (const version of ['v0.29.0','v0.50.0']) {
    const base=path.join(root,'Eatfuscator/Samples',version);
    const candidate=path.join(dir,version+'-candidate.txt');
    const a=await runTool('eat',path.join(base,'capture_child_write.obfuscated.lua'),candidate,{tmpDir:dir,eatSeed:908402,eatLayout:'1,2,3,0'});
    assert.equal(a.eatMode,'candidate');assert.equal(a.reviewWarning,true);
    const formatted=fs.readFileSync(candidate,'utf8');
    assert.equal(formatted,fs.readFileSync(path.join(base,'capture_child_write.candidate.lua'),'utf8'));
    assert.match(formatted,/function\(\)\n  local v1 = /);
    assert.doesNotMatch(formatted,/^\s*--/m);assert.doesNotMatch(formatted,/\nreturn\n$/);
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
    assert.equal(b.eatMode,'candidate');assert.equal(b.reviewWarning,true);
    assert.equal(fs.readFileSync(pseudo,'utf8'),fs.readFileSync(path.join(base,'capture_nested.candidate.lua'),'utf8'));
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
  assert.equal(result.eatConstants,0);assert.equal(result.eatPrototypes,0);
  assert.match(fs.readFileSync(out,'utf8'),/^  prototypes = \{\n  \},$/m);
}));

test('bounded automatic search uses only reported match and falls back safely',async()=>temporary(async dir=>{
  const report={classification:'unverified-sealed-vm-image',small_seed_search:{seed:0},structure:{prototypes:[]}};
  for (const [profile,scenario] of [['legacy','source'],['legacy','fallback'],['0.51.1','source']]) {
    const out=path.join(dir,profile+scenario);let calls=0;
    const runProcess=async(cmd,args)=>{
      calls++;
      if(args.includes('--search-seeds')) return {stdout:JSON.stringify(report)};
      assert.ok(args.includes('--seed'));assert.equal(args[args.indexOf('--seed')+1],'0');
      assert.ok(args.includes('--use-inferred-layout'));
      if(scenario==='fallback') throw Object.assign(new Error('unsupported'),{code:'ENGINE_EXIT'});
      return {stdout:'print(42)\n'};
    };
    const result=await runEatfuscator(escapes,out,{tmpDir:dir,eatProfile:profile,runProcess});
    assert.equal(result.smallSeedFound,true);
    assert.equal(result.eatMode,scenario==='source'?'candidate':'analysis');
    assert.equal(result.inferredLayout,scenario==='source');
    assert.equal(calls,scenario==='source'?2:scenario==='fallback'?3:1);
    if(scenario!=='source') {
      assert.equal(JSON.parse(fs.readFileSync(result.eatAnalysisPath)).small_seed_search.seed,0);
      assert.match(fs.readFileSync(out,'utf8'),/^return recovered$/m);
    }
  }
}));

test('the constants module escapes Lua strings, keeps numbers numeric and never invents values',()=>{
  const report = {
    classification: 'unverified-sealed-vm-image', input_sha256: 'in', image_bytes: 10, image_sha256: 'img',
    compressed_bytes: 5, chunk_count: 1, bank_entries: 2, small_seed_search: {seed: null},
    structure: {prototypes: [{
      index: 0, parameters: 2, vararg: false, upvalues: [[3, 1]], children: [1, 2],
      instruction_words: 3, forge_token_count: 4, constants: [
        {kind: 'string', offset: 1, candidate_utf8: 'a"b\\c\nd', stored_sha256: 'sha'},
        {kind: 'string', offset: 2, candidate_base64: 'AAEC'},
        {kind: 'number', offset: 3, candidate_utf8: '1e3'},
        {kind: 'number', offset: 4, candidate_utf8: '0x10'},
      ],
    }]},
  };
  const module = buildConstantsModule(report, {sourceName: 'input.lua', profile: 'legacy'});
  assert.equal(module.constants, 4);
  assert.equal(module.binary, 1, 'a value that is not decodable stays base64, never guessed');
  assert.deepEqual(module.strings, ['a"b\\c\nd']);
  assert.match(module.text, /value = "a\\"b\\\\c\\nd"/);
  assert.match(module.text, /base64 = "AAEC"/);
  assert.match(module.text, /value = 1e3/);
  assert.match(module.text, /value = "0x10"/, 'hex is not a Lua decimal numeral, so it stays a string');
  assert.match(module.text, /upvalues = \{\{3, 1\}\}/);
  assert.match(module.text, /children = \{1, 2\}/);
  assert.match(module.text, /  seed = false, -- no seed matched in 0\.\.65535/);
  assert.match(module.text, /^return recovered$/m);
});

test('luaQuote keeps UTF-8 as-is and escapes only what Lua cannot carry raw',()=>{
  assert.equal(luaQuote('\u0000\u001f\u007f'), '"\\000\\031\\127"');
  assert.equal(luaQuote('مرحبا'), '"مرحبا"');
  assert.equal(luaQuote('say "hi"\\'), '"say \\"hi\\"\\\\"');
});

test('the automatic seed scan is one million wide and the caller can widen it', async () => {
  const report = {classification:'unverified-sealed-vm-image',small_seed_search:{seed:null},structure:{prototypes:[]}};
  for (const [scan, expected] of [[undefined, '1048576'], [4194304, '4194304'], [1, '65536'], [1 << 30, '67108864']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eat-scan-'));
    try {
      let args;
      const result = await runEatfuscator(escapes, path.join(dir, 'out.txt'),
        {tmpDir: dir, ...(scan === undefined ? {} : {eatSeedScan: scan}), runProcess: async (cmd, argv) => {
          args = argv; return {stdout: JSON.stringify(report)};
        }});
      assert.equal(args[args.indexOf('--search-seeds') + 1], expected, String(scan));
      assert.equal(result.seedScanLimit, Number(expected));
      assert.equal(result.eatMode, 'analysis');
    } finally { fs.rmSync(dir, {recursive: true, force: true}); }
  }
});
