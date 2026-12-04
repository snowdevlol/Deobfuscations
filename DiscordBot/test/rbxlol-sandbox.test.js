'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sandboxPlan } = require('../src/sandbox');
const { runRbxlol } = require('../src/rbxlol-sandbox');

test('Rbx.lol job under /tmp is visible while the engine stays read-only', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rbx-sandbox-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const engine = path.join(root, 'engine'), job = path.join(root, 'job');
  fs.mkdirSync(engine); fs.mkdirSync(job);
  const script = path.join(engine, 'probe.py');
  fs.writeFileSync(script, `import pathlib, sys\nengine, job = map(pathlib.Path, sys.argv[1:])\nassert (job / 'input').read_text() == 'sample'\ntry:\n    (engine / 'write-test').write_text('bad')\nexcept OSError:\n    pass\nelse:\n    raise SystemExit('engine was writable')\n(job / 'output').write_text('ok')\n`);
  fs.writeFileSync(path.join(job, 'input'), 'sample');
  const result = await runRbxlol('python3', [script, engine, job], {cwd:engine, timeoutMs:10000}, job);
  assert.equal(result.sandbox, 'bwrap');
  assert.equal(fs.readFileSync(path.join(job, 'output'), 'utf8'), 'ok');
  assert.equal(fs.existsSync(path.join(engine, 'write-test')), false);
});

test('Rbx.lol refuses an overlapping sandbox job and engine', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  await assert.rejects(runRbxlol('python3', [], {cwd:'/tmp/test-engine'}, '/tmp'), {code:'RBXLOL_SANDBOX_FAILED'});
});

test('the Rbx.lol bot path reads and writes a /tmp job in real Bubblewrap', async t => {
  if (sandboxPlan().mode !== 'bwrap') return t.skip('Bubblewrap is not available');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rbx-bot-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const engine = path.join(root, 'engine'), job = path.join(root, 'job');
  fs.mkdirSync(engine); fs.mkdirSync(job);
  fs.writeFileSync(path.join(engine, 'deobfuscate.py'), `import pathlib, sys\nassert pathlib.Path(sys.argv[1]).read_text() == 'fixture'\npathlib.Path(sys.argv[sys.argv.index('-o')+1]).write_text('print(1)\\n')\nprint('RBXLOL_REVIEW_V1:ok')\n`);
  const input = path.join(job, 'input.lua'), output = path.join(job, 'output.lua');
  fs.writeFileSync(input, 'fixture');
  const result = await require('../src/tools').runTool('rbxlol', input, output, {tmpDir:job, paths:{rbxLolDir:engine}, timeoutMs:15000});
  assert.equal(result.sandbox, 'bwrap');
  assert.match(fs.readFileSync(output, 'utf8'), /print\(1\)/);
});
