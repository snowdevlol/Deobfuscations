'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { needsF77Cleanup, tryF77Cleanup } = require('../src/f77-external-cleaner');
const { runTool } = require('../src/tools');

const source = `local Register1, Register2, Register3, Register4
Register1 = game
Register2 = workspace
Register3 = script
Register4 = Register1
return Register1, Register2, Register3, Register4
`;
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-clean-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('readability detection is selective, not a correctness claim', () => {
  assert.equal(needsF77Cleanup('return 42'), false);
  assert.equal(needsF77Cleanup(source), true);
  assert.equal(needsF77Cleanup('local StringTransform = f'), true);
  assert.equal(needsF77Cleanup('return 1', { syntax: 'lua52' }), true);
});

test('separate unchanged CLI produces exactly the same bytes as the adapter', async t => {
  const dir = temp(t), input = path.join(dir, 'input.lua'), direct = path.join(dir, 'direct.lua');
  fs.writeFileSync(input, source);
  const cli = path.join(__dirname, '../vendor/f77-decompiler/f77-decompiler.js');
  const proc = spawnSync(process.execPath, [cli, input, '-o', direct], { timeout: 12000, encoding: 'utf8' });
  assert.equal(proc.status, 0, proc.stderr);
  const result = await tryF77Cleanup(source, { tmpDir: dir, timeoutMs: 12000 });
  assert.ok(result);
  assert.deepEqual(Buffer.from(result.source), fs.readFileSync(direct));
  assert.match(result.source, /Restored with f77-decompiler/);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['direct.lua', 'input.lua']);
});

// The optional supplied sample is never executed; compare the cleaner's bytes
// with the user's own Termux output and check syntax through the adapter.
test('supplied 77 sample matches the standalone Termux output', {
  skip: !(process.env.F77_CLEANER_INPUT && process.env.F77_CLEANER_EXPECTED),
}, async t => {
  const dir = temp(t);
  const input = fs.readFileSync(process.env.F77_CLEANER_INPUT, 'utf8');
  const cleaned = await tryF77Cleanup(input, { tmpDir: dir, timeoutMs: 12000 });
  assert.ok(cleaned);
  assert.deepEqual(Buffer.from(cleaned.source), fs.readFileSync(process.env.F77_CLEANER_EXPECTED));
});

test('cleaner fails closed on errors, invalid syntax, oversized output and upvalues', async t => {
  const dir = temp(t);
  const run = contents => async (_command, args, opts) => {
    assert.equal(opts.env.HOME, opts.cwd);
    assert.equal(opts.env.NODE_OPTIONS, undefined);
    assert.ok(opts.timeoutMs <= 12000);
    fs.writeFileSync(args[args.indexOf('-o') + 1], contents);
    return { stdout: '', stderr: '' };
  };
  for (const candidate of ['local = )', '', 'return _UPVALUE0_', Buffer.from([0xff])])
    assert.equal(await tryF77Cleanup(source, { tmpDir: dir, timeoutMs: 5000, f77CleanupRunProcess: run(candidate) }), null);
  assert.equal(await tryF77Cleanup(source, { tmpDir: dir, timeoutMs: 5000, maxOutputBytes: 3, f77CleanupRunProcess: run('return 1') }), null);
  assert.equal(await tryF77Cleanup(source, { tmpDir: dir, timeoutMs: 5000, f77CleanupRunProcess: async () => { throw new Error('failed'); } }), null);
  assert.equal(await tryF77Cleanup('return _UPVALUE0_', { tmpDir: dir, timeoutMs: 5000, f77CleanupRunProcess: () => { throw new Error('must not run'); } }), null);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('77 skips the separate CLI for a clean reconstruction', async t => {
  const dir = temp(t), input = path.join(dir, 'in'), output = path.join(dir, 'out');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'unused'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  let called = false;
  const result = await runTool('f77', input, output, { tmpDir: dir,
    paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    f77CleanupRunProcess: async () => { called = true; throw new Error('unexpected'); },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'return 42\n', stderr: '' };
    } });
  assert.equal(called, false);
  assert.equal(result.cleanupApplied, undefined);
  assert.match(fs.readFileSync(output, 'utf8'), /return 42/);
});

