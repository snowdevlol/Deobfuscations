'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runTool, buildInvocation } = require('../src/tools');
const { parseCommand } = require('../src/commands');
const { isToolCommand, userError, f77FailureLog } = require('../src/index');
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
  assert.match(t('status_77_note', 'en'), /behavior is unverified/i);
  assert.match(t('status_77_note', 'ar'), /behavior is unverified/);
  assert.match(t('help_cmd_77', 'ar'), /identifiers may remain obfuscated/);
});

test('77 reports engine launch errors and strict-mode refusal without leaking diagnostics', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-diagnostics-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine');
  fs.writeFileSync(input, 'return 1\n');
  // The executable exists, but its interpreter cannot be found. This is a
  // real spawn error, not a simulated error from the static analyzer.
  fs.writeFileSync(engine, '#!/definitely-missing-f77-interpreter\n', { mode: 0o755 });
  const options = { tmpDir: dir, paths: { f77Executable: engine, toolsRoot: dir } };
  await assert.rejects(runTool('f77', input, output, options), error => {
    assert.equal(error.code, 'F77_FAILED');
    assert.equal(error.stage, 'lift');
    assert.equal(error.failure, 'engine-unavailable');
    assert.equal(error.cause.code, 'ENOENT');
    for (const lang of ['en', 'ar', 'rs']) assert.equal(userError(error, lang), t('err_77_engine_unavailable', lang));
    return true;
  });
  assert.equal(fs.existsSync(output), false);
  if (process.platform !== 'win32') {
    fs.chmodSync(engine, 0o644);
    await assert.rejects(runTool('f77', input, output, options), error => {
      assert.equal(error.failure, 'engine-permission');
      assert.equal(error.cause.code, 'EACCES');
      for (const lang of ['en', 'ar', 'rs']) assert.equal(userError(error, lang), t('err_77_engine_permission', lang));
      return true;
    });
  }

  const withFailure = stderr => ({ ...options, runProcess: async () => {
    throw Object.assign(new Error('private detail'), { code: 'ENGINE_EXIT', stderr });
  } });
  await assert.rejects(runTool('f77', input, output, withFailure('Strict mode: refusing bytecode with unliftable instructions.\r\n@everyone')), error => {
    assert.equal(error.failure, 'unliftable');
    assert.doesNotMatch(userError(error, 'en'), /@everyone|private/);
    return true;
  });
  await assert.rejects(runTool('f77', input, output, withFailure('error: No (key, section order, constant mapping) combination parsed the blob.\nprivate @everyone')), error => {
    assert.equal(error.failure, 'blob-unparsed');
    assert.equal(userError(error, 'en'), t('err_77_blob_unparsed', 'en'));
    assert.equal(f77FailureLog(error), '[77Fuscator] stage=lift reason=blob-unparsed cause=ENGINE_EXIT exit=unknown');
    return true;
  });
  await assert.rejects(runTool('f77', input, output, withFailure('private detail @everyone')), error => {
    assert.equal(error.failure, undefined);
    assert.equal(userError(error, 'en'), t('err_77_lift', 'en'));
    return true;
  });
  assert.equal(fs.existsSync(output), false);
  const untrusted = { code: 'F77_FAILED', stage: 'private @everyone', failure: 'secret',
    cause: { code: 'secret', exitCode: 999, stderr: 'private source' } };
  assert.equal(f77FailureLog(untrusted), '[77Fuscator] stage=unknown reason=unknown cause=unknown exit=unknown');
  assert.equal(f77FailureLog({ code: 'OTHER' }), null);
});

test('77 reports an out-of-scope generated label without exposing its name', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-scope-diagnostic-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const options = { f77Cleanup: false, tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'do goto private_label end\nwhile true do\n  do break end\n  ::private_label::\n  print("x")\nend\n', stderr: '' };
    } };
  await assert.rejects(runTool('f77', input, output, options), error => {
    assert.equal(error.stage, 'source');
    assert.equal(error.failure, 'label-scope');
    assert.equal(error.line, 1);
    assert.equal(error.column, 3); // parser columns are zero-based internally
    assert.equal(userError(error, 'en'), t('err_77_label_scope', 'en', { line: 1, column: 4 }));
    assert.equal(f77FailureLog(error), '[77Fuscator] stage=source reason=label-scope cause=ENGINE_EXIT exit=2 line=1 column=4');
    assert.doesNotMatch(userError(error, 'en') + f77FailureLog(error), /private_label/);
    return true;
  });
  assert.equal(fs.existsSync(output), false);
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

