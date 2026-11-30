'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { runDecomplier } = require('../src/decomplier-pipeline');

async function setup(t, source = '-- fake protected input') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'decomplier-chain-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'result.lua');
  await fs.writeFile(input, source);
  return { dir, input, output, options: { tmpDir: dir, timeoutMs: 30000 } };
}
const detect = family => async () => ({ status: 'identified', candidates: [{ family }] });

test('deobfuscates Luast first then sends its output to its plugin', async t => {
  const p = await setup(t); let stage;
  const result = await runDecomplier(p.input, p.output, { ...p.options, detectStatic: detect('Luast'),
    runTool: async (key, input, output, options) => {
      assert.equal(key, 'luast'); assert.equal(input, p.input); assert.ok(options.timeoutMs > 0);
      stage = output; await fs.writeFile(stage, '-- decoded Luast\nprint("hello")'); return { syntax: 'lua51' };
    },
    decompile: async (input, output) => {
      assert.equal(input, stage); assert.match(await fs.readFile(input, 'utf8'), /decoded Luast/);
      await fs.writeFile(output, 'print("hello")'); return { family: 'Luast', mode: 'formatted', syntax: 'lua51' };
    },
  });
  assert.equal(result.mode, 'formatted-source');
  assert.equal(await fs.readFile(p.output, 'utf8'), 'print("hello")');
});

test('deobfuscates Hercules first then sends only its partial candidate to plugin', async t => {
  const p = await setup(t); let stage;
  const result = await runDecomplier(p.input, p.output, { ...p.options, detectStatic: detect('Hercules'),
    runTool: async (key, _input, output, options) => {
      assert.equal(key, 'hercules'); assert.equal(options.skipHerculesDecompiler, true);
      stage = output + '.partial.txt'; await fs.writeFile(stage, '-- candidate');
      return { partialAnalysis: true, partialKind: 'candidate', outputPath: stage };
    },
    decompile: async (input, output) => {
      assert.equal(input, stage); await fs.writeFile(output, '-- candidate transformed');
      return { family: 'Hercules', mode: 'candidate', syntax: 'lua51' };
    },
  });
  assert.equal(result.mode, 'candidate');
});

test('Hercules recovered source is passed to its real decompiler as an unverified candidate', async t => {
  const p = await setup(t);
  const result = await runDecomplier(p.input, p.output, { ...p.options, detectStatic: detect('Hercules'),
    runTool: async (_key, _input, output, options) => {
      assert.equal(options.skipHerculesDecompiler, true);
      await fs.writeFile(output, '-- deobfuscated by Arena Deobfuscations (Hercules)\nprint("synthetic")\n');
      return { syntax: 'lua51' };
    },
  });
  assert.equal(result.mode, 'candidate');
  assert.match(await fs.readFile(p.output, 'utf8'), /^-- UNVERIFIED HERCULES CANDIDATE/);
});

test('constants-only result stays diagnostic and never reaches decompiler', async t => {
  const p = await setup(t);
  const result = await runDecomplier(p.input, p.output, { ...p.options, detectStatic: detect('Hercules'),
    runTool: async (_key, _input, output) => {
      const stage = output + '.partial.txt'; await fs.writeFile(stage, 'HERCULES CONSTANTS ONLY');
      return { partialAnalysis: true, partialKind: 'constants', outputPath: stage };
    },
    decompile: async () => assert.fail('cannot turn a constants report into a program'),
  });
  assert.equal(result.mode, 'constants'); assert.match(await fs.readFile(p.output, 'utf8'), /CONSTANTS ONLY/);
});

