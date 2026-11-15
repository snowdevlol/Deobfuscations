'use strict';
// Runs the fixture only in the standalone Luau sandbox with an allowlisted,
// deterministic mock environment, never in Roblox. The mock has no network,
// filesystem, scheduler, or unrestricted loadstring; a timeout bounds runs.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { deobfuscateClyde } = require('../clyde_static_deob');
const src = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-protecth.lua'), 'utf8');
const harness = fs.readFileSync(path.join(__dirname, 'support', 'protecth_mock.luau'), 'utf8');
const lifted = deobfuscateClyde(src);
assert.strictEqual(lifted.success, true, lifted.error);
if (!process.env.LUAU_EXECUTABLE || process.env.CLYDE_RUN_PROTECTH_SANDBOX !== '1') {
  console.log('ProtectH sandbox differential: set CLYDE_RUN_PROTECTH_SANDBOX=1 and LUAU_EXECUTABLE to run (skipped)');
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-protecth-mock-'));
try {
  const runs = [src, lifted.output].map((program, index) => {
    assert.ok(!program.includes(']===]'));
    const file = path.join(dir, `compare-${index}.luau`);
    fs.writeFileSync(file, harness.replace('PROGRAM_SOURCE', '[===[' + program + ']===]'));
    const run = spawnSync(process.env.LUAU_EXECUTABLE, [file], {encoding:'utf8', timeout:10000, maxBuffer: 1024*1024});
    assert.strictEqual(run.status, 0, run.stderr || String(run.error));
    assert.doesNotMatch(run.stdout, /PROGRAM ERROR:|EXERCISE ERROR:/);
    assert.match(run.stdout, /ui\|13\|TextLabel\|Updates: 3/);
    assert.match(run.stdout, /connections\|7/);
    assert.match(run.stdout, /vector_sub\|20\|0/);
    assert.match(run.stdout, /ui\|12\|TextLabel\|Players: 2/);
    return run.stdout;
  });
  assert.strictEqual(runs[0], runs[1], 'original VM and lift produced different mock traces');
  console.log('ProtectH original vs lift: matching local sandbox event/UI traces');
} finally { fs.rmSync(dir, {recursive:true, force:true}); }