test('77 pipeline inlines safe register arguments while preserving the call', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-arguments-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local Register0, Register1
Register0 = print
Register1 = 'hello'
Register0 = Register0(Register1)
Register1 = 0
return Register0, Register1`;
  await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const result = fs.readFileSync(output, 'utf8');
  assert.match(result, /Register\d+\(["']hello["']\)/);
  assert.doesNotMatch(result, /Register\d+\s*=\s*["']hello["']/);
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

test('77 places proven custom XOR results directly in the executable source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-xor-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local function decode(key, data)
  local alphabet = {[65]="A",[66]="B",[67]="C"}
  local text = ""
  for i=1,#data do
    local a,b,value,place=data[i],key,0,1
    for bit=1,8 do
      local x,y=a%2,b%2
      if x~=y then value=value+place end
      a,b,place=(a-x)/2,(b-y)/2,place*2
    end
    text=text..alphabet[value]
  end
  return text
end
local L0_1=decode(13,{76,79,78})
local L1_1=decode(99,{34,33,32})
print(L0_1,L1_1)
`;
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  assert.equal(result.pureStrings, 2);
  const recovered = fs.readFileSync(output, 'utf8');
  assert.equal((recovered.match(/= "ABC"/g) || []).length, 2);
  assert.doesNotMatch(recovered, /possible XOR string literals/);
  if (process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU) {
    const original = path.join(dir, 'original.lua'); fs.writeFileSync(original, source);
    for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
      const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
      const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
      assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
      assert.equal(after.stdout, before.stdout);
    }
  }
});

test('77 pipeline folds a computed key and simplifies a proven one-shot loop', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-computed-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local function decoder(k)
    local table1 = {}
    table1[5] = "verified"
    while k > 5 do k = k - 1 end
    return table1[k]
  end
  local seed = 4
  local key = seed + 3
  local Variable1 = decoder(key)
  while true do
    print(Variable1)
    break
  end
`;
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.equal(result.pureStrings, 1);
  assert.match(recovered, /local Text = "verified"/);
  assert.doesNotMatch(recovered, /while true|Possible XOR plaintext/);
  if (process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU) {
    const original = path.join(dir, 'before.lua'); fs.writeFileSync(original, source);
    for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
      const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
      const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
      assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
      assert.equal(b.stdout, a.stdout);
    }
  }
});

test('77 removes a stale XOR hint and an overwritten alias after a proven fold', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-hint-fold-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local decode, f, key, data
function decode(a, b) return b end
f = decode
key = 7
data = "verified"
-- Possible XOR plaintext (unverified; call unchanged): "guess"
f = f(key, data)
print(f, key, data)
`;
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.equal(result.pureStrings, 1);
  assert.match(recovered, /f = "verified"/);
  assert.doesNotMatch(recovered, /Possible XOR plaintext|f = decode/);
  if (process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU) {
    const original = path.join(dir, 'original.lua'); fs.writeFileSync(original, source);
    for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
      const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
      const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
      assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
      assert.equal(b.stdout, a.stdout);
    }
  }
});