test('preserves original candidate or recovered source on optional plugin failure', async t => {
  const p = await setup(t);
  const opts = { ...p.options, detectStatic: detect('Hercules'),
    runTool: async (_key, _input, output) => {
      const stage = output + '.partial.txt'; await fs.writeFile(stage, '-- partial candidate');
      return { partialAnalysis: true, partialKind: 'candidate', outputPath: stage };
    },
    decompile: async () => { throw Object.assign(new Error('failed'), { code: 'DECOMPLIER_FAILED' }); },
  };
  let result = await runDecomplier(p.input, p.output, opts);
  assert.equal(result.mode, 'candidate-fallback'); assert.equal(await fs.readFile(p.output, 'utf8'), '-- partial candidate');
  result = await runDecomplier(p.input, p.output, { ...opts, detectStatic: detect('Luast'),
    runTool: async (_k, _i, output) => { await fs.writeFile(output, 'return 42'); return { syntax: 'lua51' }; },
  });
  assert.equal(result.mode, 'formatted-fallback'); assert.equal(await fs.readFile(p.output, 'utf8'), 'return 42');
});

test('unknown, conflicting, unrelated detections never run an engine', async t => {
  const p = await setup(t);
  for (const report of [ { status: 'unknown', candidates: [] }, { status: 'conflict', candidates: [{ family: 'Luast' }, { family: 'Hercules' }] }, { status: 'identified', candidates: [{ family: 'Clyde' }] } ]) {
    await assert.rejects(runDecomplier(p.input, p.output, { ...p.options, detectStatic: async () => report,
      runTool: async () => assert.fail('must not run'),
    }), { code: report.status === 'conflict' ? 'DECOMPLIER_AMBIGUOUS' : 'DECOMPLIER_UNKNOWN' });
  }
});

test('real Luast synthetic fixture completes detect, decode and Luast formatter without executing Lua', async t => {
  const repo = path.resolve(__dirname, '../..');
  const fixture = path.join(repo, 'Luast/deobfuscator/tests/fixtures/level1_dispatch_synthetic.lua');
  const p = await setup(t, await fs.readFile(fixture, 'utf8'));
  const result = await runDecomplier(p.input, p.output, p.options);
  assert.equal(result.family, 'Luast'); assert.equal(result.mode, 'formatted-source');
  const output = await fs.readFile(p.output, 'utf8');
  assert.match(output, /(?:print|printRef)\("hello"\)/); assert.doesNotMatch(output, /while true/);
});

test('separate string candidate survives the decompiler success and fallback paths', async t => {
  const p = await setup(t), candidate = path.join(p.dir, 'strings-candidate.txt');
  await fs.writeFile(candidate, '-- HEURISTIC RECOVERY CANDIDATE');
  const c = { outputPath: candidate, decoded: 3, unexaminedFunctionReferences: 0 };
  const options = { ...p.options, detectStatic: detect('Luast'),
    runTool: async (_key, _input, output) => { await fs.writeFile(output, 'return 42'); return { stringsCandidate: c }; },
    decompile: async (_input, output) => { await fs.writeFile(output, 'return 42'); return { family: 'Luast', mode: 'formatted' }; },
  };
  assert.deepEqual((await runDecomplier(p.input, p.output, options)).stringsCandidate, c);
  const failed = await runDecomplier(p.input, p.output, { ...options, decompile: async () => { throw Object.assign(new Error('no plugin'), { code: 'DECOMPLIER_FAILED' }); } });
  assert.equal(failed.mode, 'formatted-fallback'); assert.deepEqual(failed.stringsCandidate, c);
});

test('raw Goofy input routes to the engine, then the marked reconstruction to its plugin', async t => {
  const p = await setup(t, '-- This file is protected by goofyscator V11 >> goofyscator.lua.cz <<\nreturn ({a=function()end}):a()');
  let stage;
  const result = await runDecomplier(p.input,p.output,{...p.options, detectStatic:detect('Goofy'),
    runTool:async (key,input,output,opts)=>{
      assert.equal(key,'goofy');assert.equal(input,p.input);assert.equal(opts.skipGoofyDecompiler,true);
      stage=output;await fs.writeFile(stage,'return 42\n');return {};
    },
    decompile:async (input,output)=>{
      const marked=await fs.readFile(input,'utf8');
      assert.match(marked,/^-- Arena Goofy v11 reconstructed source; behavior not verified\.\nreturn 42/);
      await fs.writeFile(output,'return 42\n');return {family:'Goofy',mode:'candidate'};
    },
  });
  assert.equal(result.family,'Goofy');assert.equal(result.mode,'candidate');
  assert.equal(await fs.readFile(p.output,'utf8'),'return 42\n');
  await assert.rejects(fs.stat(stage+'.goofy-marked'),{code:'ENOENT'});
});

