'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDynamicLuau } = require('../src/dynamic-luau');
const { runProcess } = require('../src/process-runner');
const { parseCommand } = require('../src/commands');
const { analyze } = require('../src/detect');

const root = path.resolve(__dirname, '../..');
const examples = path.join(root, 'Luraph/v15/samples');
const runtimeDir = process.env.LURAPH_LUAU_DIR;
function tmp(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dynamic-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }

test('commands and conservative detection identify the two submitted sample wrappers', () => {
  assert.equal(parseCommand('.lph').tool.key, 'luraph15');
  assert.equal(parseCommand('.ib1').tool.key, 'ironbrew1');
  const cases = [['001_vm_like_dispatch-obfuscated.lua', 'Luraph v15'], ['001_vm_like_dispatch-ib1.lua', 'IronBrew 1 Luau']];
  for (const [file, family] of cases) {
    const report = analyze(fs.readFileSync(path.join(examples, file), 'utf8'));
    assert.equal(report.status, 'identified'); assert.equal(report.candidates[0].family, family);
  }
  assert.equal(analyze('-- This file was protected using Luraph Obfuscator v14.0\nreturn 1').candidates[0].family, 'Luraph');
  assert.equal(analyze('-- this file was generated using ironbrew1\nreturn 1').candidates[0].family, 'IronBrew 1');
});

test('missing isolated runtime fails closed without invoking the engine', async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.luau');
  fs.writeFileSync(input, 'return 1');
  let called = false;
  await assert.rejects(runDynamicLuau('luraph15', input, output, { tmpDir: dir, runtimeDir: path.join(dir, 'missing'), runProcess: async () => { called = true; } }), { code: 'DYNAMIC_RUNTIME_MISSING' });
  assert.equal(called, false); assert.equal(fs.existsSync(output), false);
});

test('if both isolation methods fail, engine is not executed', async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.luau'), bin = path.join(dir, 'bin');
  fs.mkdirSync(bin); fs.writeFileSync(input, 'return 1');
  for (const f of ['luau', 'luau-ast']) fs.writeFileSync(path.join(bin, f), '', { mode: 0o755 });
  let calls = 0;
  await assert.rejects(runDynamicLuau('luraph15', input, output, { tmpDir: dir, runtimeDir: bin, runProcess: async (cmd, args, options) => {
    calls++; assert.equal(options.env.DISCORD_TOKEN, undefined);
    if (calls === 1) { assert.equal(cmd, '/usr/bin/unshare'); assert.ok(args.includes('--net')); throw Object.assign(new Error('blocked'), { code: 'ENGINE_EXIT', stderr: 'unshare: operation not permitted' }); }
    assert.equal(cmd, '/usr/bin/python3.11'); assert.match(args[0], /dynamic-luau-landlock\.py$/);
    throw Object.assign(new Error('blocked'), { code: 'ENGINE_EXIT', stderr: 'DYNAMIC_LANDLOCK_UNAVAILABLE' });
  } }), { code: 'DYNAMIC_UNAVAILABLE' });
  assert.equal(calls, 2); assert.equal(fs.existsSync(output), false);
});

test('an engine error after namespace startup never runs the input a second time', async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.luau'), bin = path.join(dir, 'bin');
  fs.mkdirSync(bin); fs.writeFileSync(input, 'return 1');
  for (const f of ['luau', 'luau-ast']) fs.writeFileSync(path.join(bin, f), '', { mode: 0o755 });
  let calls = 0;
  await assert.rejects(runDynamicLuau('luraph15', input, output, { tmpDir: dir, runtimeDir: bin, runProcess: async () => {
    calls++; throw Object.assign(new Error('failed'), { code: 'ENGINE_EXIT', stderr: 'DYNAMIC_NAMESPACE_READY\nengine failed' });
  } }), { code: 'DYNAMIC_FAILED' });
  assert.equal(calls, 1);
});

test('fallback installs real filesystem and syscall filters when namespaces are denied', { skip: !runtimeDir, timeout: 30000 }, async t => {
  const dir = tmp(t), engine = path.join(dir, 'tools/Luraph/v15/deobf'), bin = path.join(dir, 'bin');
  fs.mkdirSync(engine, { recursive: true }); fs.mkdirSync(bin);
  for (const f of ['luau', 'luau-ast']) fs.writeFileSync(path.join(bin, f), '', { mode: 0o755 });
  fs.writeFileSync(path.join(engine, 'deob.py'), `import os, socket, sys
assert 'DISCORD_TOKEN' not in os.environ
for p in ['/etc/passwd', '/proc/self/environ', '/proc/1/environ']:
 try:
  open(p).read()
  raise AssertionError('outside read permitted')
 except (PermissionError, FileNotFoundError): pass
for action in [lambda: socket.socket(), lambda: os.kill(1,0), lambda: os.setsid(), lambda: open('/tmp/forbidden-test-write','w')]:
 try:
  action()
  raise AssertionError('forbidden action permitted')
 except PermissionError: pass
open(sys.argv[-1], 'w').write('-- Deobfuscated by deobf (dynamic trace)\\nreturn 1\\n')
`);
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.luau'); fs.writeFileSync(input, 'return 1');
  let calls = 0;
  const result = await runDynamicLuau('luraph15', input, output, { tmpDir: dir, toolsRoot: path.join(dir, 'tools'), runtimeDir: bin,
    runProcess: async (...args) => {
      calls++;
      if (calls === 1) throw Object.assign(new Error('blocked'), { code: 'ENGINE_EXIT', stderr: 'unshare: operation not permitted' });
      return runProcess(...args);
    } });
  assert.equal(calls, 2); assert.equal(result.dynamicMode, 'trace');
});

