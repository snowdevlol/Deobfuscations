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

test('does not label a partial bundled VM as decompiled Lua; BytecodeEncoder source still succeeds', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-samples-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lua51 = runAdapter('sample_calculator_maximum.lua', dir);
  assert.equal(lua51.status, 2);
  assert.match(lua51.stderr, /HERCULES_V1:ERROR=INCOMPLETE/);
  assert.equal(fs.existsSync(lua51.output), false);

  const lua53 = runAdapter('sample_BE.lua', dir);
  assert.equal(lua53.status, 0, lua53.stderr);
  assert.match(lua53.stdout, /HERCULES_V1:MODE=source/);
  assert.doesNotThrow(() => luaparse.parse(fs.readFileSync(lua53.output, 'utf8'), { luaVersion: '5.3', scope: true }));
});

test('bundled BytecodeEncoder sample is extracted and validated through the real bot tool', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-bytecode-e2e-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, 'Samples', 'sample_BE.lua');
  const output = path.join(dir, 'decoded.lua');
  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: adapter }, tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 1024 * 1024,
  });
  assert.notEqual(result.partialAnalysis, true);
  assert.match(result.stdout, /HERCULES_V1:MODE=source/);
  const code = fs.readFileSync(output, 'utf8');
  assert.ok(code.length > 0);
  assert.doesNotThrow(() => luaparse.parse(code, {luaVersion:'5.3', scope:true}));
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

test('returns a separately named partial report for the bundled VM through the bot pipeline', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-e2e-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(root, 'Samples', 'sample_calculator_maximum.lua');
  const output = path.join(dir, 'decoded.lua');
  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: adapter }, tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 1024 * 1024,
  });
  assert.equal(result.partialAnalysis, true);
  assert.equal(result.analysisStatus, 'PARTIAL_SUCCESS');
  assert.equal(result.outputPath, output + '.partial.txt');
  assert.equal(fs.existsSync(output), false);
  assert.match(fs.readFileSync(result.outputPath, 'utf8'), /^HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
});

test('pinned 2142 returns unverified candidate, never source success', { skip: !process.env.HERCULES_2142_SAMPLE }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-candidate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'output.lua');
  const result = await runTool('hercules', process.env.HERCULES_2142_SAMPLE, output, {
    paths: { herculesAdapter: adapter }, tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 1024 * 1024,
  });
  assert.equal(result.partialAnalysis, true);
  assert.equal(result.partialKind, 'candidate');
  assert.equal(result.analysisStatus, 'PARTIAL_SUCCESS');
  assert.equal(fs.existsSync(output), false);
  const code = fs.readFileSync(result.outputPath, 'utf8');
  assert.match(code, /^-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM\.\n-- Status: PARTIAL_SUCCESS/);
  assert.match(code, /local function candidate_entry\(/);
  assert.match(code, /ZENX HUB KEY SYSTEM/);
  assert.ok(result.herculesReadableCandidate);
  const readable = fs.readFileSync(result.herculesReadableCandidate.outputPath, 'utf8');
  assert.match(readable, /^-- UNVERIFIED HERCULES CANDIDATE/);
  assert.match(readable, /candidate_entry\(__herc_ambiguous_empty/);
  assert.match(readable, /ZENX HUB KEY SYSTEM/);
  assert.doesNotMatch(readable, /unknown empty value.*was replaced/);
});

test('rejects Hercules source-only LIGHT preset without creating a misleading Lua file', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-unsupported-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const result = runAdapter('sample_LIGHT.lua', dir);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /HERCULES_V1:ERROR=NO_PAYLOAD/);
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
      assert.deepEqual(args, [cli, input, output, '--candidate-or-constants', output + '.partial.txt']);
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

