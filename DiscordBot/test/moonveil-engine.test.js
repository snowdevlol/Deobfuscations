'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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
  const luauvmp = require('../src/luauvmp');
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

test('a failed deobfuscator falls back to the static worker and says which ran', async () => {
  const luauvmp = require('../src/luauvmp');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const cli = await stubCli(dir, 'exit 1');
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    const result = await luauvmp.runVmp('mnv', input, path.join(dir, 'out.lua'), {
      tmpDir: dir,
      env: { MOONVEIL_CS_ENABLED: '1', MOONVEIL_EXECUTABLE: cli, LUAU_BIN: luau },
      runProcess: async () => ({ code: 1 }),
    }).catch(caught => caught);
    if (result.code) {
      // The static worker is missing or failed too; the reason the deobfuscator
      // was skipped must still survive to the caller.
      assert.ok(['MNV_RUNTIME_FAILED', 'VMP_FAILED', 'VMP_UNAVAILABLE'].includes(result.code), result.code);
      assert.equal(result.runtimeFailure, 'MNV_RUNTIME_FAILED');
    } else {
      assert.equal(result.fallbackFrom, 'runtime');
      assert.equal(result.runtimeFailure, 'MNV_RUNTIME_FAILED');
      assert.notEqual(result.engine, 'moonveil-runtime');
    }
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('.mnv keeps the static worker when the deobfuscator is not enabled', async () => {
  const luauvmp = require('../src/luauvmp');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv-cs-'));
  try {
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\n');
    // The static engine is installed in this image, so the runtime engine must
    // not be reached even when it is enabled.
    const result = await luauvmp.runVmp('mnv', input, path.join(dir, 'out.lua'), { runProcess: async () => ({ code: 1 }) })
      .catch(caught => caught);
    assert.ok(['VMP_UNAVAILABLE', 'VMP_FAILED'].includes(result.code) || result.outputPath);
    assert.notEqual(result.engine, 'moonveil-runtime');
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});
