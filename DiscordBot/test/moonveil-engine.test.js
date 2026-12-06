'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const engine = require('../src/moonveil-engine');

/** A stand-in for the built CLI: copies a fixture over the -o target. */
async function stubCli(dir, body) {
  const cli = path.join(dir, 'MoonVeil');
  await fs.promises.writeFile(cli, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return cli;
}

test('the runtime engine is off unless the operator turns it on', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'return 1\n');
    const error = await engine.runMoonVeilRuntime(input, path.join(dir, 'out.lua'), { env: {} }).catch(caught => caught);
    assert.equal(error.code, 'MNV_RUNTIME_DISABLED');
    assert.equal(fs.existsSync(path.join(dir, 'out.lua')), false);
    assert.deepEqual(engine.availability({}), { available: false, reason: 'disabled' });
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('a host without the built CLI or without luau says which one is missing', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 0');
    assert.equal(engine.availability({ MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli }).reason, 'no-luau');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    assert.equal(engine.availability({ MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau }).available, true);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('a run produces the source the CLI wrote, marked as a runtime result', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'cp "$2" "$4"');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const output = path.join(dir, 'out.lua');
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async (command, args, options) => {
        // prlimit wraps the CLI when it exists; the last two arguments are in/out.
        assert.ok(args.includes('-o'));
        assert.equal(fs.readFileSync(args[args.length - 3], 'utf8'), 'local x = 1\n');
        // The dump scratch space is this run's own directory, not the install tree.
        const scratch = options.env.MOONVEIL_WORKDIR;
        assert.ok(scratch && fs.statSync(scratch).isDirectory(), 'the run gets its own scratch dir');
        assert.equal(scratch.startsWith(options.env.HOME), true, 'scratch stays inside the run directory');
        fs.writeFileSync(args[args.length - 1], 'print("recovered")\n');
        return { code: 0 };
      },
    });
    assert.equal(result.engine, 'moonveil-runtime');
    assert.equal(result.runtimeEngine, true);
    assert.equal(result.reviewWarning, true);
    assert.equal(fs.readFileSync(output, 'utf8'), 'print("recovered")\n');
    // Nothing from the run outlives it, scratch space included.
    assert.deepEqual(fs.readdirSync(dir).filter(name => name.startsWith('moonveil-runtime-')), [],
      'the run directory and its scratch space are removed');
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('an unchanged or empty answer is a failure, not a result', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 0');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const env = { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau };
    const empty = await engine.runMoonVeilRuntime(input, path.join(dir, 'a.lua'), { env, runProcess: async () => ({ code: 0 }) })
      .catch(caught => caught);
    assert.equal(empty.code, 'MNV_RUNTIME_FAILED');
    const same = await engine.runMoonVeilRuntime(input, path.join(dir, 'b.lua'), {
      env,
      runProcess: async (command, args) => { fs.copyFileSync(input, args[args.length - 1]); return { code: 0 }; },
    }).catch(caught => caught);
    assert.equal(same.code, 'MNV_RUNTIME_FAILED');
    assert.equal(fs.existsSync(path.join(dir, 'b.lua')), false);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('.mnv runs the vendored deobfuscator first when the operator enabled it', async () => {
  const luauvmp = require('../src/moonveil-v1/luauvmp');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 0');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const output = path.join(dir, 'out.lua');
    const commands = [];
    const result = await luauvmp.runVmp('mnv', input, output, {
      tmpDir: dir,
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async (command, args, opts) => {
        commands.push(command);
        assert.equal(opts.cleanupProcessGroup, true);
        assert.equal(fs.readFileSync(args[args.length - 3], 'utf8'), 'local x = 1\n');
        fs.writeFileSync(args[args.length - 1], 'print("from the deobfuscator")\n');
      },
    });
    assert.equal(result.engine, 'moonveil-runtime', 'the deobfuscator is the primary path');
    assert.equal(result.runtimeEngine, true);
    assert.equal(result.reviewWarning, true);
    assert.equal(fs.readFileSync(output, 'utf8'), 'print("from the deobfuscator")\n');
    assert.equal(commands.length, 1);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test("a failed run carries the deobfuscator's own reason, not a generic code", async () => {
  const luauvmp = require('../src/moonveil-v1/luauvmp');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 1');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const error = await luauvmp.runVmp('mnv', input, path.join(dir, 'out.lua'), {
      tmpDir: dir,
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async () => {
        throw Object.assign(new Error('process exited with code 1'), {
          code: 'ENGINE_EXIT', exitCode: 1,
          stderr: 'FAILED: unsupported MoonVeil variant (v1.4.7)\n',
        });
      },
    }).catch(caught => caught);
    assert.equal(error.code, 'MNV_RUNTIME_FAILED');
    // The exit status travels with the reason, so a silent kill is never
    // reported as "no reason was printed".
    assert.equal(error.detail, 'exit code 1: FAILED: unsupported MoonVeil variant (v1.4.7)');
    assert.equal(fs.existsSync(path.join(dir, 'out.lua')), false);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('without the deobfuscator .mnv refuses instead of lifting a partial program', async () => {
  const luauvmp = require('../src/moonveil-v1/luauvmp');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    // The static LuauVMP worker may be installed on this host; it must not be
    // reachable from `.mnv` any more.
    const error = await luauvmp.runVmp('mnv', input, path.join(dir, 'out.lua'), { env: {} })
      .catch(caught => caught);
    assert.equal(error.code, 'MNV_RUNTIME_DISABLED');
    assert.equal(error.detail, 'disabled');
    assert.equal(fs.existsSync(path.join(dir, 'out.lua')), false);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('the CLI failure line is bounded, unlabelled text still counts, and runs lose their paths', () => {
  assert.equal(
    engine.cliFailure({ stderr: 'noise\nFAILED: cannot read /tmp/moonveil-runtime-abc/work/x.luau\n' }),
    'FAILED: cannot read <path>');
  // A line the CLI did not label is still better than "no reason was printed".
  assert.equal(engine.cliFailure({ stderr: 'Failed to create CoreCLR, HRESULT: 0x8007000E\n' }),
    'Failed to create CoreCLR, HRESULT: 0x8007000E');
  assert.equal(engine.cliFailure({ stderr: 'warning only\n' }), 'warning only');
  assert.equal(engine.cliFailure({ stdout: 'FAILED: no entry\n' }), 'FAILED: no entry');
  assert.equal(engine.cliFailure({ stderr: '   \n' }), null);
  assert.equal(engine.cliFailure({ stderr: 'FAILED: ' + 'x'.repeat(400) }).length, 200);
  assert.equal(engine.exitSummary({ exitCode: 1, signal: null }), 'exit code 1');
  assert.equal(engine.exitSummary({ exitCode: null, signal: 'SIGXFSZ' }), 'signal SIGXFSZ');
  assert.equal(engine.exitSummary({}), '');
});

test('a silently killed run reports the signal that killed it', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 1');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const error = await engine.runMoonVeilRuntime(input, path.join(dir, 'out.lua'), {
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async () => {
        throw Object.assign(new Error('process exited with code null'), {
          code: 'ENGINE_EXIT', exitCode: null, signal: 'SIGXFSZ', stderr: '',
        });
      },
    }).catch(caught => caught);
    assert.equal(error.code, 'MNV_RUNTIME_FAILED');
    assert.equal(error.detail, 'signal SIGXFSZ');
    assert.equal(error.cliSignal, 'SIGXFSZ');
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('a zero exit that wrote nothing says so instead of blaming the input', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 0');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const error = await engine.runMoonVeilRuntime(input, path.join(dir, 'out.lua'), {
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async () => ({ code: 0, stdout: '', stderr: '' }),
    }).catch(caught => caught);
    assert.equal(error.code, 'MNV_RUNTIME_FAILED');
    assert.equal(error.detail, 'exit code 0 with no output file');
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('a 2.x chunk is read without the 1.4.x CLI, and says which build it is', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    await fs.promises.writeFile(input,
      '-- This script was generated using MoonVeil 2.0.5-beta [https://moonveil.cc]\n'
      + 'return({\n  i = {},\n  j = function(a, b, c, d) a.i[d] = b - c return a.i[d] end,\n'
      + '  H = function(a) local b = a.i[3] or a:j(10, 3, 3) return b end,\n}):H()\n');
    // No MOONVEIL_EXECUTABLE on purpose: 2.x needs the interpreter, not the CLI.
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: '/bin/true' },
      runProcess: async () => ({ code: 0, stdout: '0\tN\t7\n', stderr: '' }),
    });
    assert.equal(result.engine, 'moonveil-2x');
    assert.equal(result.moonveilV2.version, '2.0.5-beta');
    assert.equal(result.moonveilV2.inlined, 1);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('the 2.x pass folds the boxed reads when the fold is proved', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-box-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await fs.promises.writeFile(input, [
      '-- This script was generated using MoonVeil 2.0.5-beta [https://moonveil.cc]',
      'return({',
      '  i = {},',
      '  j = function(a, b, c, d) a.i[d] = b - c return a.i[d] end,',
      '  H = function(a)',
      '    local d, b d = {[1] = 3, [3] = d} d[2] = d',
      '    b = a.i[3] or a:j(10, 3, 3)',
      '    print(d[2][d[1]], x[2][x[1]])',
      '    return b',
      '  end,',
      '}):H()',
      '',
    ].join('\n'));
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: luau },
      // Every run ends identically, so every candidate is proved and the most
      // readable one wins: this is about the chain, not about luau.
      runProcess: async () => ({ code: 0, stdout: '0\tN\t7\n', stderr: '' }),
    });
    assert.equal(result.moonveilV2.boxes, true);
    assert.equal(result.moonveilV2.formatted, true);
    const written = await fs.promises.readFile(output, 'utf8');
    // The box is read back to the value it holds: `d` is the value, and the
    // ring's own boxed read keeps its shape because `x` is not one of its boxes.
    assert.match(written, /print\(d, x\[3\]\)/);
    assert.doesNotMatch(written, /\[1\] = 3/);
    assert.doesNotMatch(written, /\[2\]\[/);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('a build whose decoder cannot be reached still ships what was proved', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-partial-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await fs.promises.writeFile(input, [
      '-- This script was generated using MoonVeil 2.0.26 [https://moonveil.cc]',
      'return({',
      '  i = {},',
      '  j = function(a, b, c, d) a.i[d] = b - c return a.i[d] end,',
      '  H = function(a)',
      '    local d, b b = 1',
      '    repeat',
      '      if b < 2 then d = a.i[3] or a:j(10, 3, 3) b = 5',
      '      elseif b < 5 then d = 2 b = 8',
      '      elseif b < 9 then d = 3 b = 11',
      '      else return d end',
      '    until false',
      '  end,',
      '}):H()',
      '',
    ].join('\n'));
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: luau },
      // `M` is what the probe says when the machine table has no such decoder:
      // the operand stays as the chunk wrote it, and the rest still ships.
      runProcess: async () => ({ code: 0, stdout: '0\tM\n', stderr: '' }),
    });
    assert.equal(result.moonveilV2.sites, 1);
    assert.equal(result.moonveilV2.inlined, 0);
    assert.equal(result.moonveilV2.linear, true);
    assert.equal(result.moonveilV2.formatted, true);
    const written = await fs.promises.readFile(output, 'utf8');
    assert.match(written, /a\.i\[3\] or a:j\(10, 3, 3\)/);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('the 2.x reply says which delivery happened, with no empty placeholder', () => {
  const { v2Note } = engine;
  const { t } = require('../src/i18n');
  const cases = [
    { info: { layoutOnly: true, formatted: false, version: '2.0.12-beta' }, expect: 'status_mnv_v2_folded' },
    { info: { layoutOnly: true, formatted: true, version: '2.0.26' }, expect: 'status_mnv_v2_layout' },
    { info: { layoutOnly: false, formatted: true, version: '2.0.5-beta', inlined: 924, sites: 924 }, expect: 'status_mnv_v2_constants' },
    { info: { layoutOnly: false, formatted: false, version: '2.0.15-beta', inlined: 319, sites: 319 }, expect: 'status_mnv_v2_constants' },
  ];
  for (const { info, expect } of cases) {
    const note = v2Note(info);
    assert.equal(note.key, expect, info.version);
    const text = t(note.key, 'en', note.params);
    assert.doesNotMatch(text, /\{[a-z]+\}/, `${note.key} left a placeholder`);
    assert.ok(text.includes(info.version) || note.key === 'status_mnv_v2_constants');
  }
});