test('partial protocol rejects stale, missing, oversized or malformed reports', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-partial-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.lua');
  const report = output + '.partial.txt';
  const cli = path.join(dir, 'bot_adapter.py');
  fs.writeFileSync(cli, '# placeholder');
  fs.writeFileSync(input, '-- test input');
  const partialError = () => Object.assign(new Error('failure'), { code: 'ENGINE_EXIT', exitCode: 2, stderr: 'HERCULES_V1:ERROR=CONSTANTS\n' });
  for (const content of [null, 'not a report', 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: SUCCESS\n\ninvalid', 'x'.repeat(2000)]) {
    fs.writeFileSync(report, 'stale report');
    await assert.rejects(runTool('hercules', input, output, {
      paths: { herculesAdapter: cli }, tmpDir: dir, maxOutputBytes: 1024,
      runProcess: async () => {
        assert.equal(fs.existsSync(report), false, 'stale report must be deleted before running');
        if (content !== null) fs.writeFileSync(report, content);
        throw partialError();
      },
    }), error => error.code === 'HERCULES_FAILED');
    assert.equal(fs.existsSync(report), false);
    assert.equal(fs.existsSync(output), false);
  }
});

test('candidate protocol rejects stale and mismatched markers', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-candidate-protocol-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'); const output = path.join(dir, 'out.lua');
  const report = output + '.partial.txt'; const cli = path.join(dir, 'adapter.py');
  fs.writeFileSync(cli, '# placeholder'); fs.writeFileSync(input, '-- test');
  const bad = [null,
    'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n',
    '-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- Status: SUCCESS\n',
    'x'.repeat(2048)];
  for (const content of bad) {
    fs.writeFileSync(report, 'stale');
    await assert.rejects(runTool('hercules', input, output, {
      paths: { herculesAdapter: cli }, tmpDir: dir, maxOutputBytes: 1024,
      runProcess: async () => {
        assert.equal(fs.existsSync(report), false);
        if (content !== null) fs.writeFileSync(report, content);
        throw Object.assign(new Error('failure'), { code: 'ENGINE_EXIT', exitCode: 2, stderr: 'HERCULES_V1:ERROR=CANDIDATE\n' });
      },
    }), error => error.code === 'HERCULES_FAILED');
    assert.equal(fs.existsSync(report), false);
  }
});

test('public Hercules corpus is analyzed statically without publishing partial Lua', { skip: !process.env.HERCULES_CORPUS }, async t => {
  const corpus = process.env.HERCULES_CORPUS;
  const samples = [];
  for (const level of ['Minimum', 'Medium', 'Maximum']) {
    for (const entry of fs.readdirSync(path.join(corpus, level))) {
      if (entry.endsWith('.lua')) samples.push(path.join(corpus, level, entry));
    }
  }
  assert.ok(samples.length, 'corpus must contain Lua samples');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-corpus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const counts = { partial: 0, source: 0 };
  for (const [index, sample] of samples.entries()) {
    const output = path.join(dir, `${index}.lua`);
    const result = await runTool('hercules', sample, output, {
      paths: { herculesAdapter: adapter }, tmpDir: dir, timeoutMs: 30000, maxOutputBytes: 8 * 1024 * 1024,
    });
    if (result.partialAnalysis) {
      counts.partial++;
      assert.equal(fs.existsSync(output), false, sample);
      assert.match(fs.readFileSync(result.outputPath, 'utf8'), result.partialKind === 'candidate' ? /^-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM\./ : /^HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\n/);
    } else {
      counts.source++;
      assert.ok(result.validator, sample);
    }
  }
  t.diagnostic(`Corpus: ${samples.length} total; ${counts.partial} partial reports, ${counts.source} validated source files; scripts not executed`);
});

