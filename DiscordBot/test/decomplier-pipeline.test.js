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
