'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runTool, buildInvocation } = require('../src/tools');
const { parseCommand } = require('../src/commands');
const { isToolCommand, userError } = require('../src/index');
const { t } = require('../src/i18n');
const root = path.resolve(__dirname, '../..');

test('77 commands and messages describe experimental limitations', () => {
  for (const cmd of ['.77', '.77deobf']) {
    assert.equal(parseCommand(`${cmd} 77Fuscator https://example.com/a.lua`).tool.key, 'f77');
    assert.ok(isToolCommand(cmd));
  }
  for (const lang of ['en', 'ar', 'rs']) {
    assert.ok(t('help_cmd_77', lang).includes('.77'));
    assert.ok(t('status_77_note', lang));
    assert.equal(userError({ code: 'F77_FAILED', message: 'private @everyone' }, lang), t('err_77_failed', lang));
  }
});

test('77 passes strict mode, independently decompiles bytecode, formats and cleans temporary files', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'unluac.jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const calls = [];
  const options = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir }, runProcess: async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === engine) {
      assert.ok(args.includes('--strict'));
      fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
      return { stdout: "Unliftable instructions (NOP'd): 0\n", stderr: '' };
    }
    assert.deepEqual(args.slice(0, 2), ['-jar', jar]);
    return { stdout: 'return 42\n', stderr: '' };
  }};
  const result = await runTool('f77', input, output, options);
  assert.equal(calls.length, 2); assert.equal(result.engineKey, 'f77');
  assert.match(fs.readFileSync(output, 'utf8'), /By Arena Deobfuscations[\s\S]*Credit To MooNard[\s\S]*return 42/);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['engine', 'in.lua', 'out.lua', 'unluac.jar']);
});

test('77 rejects lift failures, malformed bytecode and empty, invalid, or oversized source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-fail-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  for (const mode of ['unliftable', 'bad-header', 'empty', 'invalid', 'oversized']) {
    fs.writeFileSync(output, 'stale');
    let decodeCalls = 0;
    const options = { tmpDir: dir, maxOutputBytes: mode === 'oversized' ? 32 : 1024 * 1024,
      paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir }, runProcess: async (cmd, args) => {
        if (cmd === engine) {
          if (mode === 'unliftable') throw Object.assign(new Error('private @everyone'), { code: 'ENGINE_EXIT' });
          fs.writeFileSync(args[args.indexOf('-o') + 1], mode === 'bad-header' ? Buffer.alloc(12) : Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
          return { stdout: '', stderr: '' };
        }
        decodeCalls++;
        return { stdout: mode === 'empty' ? '-- comment only' : mode === 'invalid' ? 'local = )' : 'return ' + '1'.repeat(100), stderr: '' };
      }};
    await assert.rejects(runTool('f77', input, output, options), e => ['F77_FAILED', 'OUTPUT_LIMIT'].includes(e.code));
    assert.equal(fs.existsSync(output), false, mode);
    assert.equal(fs.readdirSync(dir).some(name => name.endsWith('.luac')), false, mode);
    if (mode === 'unliftable' || mode === 'bad-header') assert.equal(decodeCalls, 0);
  }
});

test('real 77Fuscator to unluac to formatter pipeline on trusted hello fixture', { skip: !process.env.F77_INTEGRATION }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-integration-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, '77Fuscator/tests/hello-obfuscated.lua'), output = path.join(dir, 'result.lua');
  const result = await runTool('f77', input, output, { tmpDir: dir, timeoutMs: 120000 });
  const source = path.join(root, '77Fuscator/tests/hello.lua');
  const original = spawnSync('lua5.1', [source], { encoding: 'utf8', timeout: 10000 });
  assert.equal(original.status, 0, original.stderr);
  // The emitted bytecode is Lua 5.1 regardless of the source syntax unluac
  // chooses. Check it separately instead of feeding 5.2 goto source to Lua 5.1.
  const bytecode = path.join(dir, 'hello.luac');
  const invocation = buildInvocation('f77', input, bytecode);
  const lift = spawnSync(invocation.command, invocation.args, { cwd: invocation.cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(lift.status, 0, lift.stderr);
  const recoveredBytecode = spawnSync('lua5.1', [bytecode], { encoding: 'utf8', timeout: 10000 });
  assert.equal(recoveredBytecode.status, 0, recoveredBytecode.stderr);
  assert.equal(recoveredBytecode.stdout, original.stdout);
  const recovered = spawnSync(result.syntax === 'lua52' ? 'lua5.2' : 'lua5.1', [output], { encoding: 'utf8', timeout: 10000 });
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.equal(recovered.stdout, original.stdout);
});

test('77 preserves Lua 5.2 goto output with an explicit Luau warning, but rejects invalid Lua', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-goto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  let source = 'goto done\n::done::\nreturn 42\n';
  const options = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } };
  const result = await runTool('f77', input, output, options);
  assert.equal(result.formattingWarning, true);
  assert.equal(result.validator, 'luaparse-lua52');
  assert.match(fs.readFileSync(output, 'utf8'), /goto done/);
  source = 'goto done\n::done::\nlocal = )';
  await assert.rejects(runTool('f77', input, output, options), { code: 'F77_FAILED' });
  assert.equal(fs.existsSync(output), false);
  source = 'goto done\n::done::\nreturn _UPVALUE0_';
  await assert.rejects(runTool('f77', input, output, options), { code: 'F77_FAILED' });
  assert.equal(fs.existsSync(output), false);
  source = 'return "goto done ::done:: _UPVALUE0_"';
  const noGoto = await runTool('f77', input, output, options);
  assert.notEqual(noGoto.formattingWarning, true);
});

test('77 reconstructs the pinned bf3d 0.6.1 sample without executing it', { skip: !process.env.F77_SAMPLE_PATH }, async t => {
  const crypto = require('node:crypto');
  const sample = process.env.F77_SAMPLE_PATH;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(sample)).digest('hex'),
    'bf3d59ed16d96168211676348f2b2ce677d5b7aa2e256fb426628291f651ecd9');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-bf3d-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'result.lua');
  const result = await runTool('f77', sample, output, { tmpDir: dir, timeoutMs: 120000 });
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /GetService/);
  assert.match(result.stdout, /Unliftable instructions \(NOP'd\): 0/);
  if (result.formattingWarning) {
    assert.equal(result.validator, 'luaparse-lua52');
    assert.ok(require('luaparse').parse(source, { luaVersion: '5.2', scope: true }).body.length);
  }
});