test('adapter failure protocol distinguishes unsupported, source-only possibility, malformed and truncated inputs', async t => {
  const { userError } = require('../src/index');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-diagnostics-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const be = raw => `local e,o,d="${Buffer.from(raw).toString('hex')}",0,{}; tonumber(e:sub(i, i + 1),16)`;
  const vm = raw => {
    const bytes = []; for (const b of raw) bytes.push(b, 92);
    return `wrap(deser('${bytes.map(x => x.toString(2)).join('_')}','01'),(getfenv and getfenv(0)) or _ENV)()`;
  };
  const cases = [
    ['return 1', 'HERCULES_UNSUPPORTED_FORMAT', 'supported VM or BytecodeEncoder format'],
    ['-- Obfuscated by Hercules\nreturn 1', 'HERCULES_NO_PAYLOAD', 'source-only preset'],
    ["wrap(deser('1','00'),(getfenv and getfenv(0)) or _ENV)()", 'HERCULES_MALFORMED_VM', 'malformed'],
    [vm(Buffer.from([0,0,1,1,0,0,0,0])), 'HERCULES_TRUNCATED_PAYLOAD', 'truncated'],
    [be(Buffer.from('bad')), 'HERCULES_MALFORMED_BYTECODE', 'malformed'],
    [be(Buffer.from([0x1b,0x4c,0x75,0x61,0x54])), 'HERCULES_TRUNCATED_PAYLOAD', 'truncated'],
    ['STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n\n' + vm(Buffer.from([1])), 'HERCULES_ANALYSIS_REPORT', 'static analysis report'],
  ];
  for (const [content, code, detail] of cases) {
    const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.lua');
    fs.writeFileSync(input, content);
    await assert.rejects(runTool('hercules', input, output, { paths: { herculesAdapter: adapter }, tmpDir: dir }), error => {
      assert.equal(error.code, code);
      assert.ok(userError(error, 'en').includes(detail));
      assert.match(userError(error, 'en'), /Nothing was attached/);
      return true;
    });
    assert.equal(fs.existsSync(output), false);
    assert.equal(fs.existsSync(output + '.partial.txt'), false);
  }
});

test('adapter internal errors are not presented as unsupported and unknown markers are not trusted', async t => {
  const { userError } = require('../src/index');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-internal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua'), cli = path.join(dir, 'adapter.py');
  fs.writeFileSync(input, 'return 1'); fs.writeFileSync(cli, '# placeholder');
  for (const [marker, expected] of [['INTERNAL_ERROR', 'HERCULES_INTERNAL_ERROR'], ['USER_SECRET', 'HERCULES_FAILED']]) {
    await assert.rejects(runTool('hercules', input, output, {
      paths: { herculesAdapter: cli }, tmpDir: dir,
      runProcess: async () => { throw Object.assign(new Error('secret'), { code: 'ENGINE_EXIT', exitCode: 2, stderr: `HERCULES_V1:ERROR=${marker}\n` }); },
    }), error => {
      assert.equal(error.code, expected);
      assert.doesNotMatch(userError(error, 'en'), /USER_SECRET|secret/);
      if (marker === 'INTERNAL_ERROR') assert.match(userError(error, 'en'), /internal Hercules parser failure/);
      return true;
    });
  }
});

test('optional Luau target validates syntax separately and never equates it with semantic proof', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hercules-luau-target-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua'), cli = path.join(dir, 'adapter.py');
  fs.writeFileSync(input, 'return 1'); fs.writeFileSync(cli, '# placeholder');
  const runProcess = async () => { fs.writeFileSync(output, 'local x = 1\nreturn x\n'); return { stdout: 'HERCULES_V1:MODE=decompiled\n', stderr: '', code: 0 }; };
  const result = await runTool('hercules', input, output, {
    paths: { herculesAdapter: cli }, tmpDir: dir, herculesRequireLuau: true, runProcess,
  });
  assert.equal(result.luauValidation.valid, true);
  assert.equal(result.luauValidation.validator, 'stylua-parser');
  assert.equal(result.validator, 'luaparse-lua5.1');
  await assert.rejects(runTool('hercules', input, output, {
    paths: { herculesAdapter: cli }, tmpDir: dir, herculesRequireLuau: true, lua54CompilerExecutable: '/dummy',
    runProcess: async () => { fs.writeFileSync(output, 'local x <const> = 42\nreturn x\n'); return { stdout: 'HERCULES_V1:MODE=source\n', stderr: '', code: 0 }; },
    runValidationProcess: async () => ({ stdout: '', stderr: '', code: 0 }),
  }), error => error.code === 'HERCULES_LUAU_SYNTAX');
  assert.equal(fs.existsSync(output), false);
});