test('isolated fixture pipeline returns both samples and preserves runtime behavior', { skip: !runtimeDir, timeout: 150000 }, async t => {
  const dir = tmp(t);
  const cases = [ ['luraph15', '001_vm_like_dispatch-obfuscated.lua'], ['ironbrew1', '001_vm_like_dispatch-ib1.lua'] ];
  for (const [engine, file] of cases) {
    const output = path.join(dir, engine + '.luau');
    const result = await runDynamicLuau(engine, path.join(examples, file), output, { tmpDir: dir, runtimeDir, timeoutMs: 100000 });
    assert.equal(result.dynamicMode, 'candidate');
    // Only execute the result if it is byte-for-byte the checked-in,
    // inspected 34-returning regression fixture, never arbitrary inputs.
    const actual = fs.readFileSync(output, 'utf8');
    assert.equal(actual, fs.readFileSync(path.join(examples, 'output', file), 'utf8'));
    const original = fs.readFileSync(path.join(examples, '001_vm_like_dispatch.lua'), 'utf8');
    const { LuauState } = await import('luau-web');
    const state = await LuauState.createAsync();
    try { await state.loadstring(`local function before()\n${original}\nend\nlocal function after()\n${actual}\nend\nassert(before() == 34 and after() == before())`, '=trusted-fixture', true)(); }
    finally { state.destroy(); }
  }
});

test('actual trace fallback remains available and is explicitly classified', { skip: !runtimeDir, timeout: 120000 }, async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.luau');
  fs.writeFileSync(input, 'print("trusted trace fixture")\nreturn 42\n');
  const result = await runDynamicLuau('ironbrew1', input, output, { tmpDir: dir, runtimeDir, timeoutMs: 90000 });
  assert.equal(result.dynamicMode, 'trace');
  assert.match(fs.readFileSync(output, 'utf8'), /dynamic trace/);
});

test('jail hides credentials and host files and has no network route', { skip: !runtimeDir, timeout: 30000 }, async t => {
  const dir = tmp(t), engine = path.join(dir, 'tools/Luraph/v15/deobf');
  fs.mkdirSync(engine, { recursive: true });
  fs.writeFileSync(path.join(engine, 'deob.py'), `import os, socket\nassert 'DISCORD_TOKEN' not in os.environ\nassert not os.path.exists('/etc/passwd')\nassert not os.path.exists('/home')\nassert not os.path.exists('/proc/self/environ')\ns=socket.socket(); s.settimeout(1)\ntry:\n s.connect(('1.1.1.1', 443))\n raise AssertionError('network was reachable')\nexcept OSError: pass\nopen('/work/result.luau','w').write('-- Deobfuscated by deobf (dynamic trace)\\nreturn 1\\n')\n`);
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.luau'); fs.writeFileSync(input, 'return 1');
  const r = await runDynamicLuau('luraph15', input, output, { tmpDir: dir, toolsRoot: path.join(dir, 'tools'), runtimeDir, timeoutMs: 20000 });
  assert.equal(r.dynamicMode, 'trace');
});


test('Landlock fallback runs both fixture engines and preserves the real trace fallback', { skip: !runtimeDir, timeout: 150000 }, async t => {
  const dir = tmp(t);
  for (const [engine, file] of [['luraph15', '001_vm_like_dispatch-obfuscated.lua'], ['ironbrew1', '001_vm_like_dispatch-ib1.lua']]) {
    const output = path.join(dir, engine + '.luau');
    let calls = 0;
    const result = await runDynamicLuau(engine, path.join(examples, file), output, { tmpDir: dir, runtimeDir, timeoutMs: 100000,
      runProcess: async (...args) => { if (++calls === 1) throw Object.assign(new Error('blocked'), { code: 'ENGINE_EXIT', stderr: 'unshare: operation not permitted' }); return runProcess(...args); } });
    assert.equal(calls, 2); assert.equal(result.dynamicMode, 'candidate');
    assert.equal(fs.readFileSync(output, 'utf8'), fs.readFileSync(path.join(examples, 'output', file), 'utf8'));
  }
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'trace.luau');
  fs.writeFileSync(input, 'print("trusted trace fixture")\nreturn 42\n');
  let calls = 0;
  const result = await runDynamicLuau('ironbrew1', input, output, { tmpDir: dir, runtimeDir, timeoutMs: 90000,
    runProcess: async (...args) => { if (++calls === 1) throw Object.assign(new Error('blocked'), { code: 'ENGINE_EXIT', stderr: 'unshare: operation not permitted' }); return runProcess(...args); } });
  assert.equal(result.dynamicMode, 'trace'); assert.match(fs.readFileSync(output, 'utf8'), /dynamic trace/);
});