test('77 routes register-heavy output through the separate CLI; failure preserves original', async t => {
  const dir = temp(t), input = path.join(dir, 'in'), output = path.join(dir, 'out');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'unused'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const opts = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } };
  const result = await runTool('f77', input, output, opts);
  assert.equal(result.cleanupApplied, true);
  assert.equal(result.syntax, 'luau');
  assert.match(fs.readFileSync(output, 'utf8'), /Restored with f77-decompiler/);
  const preserved = await runTool('f77', input, output, { ...opts, f77CleanupRunProcess: async () => { throw new Error('failed'); } });
  assert.equal(preserved.cleanupApplied, undefined);
  assert.equal(preserved.cleanupFailed, true);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /Restored with f77-decompiler/);
});

test('consecutive 77 jobs use their own input and never reuse another job output', async t => {
  const parent = temp(t);
  const engine = path.join(parent, 'engine'), jar = path.join(parent, 'jar');
  fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const seen = [];
  for (const marker of ['FIRST_JOB_MARKER', 'SECOND_JOB_MARKER']) {
    // Both jobs have the same filenames, but separate per-request directories.
    const dir = fs.mkdtempSync(path.join(parent, 'job-'));
    const input = path.join(dir, 'input.lua'), output = path.join(dir, 'input.deobfuscated.lua');
    fs.writeFileSync(input, marker);
    const result = await runTool('f77', input, output, { tmpDir: dir,
      paths: { f77Executable: engine, unluacJar: jar, toolsRoot: parent },
      runProcess: async (cmd, args) => {
        if (cmd === engine) {
          const received = fs.readFileSync(args[0], 'utf8');
          seen.push(received);
          assert.equal(received, marker);
          fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
          return { stdout: '', stderr: '' };
        }
        assert.equal(fs.existsSync(args[2]), true);
        return { stdout: `local Register1, Register2, Register3, Register4\nRegister1 = "${marker}"\nRegister2 = 1\nRegister3 = 2\nRegister4 = 3\nreturn Register1, Register2, Register3, Register4\n`, stderr: '' };
      } });
    const outputSource = fs.readFileSync(output, 'utf8');
    assert.equal(result.cleanupApplied, true);
    assert.ok(outputSource.includes(marker));
    assert.equal(outputSource.includes(marker === 'FIRST_JOB_MARKER' ? 'SECOND_JOB_MARKER' : 'FIRST_JOB_MARKER'), false);
  }
  assert.deepEqual(seen, ['FIRST_JOB_MARKER', 'SECOND_JOB_MARKER']);
});

test('77 attempts cleaner when source reconstruction fails, but still validates output', async t => {
  const dir = temp(t), input = path.join(dir, 'in'), output = path.join(dir, 'out');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'unused'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const opts = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'local = )', stderr: '' };
    },
    f77CleanupRunProcess: async (_cmd, args) => {
      fs.writeFileSync(args[args.indexOf('-o') + 1], 'return 42\n');
      return { stdout: '', stderr: '' };
    } };
  const recovered = await runTool('f77', input, output, opts);
  assert.equal(recovered.sourceRecovery, true);
  assert.equal(recovered.cleanupApplied, true);
  assert.equal(fs.readFileSync(output, 'utf8'), 'return 42\n');
  await assert.rejects(runTool('f77', input, output, { ...opts, f77CleanupRunProcess: async (_cmd, args) => {
    fs.writeFileSync(args[args.indexOf('-o') + 1], 'local = )'); return {};
  } }), { code: 'F77_FAILED', stage: 'source' });
  assert.equal(fs.existsSync(output), false);
});