test('Goofy reconstruction failure propagates and never becomes a source output',async t=>{
  const p=await setup(t);
  await assert.rejects(runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Goofy'),
    runTool:async()=>{throw Object.assign(new Error('unsupported'),{code:'GOOFY_FAILED'});},
    decompile:async()=>assert.fail('no source was reconstructed'),
  }),{code:'GOOFY_FAILED'});
  await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
});

test('Goofy plugin failure falls back only to the actual reconstruction',async t=>{
  const p=await setup(t);
  const result=await runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Goofy'),
    runTool:async (_key,_input,output)=>{await fs.writeFile(output,'return 42\n');return {};},
    decompile:async()=>{throw Object.assign(new Error('no plugin'),{code:'DECOMPLIER_FAILED'});},
  });
  assert.equal(result.mode,'source-unprocessed');assert.equal(await fs.readFile(p.output,'utf8'),'return 42\n');
});

test('Goofy pipeline invokes the real adapter on a mocked legacy reconstruction, without running Lua', async t => {
  const repo=path.resolve(__dirname,'../..');
  const p=await setup(t,'-- This file is protected by goofyscator V11 BETA-1 >> goofyscator.lua.cz <<\nreturn ({entry=function()end}):entry()');
  const recovered=await fs.readFile(path.join(repo,'GoofyScrator/results/v11-validated/obfuscated (13).deobfuscated.lua'));
  const result=await runDecomplier(p.input,p.output,{...p.options,root:path.join(repo,'Decompliers'),
    runTool:async(key,_input,output,opts)=>{assert.equal(key,'goofy');assert.equal(opts.skipGoofyDecompiler,true);await fs.writeFile(output,recovered);return {};},
  });
  assert.equal(result.family,'Goofy');assert.equal(result.mode,'candidate');
  const output=await fs.readFile(p.output,'utf8');
  assert.match(output,/UNVERIFIED GOOFY READING CANDIDATE/);assert.match(output,/print\("Hello World"\)/);
});

test('empty Goofy reconstruction is an error, not a successful fallback',async t=>{
  const p=await setup(t);
  await assert.rejects(runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Goofy'),
    runTool:async(_k,_i,output)=>{await fs.writeFile(output,'');return {};},
  }),{code:'GOOFY_FAILED'});
  await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
});

test('Goofy static partial remains partial and never reaches the adapter',async t=>{
  const p=await setup(t);
  const data='-- UNVERIFIED PARTIAL CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- UNRESOLVED: guards.\nlocal environment = ...\nenvironment["test"]("value")\n';
  const opts={...p.options,detectStatic:detect('Goofy'),
    runTool:async(_key,_input,output)=>{await fs.writeFile(output,data);return {partialAnalysis:true,partialKind:'goofy-final-candidate',outputPath:output};},
    decompile:async()=>assert.fail('must not process partial candidate'),
  };
  const result=await runDecomplier(p.input,p.output,opts);
  assert.equal(result.mode,'partial-candidate');assert.equal(await fs.readFile(p.output,'utf8'),data);
  await fs.rm(p.output);
  for (const bad of [
    async (_k,_i,out)=>{await fs.writeFile(out,'{"not":"source"}');return {partialAnalysis:true,partialKind:'goofy-final-candidate',outputPath:out};},
    async (_k,_i,out)=>{await fs.writeFile(out,data);return {partialAnalysis:true,partialKind:'constants',outputPath:out};},
    async (_k,_i,out)=>{await fs.writeFile(out,data);return {partialAnalysis:true,partialKind:'goofy-final-candidate',outputPath:p.input};},
  ]) {
    await assert.rejects(runDecomplier(p.input,p.output,{...opts,runTool:bad}),{code:'GOOFY_FAILED'});
    await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
  }
});

