'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('deobfuscation process runner does not invoke Bubblewrap by default', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-engine-bwrap-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const fake = path.join(dir, 'bwrap'), marker = path.join(dir, 'used');
  fs.writeFileSync(fake, `#!/bin/sh\necho used > '${marker}'\nexit 1\n`, {mode:0o755});
  const old = {mode:process.env.SANDBOX, binary:process.env.SANDBOX_BWRAP};
  process.env.SANDBOX='bwrap'; process.env.SANDBOX_BWRAP=fake;
  delete require.cache[require.resolve('../src/sandbox')];
  delete require.cache[require.resolve('../src/process-runner')];
  try {
    const {runProcess} = require('../src/process-runner');
    const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("ok")']);
    assert.equal(result.stdout, 'ok');
    assert.equal(result.sandbox, 'none');
    assert.equal(fs.existsSync(marker), false);
  } finally {
    if (old.mode === undefined) delete process.env.SANDBOX; else process.env.SANDBOX=old.mode;
    if (old.binary === undefined) delete process.env.SANDBOX_BWRAP; else process.env.SANDBOX_BWRAP=old.binary;
    delete require.cache[require.resolve('../src/sandbox')];
    delete require.cache[require.resolve('../src/process-runner')];
  }
});

test('Goofy deobfuscation mode does not apply its optional Landlock/seccomp wrapper', t => {
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11')) return t.skip('Linux Python 3.11 required');
  const {spawnSync} = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-unconfined-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const job=path.join(dir,'job'), engine=path.join(job,'engine');
  fs.mkdirSync(engine,{recursive:true}); fs.mkdirSync(path.join(job,'tmp')); fs.mkdirSync(path.join(job,'deps'));
  const probe=path.join(dir,'outside'); fs.writeFileSync(probe,'test');
  fs.writeFileSync(path.join(engine,'bot_v11.py'), `from pathlib import Path\nprint('OUTSIDE_VISIBLE' if Path(${JSON.stringify(probe)}).read_text() == 'test' else 'BAD')\n`);
  const result=spawnSync('/usr/bin/python3.11',[path.join(__dirname,'../src/goofy-sandbox.py'),job,'--unconfined'],{encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/GOOFY_ENGINE_READY/);
  assert.match(result.stdout,/OUTSIDE_VISIBLE/);
});

test('ExFuscator deobfuscation mode does not apply its optional Landlock/seccomp wrapper', t => {
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11')) return t.skip('Linux Python 3.11 required');
  const {spawnSync} = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-unconfined-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const job=path.join(dir,'job'), engine=path.join(job,'ExFuscator');
  fs.mkdirSync(engine,{recursive:true}); fs.mkdirSync(path.join(job,'tmp')); fs.mkdirSync(path.join(job,'deps'));
  const probe=path.join(dir,'outside'); fs.writeFileSync(probe,'test');
  fs.writeFileSync(path.join(engine,'bot_dispatch.py'), `from pathlib import Path\nprint('OUTSIDE_VISIBLE' if Path(${JSON.stringify(probe)}).read_text() == 'test' else 'BAD')\n`);
  const result=spawnSync('/usr/bin/python3.11',[path.join(__dirname,'../src/exfuscator-sandbox.py'),job,'--unconfined'],{encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/EXF_ENGINE_READY/);
  assert.match(result.stdout,/OUTSIDE_VISIBLE/);
});

test('Luraph deobfuscation mode does not apply its optional Landlock/seccomp wrapper', t => {
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11')) return t.skip('Linux Python 3.11 required');
  const {spawnSync} = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luraph-unconfined-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const job=path.join(dir,'job'), engine=path.join(job,'engine');
  fs.mkdirSync(engine,{recursive:true}); fs.mkdirSync(path.join(job,'tmp'));
  const probe=path.join(dir,'outside'); fs.writeFileSync(probe,'test');
  fs.writeFileSync(path.join(engine,'deob.py'), `from pathlib import Path\nprint('OUTSIDE_VISIBLE' if Path(${JSON.stringify(probe)}).read_text() == 'test' else 'BAD')\n`);
  const result=spawnSync('/usr/bin/python3.11',[path.join(__dirname,'../src/luraph-sandbox.py'),job,'14.7','--unconfined'],{encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/LURAPH_ENGINE_READY/);
  assert.match(result.stdout,/OUTSIDE_VISIBLE/);
});