test('77 folds a proven captured helper through the formatter pipeline', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-helper-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local function offset(k) return k + 1 end
local function decode(k)
  local values = {[3] = "verified"}
  return values[offset(k)]
end
local seed = 1
local key = seed + 1
local Variable1 = decode(key)
print(Variable1, key)
`;
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.equal(result.pureStrings, 1);
  assert.match(recovered, /local Text = "verified"/);
  if (process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU) {
    const original = path.join(dir, 'original.lua'); fs.writeFileSync(original, source);
    for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
      const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
      const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
      assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
      assert.equal(b.stdout, a.stdout);
    }
  }
});

test('77 gives register locals readable names and preserves Roblox calls and closures', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-rename-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = 'local L0_1 = game:GetService("Players")\nlocal function L1_1(A0_2) return L0_1, A0_2 end\nreturn L1_1\n';
  await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /local Players = game:GetService\("Players"\)/);
  assert.match(text, /function FunctionValue\(Argument\)/);
  assert.match(text, /return Players, Argument/);
  assert.doesNotMatch(text, /\b(?:L\d+_\d+|A\d+_\d+)\b/);
});

test('77 repairs a proven shared-return label defect before validating source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-return-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = 'local L0_1 = 2\nif flag then goto lbl_9 end\nif flag2 then\n::lbl_9::\nreturn L0_1\nend\nreturn L0_1\n';
  const result = await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  assert.notEqual(result.formattingWarning, true);
  const text = fs.readFileSync(output, 'utf8');
  assert.doesNotMatch(text, /goto|::lbl_/);
  assert.match(text, /return Number/);
});

test('77 repairs a guarded synthetic loop before validating source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-loop-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = 'local x=0\nfor i=1,3 do\nif i>1 then goto lbl_3 end\nwhile true do do break end ::lbl_3:: x=x+i end\nend\nreturn x\n';
  const result = await runTool('f77', input, output, { tmpDir: dir, f77Cleanup: false,
    paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  assert.notEqual(result.formattingWarning, true);
  const text = fs.readFileSync(output, 'utf8');
  assert.doesNotMatch(text, /goto|::lbl_|while true/);
  require('luaparse').parse(text, { luaVersion: '5.1', scope: true });
});

test('77 falls back to original names when formatting a renamed candidate fails', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-rename-fallback-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  let rejected = false;
  await runTool('f77', input, output, { tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'local L0_1 = 4\nreturn L0_1\n', stderr: '' };
    },
    runFormatterProcess: async (cmd, args, options) => {
      if (options.input.includes('local Number = 4')) { rejected = true; throw new Error('formatter refused candidate'); }
      return require('../src/process-runner').runProcess(cmd, args, options);
    } });
  assert.equal(rejected, true);
  assert.match(fs.readFileSync(output, 'utf8'), /local L0_1 = 4/);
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
  const options = { f77Cleanup: false, tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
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
  const literal = '"' + 'a'.repeat(100) + '"';
  source = `local function decode(x) return "ABC" end\nlocal n=0\n::again::\nn=n+1\nif n<2 then goto again end\nlocal a,b,c,d\na=${literal}\nb=${literal}\nc=${literal}\nd=${literal}\nlocal v=decode(1)\nprint(v,a,b,c,d)`;
  const improved = await runTool('f77', input, output, options);
  const improvedText = fs.readFileSync(output, 'utf8');
  assert.equal(improved.syntax, 'lua52');
  assert.equal(improved.pureStrings, 1);
  assert.match(improvedText, /local v="ABC"/);
  assert.equal(improvedText.split(literal).length - 1, 1);
  require('luaparse').parse(improvedText, { luaVersion: '5.2', scope: true });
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
  assert.doesNotMatch(source, /possible XOR string literals \(unverified; code unchanged\)/);
  assert.match(source, /-- Possible XOR plaintext \(unverified; call unchanged\): "Players"/);
  assert.equal(result.ambiguousHandler, true);
  // Its decoder depends on environment-provided string/bit functions. We must
  // not turn the XOR hints into executable literals without proving them.
  assert.equal(result.pureStrings, 0);
  assert.doesNotMatch(source, /\bL\d+_\d+\b/);
  assert.match(source, /-- Possible XOR plaintext \(unverified; call unchanged\): "Players"\n\s*\w+ = \w+\(\w+, \w+, \w+\)/);
  assert.match(source, /return \.\.\./);
  assert.ok(result.structuredGotos >= 1);
  assert.notEqual(result.formattingWarning, true);
  assert.doesNotMatch(source, /\bgoto\s+lbl_|::lbl_/);
  assert.match(source, /local __f77_shared_string\s*=/);
  assert.match(source, /for Item\d*, Item\d* in \w+, \w+, \w+ do/);
  assert.match(source, /elseif \w+ then/);
  assert.match(source, /-- Possible XOR plaintext \(unverified; call unchanged\): "Instant Money"/);
  assert.match(source, /-- Possible XOR plaintext \(unverified; call unchanged\): "Plant Farm \[WITH DUPE\]"/);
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

test('77 keeps only adjacent unverified hints, without a detached footer', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-hints-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'jar');
  fs.writeFileSync(input, 'input'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const options = { f77Cleanup: false, tmpDir: dir, paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (cmd, args) => {
      if (cmd === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        fs.writeFileSync(args[args.indexOf('--string-hints') + 1], JSON.stringify([
          { Value: 'Players' }, { Value: 'unmatched' }, { Value: 'bad\nprint(1)' }, { Value: 'x'.repeat(513) },
        ]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: 'f = decrypt\nk = "KEY"\ne = "\\027)82 +8"\nn = 3\nf = f(k, e, n)\nreturn f\n', stderr: '' };
    } };
  await runTool('f77', input, output, options);
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /return f/);
  assert.match(text, /Possible XOR plaintext \(unverified; call unchanged\): "Players"/);
  assert.doesNotMatch(text, /possible XOR string literals|unmatched/);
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

test('77 combines supported cross-scope repairs before source validation', async t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'f77-mixed-pipeline-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'in.lua'),output=path.join(dir,'out.lua');
  const engine=path.join(dir,'engine'),jar=path.join(dir,'jar');
  fs.writeFileSync(input,'input');fs.writeFileSync(engine,'');fs.writeFileSync(jar,'');
  const source=`local function choose(flag)
    local value=7
    if flag then goto lbl_1 end
    if flag then ::lbl_1:: return value end
    return value
  end
  local function count(flag)
    local n=0
    if flag then goto lbl_2 end
    while true do do break end ::lbl_2:: n=n+1 end
    return n
  end
  return choose(true),count(true)`;
  await runTool('f77',input,output,{tmpDir:dir,f77Cleanup:false,
    paths:{f77Executable:engine,unluacJar:jar,toolsRoot:dir},
    runProcess:async (cmd,args)=>{
      if(cmd===engine){fs.writeFileSync(args[args.indexOf('-o')+1],Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));return {stdout:'',stderr:''};}
      return {stdout:source,stderr:''};
    }});
  const text=fs.readFileSync(output,'utf8');
  assert.doesNotMatch(text,/goto\s+lbl_|::lbl_/);
  require('luaparse').parse(text,{luaVersion:'5.1',scope:true});
});