test('raw PSU detection is explicit and does not run the unsandboxed engine', async t => {
  const p=await setup(t);
  await assert.rejects(runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('PSU'),
    runTool:async()=>assert.fail('raw PSU evaluator must not run')}),{code:'DECOMPLIER_PSU_ISOLATION'});
  await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
});

for (const env of ['PSU_SAMPLE_28','PSU_SAMPLE_1E']) {
  test(`${env} is detected by the real pipeline without interpreting it`, {skip:!process.env[env]}, async t => {
    const p=await setup(t,await fs.readFile(process.env[env],'utf8'));
    await assert.rejects(runDecomplier(p.input,p.output,{...p.options,
      runTool:async()=>assert.fail('must not run engine')}),{code:'DECOMPLIER_PSU_ISOLATION'});
    await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
  });
}

test('recognized source input is returned unchanged when its optional plugin fails', async t => {
 const source='-- PSU devirtualized Lua 5.1; unverified reconstruction.\n-- original\nlocal t={1}\nreturn t[1]\n';
 const p=await setup(t,source);
 const result=await runDecomplier(p.input,p.output,{...p.options,
   decompile:async(input,out)=>{await fs.writeFile(input,'mutated');await fs.writeFile(out,'partial');throw Object.assign(new Error('private'),{code:'DECOMPLIER_FAILED'});}});
 assert.equal(result.mode,'input-unprocessed');assert.equal(result.family,'PSU');assert.equal(result.syntax,'lua51');
 assert.equal(await fs.readFile(p.output,'utf8'),source);
});
test('branded recognized source falls back to the unchanged submitted file',async t=>{
 for (const banner of ['-- This File Deobfuscation By Arena Devs,', '-- This File Deobfuscation With Arena Devs',
   '-- ==========================================================\n--  Reconstructed by Arena Deobfuscations\n--  Unverified output - not the original source. Check it before use.\n-- ==========================================================']) {
  const source=banner+'\n\nreturn 42\n',p=await setup(t,source);
  const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'a.luast.deobfuscated.lua',
    decompile:async(_i,out)=>{await fs.writeFile(out,'partial');throw Object.assign(new Error('failed'),{code:'DECOMPLIER_FAILED'});}});
  assert.equal(result.mode,'input-unprocessed');assert.equal(await fs.readFile(p.output,'utf8'),source);
 }
});
test('fallback uses original engine snapshot even when plugin overwrites its input',async t=>{
 for(const family of ['Luast','Hercules','Goofy']) {
  const p=await setup(t);
  const source='-- retained source\nreturn 23\n';
  const result=await runDecomplier(p.input,p.output,{...p.options,detectStatic:detect(family),
   runTool:async(_k,_i,out)=>{await fs.writeFile(out,source);return {};},
   decompile:async(input,out)=>{await fs.writeFile(input,'modified');await fs.writeFile(out,'broken');throw Object.assign(new Error('failed'),{code:'DECOMPLIER_FAILED'});}});
  assert.ok(['formatted-fallback','source-unprocessed'].includes(result.mode));assert.equal(await fs.readFile(p.output,'utf8'),source);
 }
});
test('never present a bad engine artifact or a diagnostic report as fallback source',async t=>{
 for(const bad of ['', 'if )', '-- only comments\n',Buffer.from([0xff])]) {
  const p=await setup(t); await fs.writeFile(p.output,'stale');
  await assert.rejects(runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Luast'),
    runTool:async(_k,_i,out)=>{await fs.writeFile(out,bad);return {};},
    decompile:async(_i,out)=>{await fs.writeFile(out,'partial');throw Object.assign(new Error('fail'),{code:'DECOMPLIER_FAILED'});}}));
  await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
 }
 const p=await setup(t,'-- Static Luast data dump; this is NOT reconstructed source.\nreturn {source_recovered=false}');
 await assert.rejects(runDecomplier(p.input,p.output,{...p.options,decompile:async()=>{throw Object.assign(new Error('fail'),{code:'DECOMPLIER_FAILED'});}}),{code:'DECOMPLIER_FAILED'});
 await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
});
test('fallback does not mask ambiguity, timeout, input or output limits',async t=>{
 for (const code of ['ETIMEDOUT','INPUT_LIMIT','OUTPUT_LIMIT','DECOMPLIER_AMBIGUOUS']) {
  const p=await setup(t);
  await assert.rejects(runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Luast'),
   runTool:async(_k,_i,out)=>{await fs.writeFile(out,'return 1\n');return {};},
   decompile:async(_i,out)=>{await fs.writeFile(out,'partial');throw Object.assign(new Error('fail'),{code});}}),{code});
  await assert.rejects(fs.stat(p.output),{code:'ENOENT'});
 }
});