test('empty and partial output trigger an isolated trace retry without hiding the candidate', async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), bin = path.join(dir, 'bin');
  fs.mkdirSync(bin); fs.writeFileSync(input, 'return 1');
  for (const f of ['luau', 'luau-ast']) fs.writeFileSync(path.join(bin, f), '', { mode: 0o755 });
  for (const [label, candidate, expected] of [
    ['empty', '-- engine header\n\n', 'empty'],
    ['partial', 'local x = 1\nerror("devirt: unlifted block")\n', 'partial'],
  ]) {
    const output = path.join(dir, label + '.luau'), calls = [];
    const result = await runDynamicLuau('ironbrew1', input, output, { tmpDir: dir, runtimeDir: bin,
      runProcess: async (cmd, args) => {
        assert.equal(cmd, '/usr/bin/unshare');
        const [root, plugin, mode] = args.slice(-3);
        assert.equal(plugin, 'ironbrew1'); calls.push(mode);
        fs.writeFileSync(path.join(root, 'work', 'result.luau'), mode === 'trace'
          ? '-- Deobfuscated by deobf (dynamic trace)\nprint(1)\n' : candidate);
      } });
    assert.deepEqual(calls, ['candidate', 'trace']);
    assert.equal(result.dynamicMode, expected); assert.equal(fs.readFileSync(output, 'utf8'), candidate);
    assert.match(fs.readFileSync(result.dynamicTrace.outputPath, 'utf8'), /dynamic trace/);
  }
});

test('trace retry failure preserves and identifies the incomplete candidate', async t => {
  const dir = tmp(t), input = path.join(dir, 'input.lua'), bin = path.join(dir, 'bin'), output = path.join(dir, 'result.luau');
  fs.mkdirSync(bin); fs.writeFileSync(input, 'return 1');
  for (const f of ['luau', 'luau-ast']) fs.writeFileSync(path.join(bin, f), '', { mode: 0o755 });
  const candidate = 'error("devirt: unsupported")\n';
  const result = await runDynamicLuau('ironbrew1', input, output, { tmpDir: dir, runtimeDir: bin,
    runProcess: async (cmd, args) => {
      if (args.at(-1) === 'trace' || cmd === '/usr/bin/python3.11') throw Object.assign(new Error('failed'), { code: 'ENGINE_EXIT', stderr: 'DYNAMIC_NAMESPACE_READY\n' });
      fs.writeFileSync(path.join(args.at(-3), 'work', 'result.luau'), candidate);
    } });
  assert.equal(result.dynamicMode, 'partial'); assert.equal(result.dynamicTrace, undefined);
  assert.equal(fs.readFileSync(output, 'utf8'), candidate);
});

const externalDir = process.env.DYNAMIC_EXTERNAL_SAMPLES_DIR;
test('external user samples reproduce incomplete results and generate labelled traces', { skip: !externalDir || !runtimeDir, timeout: 120000 }, async t => {
  const crypto = require('node:crypto');
  const dir = tmp(t);
  for (const [key, file, hash, mode] of [
    ['luraph15', 'luraph.lua', 'c7ff39155ae433085c9266aebc366db45534772740265b16a9c243b247377090', 'empty'],
    ['ironbrew1', 'ironbrew.lua', '6bff48bf32f765a92aad6c514988f6fd47b8ef9a95a3d1c2fc559ad2ae08f56c', 'partial'],
  ]) {
    const input = path.join(externalDir, file), output = path.join(dir, file);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'), hash);
    const result = await runDynamicLuau(key, input, output, { tmpDir: dir, runtimeDir,
      runProcess: async (...args) => {
        if (args[0] === '/usr/bin/unshare') throw Object.assign(new Error('namespaces blocked'), { code: 'ENGINE_EXIT' });
        return runProcess(...args);
      } });
    assert.equal(result.dynamicMode, mode); assert.ok(result.dynamicTrace);
    const trace = fs.readFileSync(result.dynamicTrace.outputPath, 'utf8');
    assert.match(trace, /Deobfuscated by deobf \(dynamic trace\)/);
    if (mode === 'empty') assert.match(trace, /0 statements recorded/);
    else assert.match(fs.readFileSync(output, 'utf8'), /error\("devirt:/);
  }
});
