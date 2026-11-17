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
    assert.equal(userError({ code: 'F77_FAILED', stage: 'constructor' }, lang), t('err_77_failed', lang));
    for (const stage of ['lift', 'bytecode', 'decompile', 'upvalues', 'source']) {
      const message = userError({ code: 'F77_FAILED', stage, message: 'private @everyone' }, lang);
      assert.equal(message, t(`err_77_${stage}`, lang));
      assert.doesNotMatch(message, /private|@everyone/);
    }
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

test('77 replaces only proven pure decoder calls with literal results', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-pure-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = 'local function d(x) local t = {[1]="Players"} return t[x] end\nlocal v = d(1)\nreturn v\n';
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  assert.equal(result.pureStrings, 1);
  assert.match(fs.readFileSync(output, 'utf8'), /local v = "Players"/);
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

test('trusted 77 benchmark maintains output after lifting and decompilation', { skip: !process.env.F77_INTEGRATION }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-benchmark-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, '77Fuscator/tests/benchmark-obfuscated.lua');
  const original = path.join(root, '77Fuscator/tests/benchmark.lua');
  const output = path.join(dir, 'output.lua'), bytecode = path.join(dir, 'output.luac');
  const result = await runTool('f77', input, output, { tmpDir: dir, timeoutMs: 120000 });
  const invocation = buildInvocation('f77', input, bytecode);
  const lift = spawnSync(invocation.command, invocation.args, { cwd: invocation.cwd, encoding: 'utf8', timeout: 120000 });
  assert.equal(lift.status, 0, lift.stderr);
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 10000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout.split('\n').filter(line => !line.startsWith('Time:')).join('\n');
  };
  const expected = run('lua5.1', original);
  assert.equal(run('lua5.1', bytecode), expected);
  assert.equal(run(result.syntax === 'lua52' ? 'lua5.2' : 'lua5.1', output), expected);
  if (result.syntax !== 'lua52' && process.env.F77_LUAU) assert.equal(run(process.env.F77_LUAU, output), expected);
});

test('77 preserves Lua 5.2 goto output with an explicit Luau warning, but rejects invalid Lua', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-goto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  let source = 'while condition do goto done end\n::done::\nreturn 42\n';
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
  // Do not publish a partially rewritten source if another jump is unsupported.
  source = 'if x then goto one end\nx = 1\n::one::\nwhile x do goto two end\n::two::\nreturn x';
  const partial = await runTool('f77', input, output, options);
  assert.equal(partial.formattingWarning, true);
  assert.match(fs.readFileSync(output, 'utf8'), /goto one/);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /__f77_skip/);
  source = 'goto done\n::done::\nlocal = )';
  await assert.rejects(runTool('f77', input, output, options), { code: 'F77_FAILED' });
  assert.equal(fs.existsSync(output), false);
  source = 'goto done\n::done::\nreturn _UPVALUE0_';
  await assert.rejects(runTool('f77', input, output, options), { code: 'F77_FAILED' });
  assert.equal(fs.existsSync(output), false);
  source = 'return "goto done ::done:: _UPVALUE0_"';
  const noGoto = await runTool('f77', input, output, options);
  assert.notEqual(noGoto.formattingWarning, true);
  source = 'if condition then goto done end\nvalue = 42\n::done::\nreturn value';
  const structured = await runTool('f77', input, output, options);
  assert.equal(structured.structuredGotos, 1);
  assert.notEqual(structured.formattingWarning, true);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /\bgoto\b|::/);
  const rejected = await runTool('f77', input, output, { ...options, luauCompileExecutable: 'luau-compile',
    runValidationProcess: async () => { throw new Error('compiler rejected'); } });
  assert.equal(rejected.formattingWarning, true);
  assert.match(fs.readFileSync(output, 'utf8'), /goto done/);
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
  assert.match(source, /possible XOR string literals \(unverified; code unchanged\)/);
  assert.match(source, /-- "Players"/);
  assert.match(source, /-- Possible XOR plaintext \(unverified; call unchanged\): "Players"/);
  assert.equal(result.ambiguousHandler, true);
  // Its decoder depends on environment-provided string/bit functions. We must
  // not turn the XOR hints into executable literals without proving them.
  assert.equal(result.pureStrings, 0);
  assert.match(source, /L4_1 = L4_1\(L5_1, L6_1, L7_1\)/);
  assert.match(source, /return \.\.\./);
  assert.ok(result.structuredGotos >= 1);
  assert.notEqual(result.formattingWarning, true);
  assert.doesNotMatch(source, /\bgoto\s+lbl_|::lbl_/);
  assert.match(source, /local __f77_shared_string\s*=/);
  assert.match(source, /for L5_3, L6_3 in L2_3, L3_3, L4_3 do/);
  assert.match(source, /elseif L1_2 then/);
  assert.match(source, /-- "Instant Money"/);
  assert.match(source, /-- "Plant Farm \[WITH DUPE\]"/);
  assert.match(result.stdout, /Unliftable instructions \(NOP'd\): 0/);
  if (result.formattingWarning) {
    assert.equal(result.validator, 'luaparse-lua52');
    assert.ok(require('luaparse').parse(source, { luaVersion: '5.2', scope: true }).body.length);
  }
});

