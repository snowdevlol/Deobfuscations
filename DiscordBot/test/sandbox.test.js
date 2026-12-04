'use strict';

// The boundary asked for: an engine sees the files it was given and nothing else, its
// directory is destroyed afterwards, and what it produced is scanned before it is
// returned.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const {
  detectSandbox, wrapInvocation, createSandboxDir, destroySandbox, scanSandboxResult, describeSandbox,
} = require('../src/sandbox');
const { runProcess } = require('../src/process-runner');

test('no sandbox is invented when bubblewrap is absent', () => {
  const plan = detectSandbox({ env: { SANDBOX: 'auto', PATH: '/nonexistent' }, exists: () => false });
  assert.deepEqual(plan, { mode: 'none', reason: 'bubblewrap is not installed' });
  assert.match(describeSandbox(plan), /^none/);
  const off = detectSandbox({ env: { SANDBOX: 'none' } });
  assert.equal(off.mode, 'none');
  assert.match(off.reason, /SANDBOX/);
});

test('bwrap gets: own namespaces, a read-only engine, one writable job dir, no network', () => {
  const plan = { mode: 'bwrap', binary: '/usr/bin/bwrap', network: false };
  const wrapped = wrapInvocation({ command: 'python3', args: ['engine.py', 'in.lua'], cwd: '/work/job', engineDir: '/opt/engine' }, plan);
  assert.equal(wrapped.command, '/usr/bin/bwrap');
  const argv = wrapped.args.join(' ');
  assert.ok(argv.includes('--unshare-all'));
  assert.ok(!argv.includes('--share-net'), 'network is off by default');
  assert.ok(argv.includes('--ro-bind-try /opt/engine /opt/engine'), 'the engine is mounted read-only');
  assert.ok(argv.includes('--bind /work/job /work/job'), 'the job dir is the writable one');
  assert.ok(argv.includes('--tmpfs /tmp') && argv.includes('--proc /proc'));
  assert.equal(wrapped.args[wrapped.args.length - 3], 'python3');
  assert.deepEqual(wrapped.args.slice(-2), ['engine.py', 'in.lua']);
  // Nothing from the repository is mounted: only /usr, /bin, /lib*, the engine and the job.
  assert.ok(!argv.includes('/home/') && !argv.includes('DiscordBot'));
});

test('network can be shared explicitly for an engine that needs it', () => {
  const wrapped = wrapInvocation({ command: 'x', args: [], cwd: '/w' }, { mode: 'bwrap', binary: '/b', network: true });
  assert.ok(wrapped.args.join(' ').includes('--share-net'));
});

test('a job directory holds the input and nothing from the repository, and is destroyed', () => {
  const source = fs.mkdtempSync(path.join(os.tmpdir(), 'sbx-src-'));
  const input = path.join(source, 'payload.lua');
  fs.writeFileSync(input, 'print("hi")\n');
  const dir = createSandboxDir({ inputPath: input });
  assert.deepEqual(fs.readdirSync(dir), ['payload.lua']);
  assert.equal(fs.readFileSync(path.join(dir, 'payload.lua'), 'utf8'), 'print("hi")\n');
  assert.equal(destroySandbox(dir), true);
  assert.equal(fs.existsSync(dir), false, 'the directory is gone after the job');
  fs.rmSync(source, { recursive: true, force: true });
});

test('output that reached outside the sandbox is refused, not scrubbed', () => {
  assert.equal(scanSandboxResult({ stdout: 'local x = 1\n' }).verdict, 'clean');
  const passwd = scanSandboxResult({ stdout: 'root:x:0:0:root:/root:/bin/bash\n' });
  assert.deepEqual(passwd, { verdict: 'refused', reasons: ['passwd'] });
  assert.deepEqual(scanSandboxResult({ stderr: 'DISCORD_TOKEN=abc' }).reasons, ['proc-environ']);
  assert.deepEqual(scanSandboxResult({ output: 'see /proc/1/environ' }).reasons, ['proc-maps']);
  assert.deepEqual(scanSandboxResult({ output: 'src/DiscordBot/src/index.js' }).reasons, ['repo-source']);
  const secretEnv = { SANDBOX_FAKE_TOKEN: 'configured-secret-value-123' };
  assert.deepEqual(
    scanSandboxResult({ stdout: 'token configured-secret-value-123', env: secretEnv }).reasons,
    ['configured-secret'],
  );
});