test('known marked source can fall back when its plugin is missing, without guessing unknown input',async t=>{
 const source='-- PSU devirtualized Lua 5.1; unverified reconstruction.\nreturn 7\n';const p=await setup(t,source);
 const result=await runDecomplier(p.input,p.output,{...p.options,loadPlugins:async()=>[],
  decompile:async()=>{throw Object.assign(new Error('missing'),{code:'DECOMPLIER_MISSING'});}});
 assert.equal(result.mode,'input-unprocessed');assert.equal(await fs.readFile(p.output,'utf8'),source);
});
test('fallback preserves Lua 5.2/5.3 and Luau source without claiming Lua 5.1',async t=>{
 for(const [source,syntax] of [['goto label\n::label::\nreturn 4\n','lua52'],['return 5 & 3\n','lua53'],['local value: number = 1\nreturn value\n','luau']]){
  const p=await setup(t);const result=await runDecomplier(p.input,p.output,{...p.options,detectStatic:detect('Luast'),
   runTool:async(_k,_i,out)=>{await fs.writeFile(out,source);return {};},
   decompile:async()=>{throw Object.assign(new Error('fail'),{code:'DECOMPLIER_FAILED'});}});
  assert.equal(result.syntax,syntax);assert.equal(await fs.readFile(p.output,'utf8'),source);
 }
});