test('operands that cannot be proved are dropped, and the rest still ships', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-drop-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await fs.promises.writeFile(input, [
      '-- This script was generated using MoonVeil 2.0.5-beta [https://moonveil.cc]',
      'return({',
      '  i = {},',
      '  j = function(a, b, c, d) a.i[d] = b - c return a.i[d] end,',
      '  H = function(a)',
      '    local d, b d = {[1] = 3, [3] = d} d[2] = d',
      '    repeat',
      '      if b < 2 then b = a.i[3] or a:j(10, 3, 3)',
      '      elseif b < 5 then b = 8',
      '      elseif b < 9 then b = 11',
      '      else return d[2][d[1]] end',
      '    until false',
      '  end,',
      '}):H()',
      '',
    ].join('\n'));
    let calls = 0;
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: luau },
      runProcess: async () => {
        calls += 1;
        // 1: the decoder probe, 2: the upload, 3: the operand rewrite, then the
        // folds. The rewrite runs one way and the upload another, so the pass
        // must drop it and keep what the later steps prove.
        if (calls === 1) return { code: 0, stdout: '0\tN\t7\n', stderr: '' };
        return { code: 0, stdout: calls === 3 ? 'different\n' : 'same\n', stderr: '' };
      },
    });
    assert.equal(result.moonveilV2.dropped, true);
    assert.equal(result.moonveilV2.inlined, 0);
    assert.equal(result.moonveilV2.boxes, true);
    const written = await fs.promises.readFile(output, 'utf8');
    assert.match(written, /a\.i\[3\] or a:j\(10, 3, 3\)/);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('a 2.x chunk whose banner was stripped is still read as 2.x', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    // Same machine, no `-- This script was generated using …` line: a cleaner,
    // or the uploader, dropped it. The shape has to be the evidence.
    await fs.promises.writeFile(input,
      'return({\n  i = {},\n  j = function(a, b, c, d) a.i[d] = b - c return a.i[d] end,\n'
      + '  H = function(a) local b = a.i[3] or a:j(10, 3, 3) return b end,\n}):H()\n');
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: '/bin/true' },
      runProcess: async () => ({ code: 0, stdout: '0\tN\t7\n', stderr: '' }),
    });
    assert.equal(result.engine, 'moonveil-2x');
    // All it can say without a build number is the family.
    assert.equal(result.moonveilV2.version, '2.x');
    assert.equal(result.moonveilV2.inlined, 1);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('`.mnv2` refuses instead of delivering the machine when the lift fails', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-refuse-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    // A 2.x-shaped chunk with no program to read: the pass can lay it out but
    // nothing can be written back as Lua, which is exactly the case that used
    // to come back as a tidier VM.
    await fs.promises.writeFile(input,
      'return({\n  i = {},\n  H = function(a) local b = a.i[3] return b end,\n}):H()\n');
    const error = await engine.runMoonVeilRuntime(input, output, {
      mode: 'v2',
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: '/bin/true' },
      runProcess: async () => ({ code: 0, stdout: '0\tN\t7\n', stderr: '' }),
    }).catch(caught => caught);
    // This chunk has no machine to read at all, so the answer is the reader's,
    // not a missing opcode rule — and either way it is a refusal.
    assert.equal(error.code, 'MNV_V2_NOT_READ');
    assert.equal(error.detail, '2.x');
    // Nothing was written under the name that promises source.
    assert.equal(fs.existsSync(output), false);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('the delivered 2.x file is a program, not the register file it came from', async (t) => {
  const bin = process.env.LUAU_BIN || 'luau';
  if (spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10000 }).error) {
    return t.skip('luau is not installed');
  }
  const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
  if (!fs.existsSync(sample)) return t.skip('sample is not in this checkout');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-tidy-'));
  try {
    const output = path.join(dir, 'out.lua');
    const result = await engine.runMoonVeilRuntime(sample, output, {
      mode: 'v2',
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: bin },
      tmpDir: dir,
      timeoutMs: 180000,
    });
    const written = await fs.promises.readFile(output, 'utf8');
    // The names are the program's: no slot number survives the tidy.
    assert.doesNotMatch(written, /\br\d+\b/);
    assert.doesNotMatch(written, /for i = 1, 10, 1/);
    assert.match(written, /for i = 1, 10 do/);
    assert.match(written, /for index, value in pairs/);
    assert.match(written, /print\("hello world!"\)/);
    // And the reply knows which steps it proved.
    assert.ok(result.moonveilV2.cleaned.includes('register-names'));
    assert.ok(result.moonveilV2.cleaned.includes('unit-for-step'));
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('MoonVeil behavior comparisons preserve output whitespace and reject process failures', async () => {
  let count = 0;
  const differ = {runProcess:async()=>({stdout:++count === 1 ? '  value\n' : 'value\n',stderr:''})};
  assert.equal(await engine.sameBehaviour(differ,'original','candidate','/bin/true'),false);
  count=0;
  const blank = {runProcess:async()=>({stdout:++count === 1 ? '\nvalue\n' : 'value\n',stderr:''})};
  assert.equal(await engine.sameBehaviour(blank,'original','candidate','/bin/true'),false);
  for (const code of ['ENOENT','EACCES','ETIMEDOUT','OUTPUT_LIMIT']) {
    const missing={runProcess:async()=>{throw Object.assign(new Error('could not run'),{code});}};
    assert.equal(await engine.sameBehaviour(missing,'original','candidate','/bin/true'),false,code);
  }
  const signal={runProcess:async()=>{throw Object.assign(new Error('stopped'),{code:'ENGINE_EXIT',exitCode:null,signal:'SIGKILL'});}};
  assert.equal(await engine.sameBehaviour(signal,'original','candidate','/bin/true'),false);
});

test('real Luau comparisons distinguish whitespace in printed output', {skip:!process.env.LUAU_BIN,timeout:15000}, async () => {
  assert.equal(await engine.sameBehaviour({}, 'print("  value")', 'print("value")', process.env.LUAU_BIN), false);
  assert.equal(await engine.sameBehaviour({}, 'print("same")', 'print("same")', process.env.LUAU_BIN), true);
});