test('a kernel that refuses the boundary falls back visibly instead of failing the job', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-bwrap-'));
  const fake = path.join(dir, 'bwrap');
  // bwrap as a container with user namespaces disabled behaves exactly like this.
  fs.writeFileSync(fake, '#!/bin/sh\necho "bwrap: Creating new namespace failed: Operation not permitted" >&2\nexit 1\n', { mode: 0o755 });
  const saved = { SANDBOX: process.env.SANDBOX, SANDBOX_BWRAP: process.env.SANDBOX_BWRAP };
  process.env.SANDBOX = 'bwrap';
  process.env.SANDBOX_BWRAP = fake;
  // The plan is cached per process; reset it the same way a restart would.
  delete require.cache[require.resolve('../src/sandbox')];
  delete require.cache[require.resolve('../src/process-runner')];
  try {
    const { runProcess: freshRun } = require('../src/process-runner');
    const result = await freshRun('sh', ['-c', 'echo hello']);
    assert.equal(result.stdout.trim(), 'hello');
    assert.equal(result.sandbox, 'unavailable', 'the fallback is reported, not hidden');
  } finally {
    if (saved.SANDBOX === undefined) delete process.env.SANDBOX; else process.env.SANDBOX = saved.SANDBOX;
    if (saved.SANDBOX_BWRAP === undefined) delete process.env.SANDBOX_BWRAP; else process.env.SANDBOX_BWRAP = saved.SANDBOX_BWRAP;
    delete require.cache[require.resolve('../src/sandbox')];
    delete require.cache[require.resolve('../src/process-runner')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a normal run carries its sandbox state back to the caller', async () => {
  const result = await runProcess('sh', ['-c', 'echo ok']);
  assert.equal(result.stdout.trim(), 'ok');
  assert.ok(['none', 'bwrap'].includes(result.sandbox));
});

test('temporary filesystem is mounted before read-only engine and writable job under /tmp', () => {
  const wrapped = wrapInvocation({ command: '/tmp/engine/moonsec', args: ['/tmp/job/input.lua'],
    cwd: '/tmp/job', engineDir: '/tmp/engine' }, { mode: 'bwrap', binary: '/b', network: false });
  const args = wrapped.args;
  const temporary = args.indexOf('--tmpfs');
  const readonly = args.indexOf('/tmp/engine');
  const job = args.indexOf('--bind');
  assert.ok(temporary >= 0 && temporary < readonly && readonly < job);
  assert.deepEqual(args.slice(job, job + 3), ['--bind', '/tmp/job', '/tmp/job']);
  assert.ok(args.includes('--chdir'));
});

test('engine cwd remains read-only while a separate per-job directory is writable', () => {
  const wrapped = wrapInvocation({ command: 'python3', args: ['/app/tools/rbx.lol/deobfuscate.py', '/tmp/job/input.lua'],
    cwd: '/app/tools/rbx.lol', jobDir: '/tmp/job', engineDir: '/app/tools/rbx.lol' },
  { mode: 'bwrap', binary: '/b', network: false });
  const argv = wrapped.args.join(' ');
  assert.ok(argv.includes('--ro-bind-try /app/tools/rbx.lol /app/tools/rbx.lol'));
  assert.ok(argv.includes('--bind /tmp/job /tmp/job'));
  assert.ok(argv.includes('--chdir /app/tools/rbx.lol'));
  assert.ok(!argv.includes('--bind /app/tools/rbx.lol /app/tools/rbx.lol'));
  assert.ok(wrapped.args.indexOf('--tmpfs') < wrapped.args.indexOf('--bind'));
});

test('only explicit auxiliary files are mounted read-only for isolated tools', () => {
  const wrapped = wrapInvocation({ command: '/usr/bin/python3', args: ['/app/src/psu-limits.py'],
    cwd: '/tmp/job', engineDir: '/tmp/job', readOnlyPaths: ['/app/src/psu-limits.py', '/app/vendor/unluac.jar'] },
  { mode: 'bwrap', binary: '/b', network: false });
  const argv = wrapped.args.join(' ');
  assert.ok(argv.includes('--ro-bind-try /app/src/psu-limits.py /app/src/psu-limits.py'));
  assert.ok(argv.includes('--ro-bind-try /app/vendor/unluac.jar /app/vendor/unluac.jar'));
  assert.ok(!argv.includes('--ro-bind-try /app/src /app/src'));
  assert.throws(() => wrapInvocation({command:'x', cwd:'/tmp/job', readOnlyPaths:['/']},
    {mode:'bwrap',binary:'/b'}), /invalid sandbox/);
});
