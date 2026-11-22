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
