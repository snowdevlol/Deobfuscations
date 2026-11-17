'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const luaparse = require('luaparse');
const { runTool } = require('../src/tools');

const root = path.join(__dirname, '..', '..', 'Hercules');
const adapter = path.join(root, 'deobfuscator', 'bot_adapter.py');
const python = process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3';

function runAdapter(sampleName, outDir) {
  const input = path.join(root, 'Samples', sampleName);
  const output = path.join(outDir, `${sampleName}.decoded.lua`);
  const result = spawnSync(python, [adapter, input, output], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
  });
  return { ...result, output };
}

test('statically deobfuscates bundled Hercules VM and BytecodeEncoder samples into syntax-valid Lua', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-samples-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const lua51 = runAdapter('sample_calculator_maximum.lua', dir);
  assert.equal(lua51.status, 0, lua51.stderr);
  assert.match(lua51.stdout, /HERCULES_V1:MODE=decompiled/);
  const source51 = fs.readFileSync(lua51.output, 'utf8');
  assert.match(source51, /^-- deobfuscated by Arena Deobfuscations \(Hercules\)/);
  assert.doesNotThrow(() => luaparse.parse(source51, { luaVersion: '5.1', scope: true }));

  const lua53 = runAdapter('sample_BE.lua', dir);
  assert.equal(lua53.status, 0, lua53.stderr);
  assert.match(lua53.stdout, /HERCULES_V1:MODE=source/);
  const source53 = fs.readFileSync(lua53.output, 'utf8');
  assert.doesNotThrow(() => luaparse.parse(source53, { luaVersion: '5.3', scope: true }));
});

test('VM decompiler assigns to the stable local name, not the previous expression', () => {
  const script = [
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OP_NAME_BY_NUM',
    'from deobfhercules.vm_decompiler_v2 import DecompilerV2, RegState',
    'opcode = next(k for k, v in OP_NAME_BY_NUM.items() if v == "LOADBOOL")',
    'decompiler = DecompilerV2(Chunk())',
    'reg = RegState(values={0: "type(debug)"}, declared={0}, names={0: "v0"})',
    'print(decompiler._handle(Instruction(S=opcode, A=0, B=0), 0, [], reg, [1], "", set()))',
  ].join('\n');
  const result = spawnSync(python, ['-c', script], {
    cwd: path.join(root, 'deobfuscator'), encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'v0 = false');
});

test('runs the real Hercules adapter through the bot process pipeline', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-e2e-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, 'Samples', 'sample_calculator_maximum.lua');
  const output = path.join(dir, 'decoded.lua');
  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: adapter }, tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 1024 * 1024,
  });
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.formattingWarning, false);
  assert.match(fs.readFileSync(output, 'utf8'), /^-- deobfuscated by Arena Deobfuscations/m);
});

test('rejects Hercules source-only LIGHT preset without creating a misleading Lua file', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-unsupported-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const result = runAdapter('sample_LIGHT.lua', dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /HERCULES_V1:ERROR=UNSUPPORTED/);
  assert.equal(fs.existsSync(result.output), false);
});

test('runTool validates Hercules Lua 5.1 output directly without running a formatter', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-runtool-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.lua');
  const cli = path.join(dir, 'Hercules', 'deobfuscator', 'bot_adapter.py');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(cli, '# placeholder');
  fs.writeFileSync(input, '-- test input');

  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: cli }, tmpDir: dir, timeoutMs: 5000,
    runProcess: async (command, args) => {
      assert.equal(command, python);
      assert.deepEqual(args, [cli, input, output]);
      fs.writeFileSync(output, '-- deobfuscated by Arena Deobfuscations (Hercules)\nlocal answer = 42\nreturn answer\n');
      return { stdout: 'HERCULES_V1:MODE=decompiled\n', stderr: '', code: 0 };
    },
    runFormatterProcess: async () => { assert.fail('Hercules output is already reconstructed and must only be validated'); },
  });
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua5.1');
  assert.equal(result.formattingWarning, false);
  assert.match(fs.readFileSync(output, 'utf8'), /return answer/);
});

test('runTool recognizes valid Lua 5.3 source and rejects invalid VM decompilation output', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-syntax-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const cli = path.join(dir, 'Hercules', 'deobfuscator', 'bot_adapter.py');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(cli, '# placeholder');
  fs.writeFileSync(input, '-- test input');

  const validOutput = path.join(dir, 'valid.lua');
  const valid = await runTool('hercules', input, validOutput, {
    paths: { herculesAdapter: cli }, tmpDir: dir, timeoutMs: 5000,
    runProcess: async () => {
      fs.writeFileSync(validOutput, 'local answer = 10 // 3\nreturn answer\n');
      return { stdout: 'HERCULES_V1:MODE=source\n', stderr: '', code: 0 };
    },
  });
  assert.equal(valid.syntax, 'lua53');

  const invalidOutput = path.join(dir, 'invalid.lua');
  await assert.rejects(runTool('hercules', input, invalidOutput, {
    paths: { herculesAdapter: cli }, tmpDir: dir, timeoutMs: 5000,
    runProcess: async () => {
      fs.writeFileSync(invalidOutput, 'local value = @\n');
      return { stdout: 'HERCULES_V1:MODE=decompiled\n', stderr: '', code: 0 };
    },
  }), error => error.code === 'HERCULES_INVALID_OUTPUT');
  assert.equal(fs.existsSync(invalidOutput), false);
});

test('runTool validates Lua 5.4 using luac without executing the recovered source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-lua54-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.lua');
  const cli = path.join(dir, 'bot_adapter.py');
  fs.writeFileSync(cli, '# placeholder');
  fs.writeFileSync(input, '-- test input');
  let compilerArgs;
  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: cli }, tmpDir: dir, timeoutMs: 5000,
    lua54CompilerExecutable: '/usr/bin/luac5.4',
    runProcess: async () => {
      fs.writeFileSync(output, 'local answer <const> = 42\nreturn answer\n');
      return { stdout: 'HERCULES_V1:MODE=source\n', stderr: '', code: 0 };
    },
    runValidationProcess: async (command, args) => {
      assert.equal(command, '/usr/bin/luac5.4');
      compilerArgs = args;
      return { stdout: '', stderr: '', code: 0 };
    },
  });
  assert.deepEqual(compilerArgs, ['-p', output]);
  assert.equal(result.syntax, 'lua54');
  assert.equal(result.validator, 'luac5.4');
});

test('reports a missing Hercules bundle with a stable deployment error', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-missing-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, '-- test input');
  await assert.rejects(runTool('hercules', input, path.join(dir, 'output.lua'), {
    paths: { herculesAdapter: path.join(dir, 'missing', 'bot_adapter.py') }, tmpDir: dir,
  }), error => error.code === 'HERCULES_UNAVAILABLE');
});

test('keeps Arena branding for the integration and the Apache license notice for the bundled engine', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
  const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
  assert.match(readme, /Arena Deobfuscations/);
  assert.match(notice, /Copyright © 2026 Arena Deobfuscations/);
  assert.match(license, /Apache License/);
  assert.match(license, /Version 2\.0/);
});
