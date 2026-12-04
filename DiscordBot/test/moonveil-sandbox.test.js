'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {sandboxPlan} = require('../src/sandbox');
const {runMoonveilProcess} = require('../src/moonveil-sandbox');

test('MoonVeil keeps the job writable and engine and dependencies read-only', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-sandbox-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const job = path.join(root,'job'), engine = path.join(root,'engine'), deps = path.join(root,'deps');
  for (const dir of [job,engine,deps]) fs.mkdirSync(dir);
  const probe = path.join(engine, 'probe.py');
  fs.writeFileSync(path.join(job,'input'), 'fixture');
  fs.writeFileSync(path.join(deps,'dependency'), 'dependency');
  fs.writeFileSync(probe, `import pathlib, sys\njob, engine, deps = map(pathlib.Path, sys.argv[1:])\nassert (job / 'input').read_text() == 'fixture'\nassert (deps / 'dependency').read_text() == 'dependency'\nfor directory in (engine, deps):\n    try: (directory / 'write-test').write_text('bad')\n    except OSError: pass\n    else: raise SystemExit('read-only mount was writable')\n(job / 'output').write_text('ok')\n`);
  const result = await runMoonveilProcess('/usr/bin/prlimit', ['--', 'python3', probe, job, engine, deps], {
    cwd:engine, engineDir:engine, jobDir:job, readOnlyPaths:[deps], timeoutMs:10000,
    env:{PATH:'/usr/bin:/bin', HOME:job, TMPDIR:job},
  });
  assert.equal(result.sandbox, 'bwrap');
  assert.equal(fs.readFileSync(path.join(job,'output'),'utf8'), 'ok');
  assert.equal(fs.existsSync(path.join(engine,'write-test')), false);
  assert.equal(fs.existsSync(path.join(deps,'write-test')), false);
});

test('MoonVeil rejects overlapping job and engine directories', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  await assert.rejects(runMoonveilProcess('python3', [], {cwd:'/tmp', jobDir:'/tmp', engineDir:'/tmp/engine'}), /overlap/);
});

test('MoonVeil runtime starts its CLI through prlimit with a separate scratch job', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  if (!fs.existsSync('/usr/bin/prlimit')) return t.skip('prlimit is not available');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-runtime-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const job = path.join(root,'job'), engine = path.join(root,'engine');
  fs.mkdirSync(job); fs.mkdirSync(engine);
  const cli = path.join(engine, 'moonveil'), luau = path.join(engine, 'luau');
  fs.writeFileSync(cli, '#!/bin/sh\ntest -s "$1" || exit 4\ntest -d "$MOONVEIL_WORKDIR" || exit 5\nprintf "return 1\\n" > "$3"\n', {mode:0o755});
  fs.writeFileSync(luau, '#!/bin/sh\nexit 0\n', {mode:0o755});
  const input = path.join(job,'input.lua'), output = path.join(job,'output.lua');
  fs.writeFileSync(input, 'return 2\n');
  const result = await require('../src/moonveil-engine').runMoonVeilRuntime(input, output, {
    tmpDir:job, timeoutMs:15000, env:{MOONVEIL_CS_ENABLED:'1', MOONVEIL_EXECUTABLE:cli, LUAU_BIN:luau},
  });
  assert.equal(result.runtimeEngine, true);
  assert.equal(fs.readFileSync(output,'utf8'), 'return 1\n');
});

test('MoonVeil v1.4.5 sample uses the vendored static candidate in Bubblewrap', {timeout:120000}, async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  const deps = process.env.MOONVEIL_AXOM_PYTHONPATH;
  if (!deps || !fs.existsSync(deps)) return t.skip('Axom dependencies are not configured');
  const sample = path.resolve(__dirname, '../../MoonVeil/external/axom-moonveil-deobfuscator/samples/v1.4.5/0083bfaa6011c3ba.lua');
  if (!fs.existsSync(sample)) return t.skip('Vendored sample unavailable');
  const job = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-axom-test-'));
  t.after(() => fs.rmSync(job, {recursive:true, force:true}));
  const input = path.join(job,'input.lua'), output = path.join(job,'output.lua');
  fs.copyFileSync(sample, input);
  const result = await require('../src/tools').runTool('mnv', input, output, {
    tmpDir:job, timeoutMs:90000,
    env:{MOONVEIL_EXTERNAL_ANALYSIS:'1', MOONVEIL_CS_ENABLED:'0', MOONVEIL_AXOM_PYTHONPATH:deps},
  });
  assert.equal(result.inspectionOnly, true);
  assert.equal(result.externalAnalysis.candidate.tool, 'axom');
  assert.ok(fs.statSync(output).size > 0);
});