test('77 reports safe failure stages without exposing decoder output and removes temporary files', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-stages-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  for (const stage of ['lift', 'bytecode', 'decompile', 'upvalues', 'source']) {
    const options = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
      runProcess: async (cmd, args) => {
        if (cmd === engine) {
          fs.writeFileSync(args[args.indexOf('--string-hints') + 1], '[{"Value":"temporary"}]');
          if (stage === 'lift') throw Object.assign(new Error('private @everyone'), { code: 'ENGINE_EXIT' });
          fs.writeFileSync(args[args.indexOf('-o') + 1], stage === 'bytecode' ? Buffer.alloc(12) : Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
          return { stdout: '', stderr: '' };
        }
        if (stage === 'decompile') throw Object.assign(new Error('private @everyone'), { code: 'ENGINE_EXIT' });
        return { stdout: stage === 'upvalues' ? 'return _UPVALUE0_' : 'local = )', stderr: '' };
      } };
    await assert.rejects(runTool('f77', input, output, options), e => e.code === 'F77_FAILED' && e.stage === stage);
    assert.equal(fs.existsSync(output), false);
    assert.equal(fs.readdirSync(dir).some(name => name.endsWith('.luac') || name.endsWith('.hints.json')), false);
  }
});

test('77 candidate strings are escaped, bounded comments, not code replacements', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-hints-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const options = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        fs.writeFileSync(args[args.indexOf('--string-hints') + 1], JSON.stringify([
          { Value: 'possible "name"' }, { Value: 'possible "name"' }, { Value: 'bad\nprint(1)' }, { Value: 'x'.repeat(513) },
        ]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'return 42\n', stderr: '' };
    } };
  await runTool('f77', input, output, options);
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /return 42/);
  assert.match(text, /unverified; code unchanged/);
  assert.equal((text.match(/possible \\"name\\"/g) || []).length, 1);
  assert.doesNotMatch(text, /bad|print\(1\)|x{513}/);
  assert.equal(fs.readdirSync(dir).some(name => name.endsWith('.hints.json')), false);
});

test('source-built unluac is preferred locally; explicit UNLUAC_JAR still overrides it', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-jar-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const built = path.join(dir, 'MoonSec', 'deps', 'unluac', 'build', 'unluac.jar');
  fs.mkdirSync(path.dirname(built), { recursive: true }); fs.writeFileSync(built, '');
  const tools = path.join(root, 'DiscordBot', 'src', 'tools.js');
  const call = env => spawnSync(process.execPath, ['-e', `console.log(require(${JSON.stringify(tools)}).paths().unluacJar)`], { encoding: 'utf8', env });
  const env = { ...process.env, TOOLS_ROOT: dir }; delete env.UNLUAC_JAR;
  let result = call(env); assert.equal(result.status, 0, result.stderr); assert.equal(result.stdout.trim(), built);
  result = call({ ...env, UNLUAC_JAR: '/tmp/explicit-custom.jar' });
  assert.equal(result.status, 0, result.stderr); assert.equal(result.stdout.trim(), '/tmp/explicit-custom.jar');
});

test('77 does not consume stale sidecars or delete a conflicting input', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-stale-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  const bytecode = path.join(dir, 'f77-out.lua.luac'), hints = path.join(dir, 'f77-out.lua.hints.json');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  fs.writeFileSync(bytecode, Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
  fs.writeFileSync(hints, '[{"Value":"stale secret"}]');
  const options = { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async () => ({ stdout: '', stderr: '' }) };
  await assert.rejects(runTool('f77', input, output, options), e => e.code === 'F77_FAILED' && e.stage === 'bytecode');
  assert.equal(fs.existsSync(bytecode), false);
  assert.equal(fs.existsSync(hints), false);
  fs.writeFileSync(bytecode, 'do not delete');
  await assert.rejects(runTool('f77', bytecode, output, options), e => e.code === 'F77_FAILED');
  assert.equal(fs.readFileSync(bytecode, 'utf8'), 'do not delete');
});