test('named Lua 5.2 PSU candidate is statically improved, without invoking evaluator or plugin',async t=>{
 const source='local t,r,x\nt={}\nr="hello"\nt[1]=r\nx=t[1]\ngoto done\n::done::\nreturn x\n';const p=await setup(t,source);
 const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua.txt',
  loadPlugins:async()=>[],detectStatic:async()=>assert.fail('detection'),runTool:async()=>assert.fail('engine')});
 assert.equal(result.family,'PSU');assert.equal(result.syntax,'lua52');assert.equal(result.mode,'psu-lua52-readable');
 assert.ok(result.lua52Changes>=1);const text=await fs.readFile(p.output,'utf8');assert.match(text,/x="hello"/);assert.doesNotMatch(text,/t\[1\]|r="hello"/);
});
test('PSU Lua 5.2 candidate cleanup failure keeps the submitted bytes',async t=>{
 const source='goto done\n::done::\nreturn 1\n';const p=await setup(t,source);
 const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua',cleanPsuLua52:async()=>{throw Error('private');}});
 assert.equal(result.mode,'input-unprocessed');assert.equal(result.syntax,'lua52');assert.equal(await fs.readFile(p.output,'utf8'),source);
});
test('a forged PSU filename does not bypass raw PSU isolation or invalid input detection',async t=>{
 const p=await setup(t,'return "PSU|raw wrapper"');
 await assert.rejects(runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua',detectStatic:detect('PSU')}),{code:'DECOMPLIER_PSU_ISOLATION'});
});

test('a PSU candidate hint does not mask conflicting plugin markers',async t=>{
 const p=await setup(t,'goto done\n::done::\nreturn 1\n');
 const manifest=(family)=>({family,markers:['goto done'],entry:'not-used'});
 await assert.rejects(runDecomplier(p.input,p.output,{...p.options,sourceFilename:'a.psu.readable-candidate.lua',loadPlugins:async()=>[manifest('PSU'),manifest('Luast')]}),{code:'DECOMPLIER_AMBIGUOUS'});
});
test('marked PSU Lua 5.2 is processed statically and oversize candidates fail closed',async t=>{
 const source='-- PSU devirtualized Lua 5.1; unverified reconstruction.\nlocal t,r,x\nt={}\nr="x"\nt[1]=r\nx=t[1]\ngoto done\n::done::\nreturn x\n';
 const p=await setup(t,source);
 const result=await runDecomplier(p.input,p.output,{...p.options,loadPlugins:async()=>[],decompile:async()=>assert.fail('plugin')});
 assert.equal(result.mode,'psu-lua52-readable');assert.equal(result.syntax,'lua52');
 const large=await setup(t,source+'--'+ 'x'.repeat(1024*1024));
 await assert.rejects(runDecomplier(large.input,large.output,{...large.options,loadPlugins:async()=>[]}),{code:'INPUT_LIMIT'});
 await assert.rejects(fs.stat(large.output),{code:'ENOENT'});
});
test('named PSU candidate with value registers can simplify an event callback without executing it',async t=>{
 const source=`local value1,value2,value3
 local event={}
 goto done
 ::done::
 value1=event
 value2=value1
 value1=value1.Connect
 function value3(key) print(key) end
 value1(value2,value3)
 value1=0
 value2=0
 value3=0
 return event`;
 const p=await setup(t,source);const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua.txt',
  loadPlugins:async()=>[],detectStatic:async()=>assert.fail('detection'),runTool:async()=>assert.fail('engine')});
 assert.equal(result.mode,'psu-lua52-readable');assert.match(await fs.readFile(p.output,'utf8'),/event:Connect\(function\(key\) print\(key\) end\)/);
});
test('a prior PSU candidate using callbackRegister can inline the callback',async t=>{
 const source=`local value1,value2,callbackRegister
 local event={}
 goto done
 ::done::
 value1=event
 value2=value1
 value1=value1.Connect
 function callbackRegister(key) print(key) end
 value1(value2,callbackRegister)
 value1=0
 value2=0
 callbackRegister=0
 return event`;
 const p=await setup(t,source);const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua.txt',loadPlugins:async()=>[]});
 assert.equal(result.mode,'psu-lua52-readable');assert.match(await fs.readFile(p.output,'utf8'),/event:Connect\(function\(key\) print\(key\) end\)/);
});
test('previous value-register PSU candidate can remove branch-local temporaries',async t=>{
 const source=`local value1,value2,value3,value4
 local part={}
 local function marker() ::done:: return 1 end
 if enabled then
  value1=Vector3.new
  value2=0
  value3=-1.5
  value4=1
  value1=value1(value2,value3,value4)
  part.Position=value1
 end
 return part,marker()`;
 const p=await setup(t,source);const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua.txt',loadPlugins:async()=>[]});
 assert.equal(result.mode,'psu-lua52-readable');const out=await fs.readFile(p.output,'utf8');
 assert.match(out,/part\.Position=Vector3\.new\(0,-1\.5,1\)/);assert.doesNotMatch(out,/\bvalue[1-4]\b/);
});
test('previous PSU candidate simplifies string snapshots while retaining dynamic lookup',async t=>{
 const source=`local value1,value2,value3
 local function marker() ::done:: return 1 end
 value1={}
 value2='alpha'
 value3='beta'
 value1[1]=value2
 value1[2]=value3
 value2='after'
 value3='last'
 return value1[choose()],value2,value3,marker()`;
 const p=await setup(t,source);const result=await runDecomplier(p.input,p.output,{...p.options,sourceFilename:'sample.psu.readable-candidate.lua.txt',loadPlugins:async()=>[]});
 assert.equal(result.mode,'psu-lua52-readable');const out=await fs.readFile(p.output,'utf8');
 assert.match(out,/\[1\]='alpha'/);assert.match(out,/\[2\]='beta'/);assert.match(out,/\[choose\(\)\]/);
});
