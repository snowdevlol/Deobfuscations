'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const luaparse = require('luaparse');
const { parseCommand } = require('../src/commands');
const { runTool } = require('../src/tools');
const { detectEngine, outputExtensionFor, userError } = require('../src/index');
const { t } = require('../src/i18n');
const { buildHelpContainer } = require('../src/components');

const repo = path.join(__dirname, '..', '..');
const engine = path.join(repo, 'Luast');
const adapter = path.join(engine, 'deobfuscator', 'bot_adapter.py');
const sample = path.join(engine, 'deobfuscator', 'samples', 'hello.obf.lua');
const sampleV113Level1 = path.join(engine, 'deobfuscator', 'samples', 'hello.v1.1.3.level1.obf.lua');
const sampleV113Level2 = path.join(engine, 'deobfuscator', 'tests', 'fixtures', 'luast_v113_level2.obf.lua');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luast-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('`.lus` and `.deobf` route the supported Luast v1 banner to the Luau output path', () => {
  const parsed = parseCommand('.lus https://example.org/protected.lua');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.command, '.lus');
  assert.equal(parsed.tool.key, 'luast');
  assert.equal(parsed.tool.outputExtension, '.luau');
  assert.equal(outputExtensionFor(parsed.tool, 'protected.lua'), '.luau');
  assert.equal(detectEngine(fs.readFileSync(sample)), 'luast');
  assert.match(t('help_cmd_lus', 'en'), /Luast v1\.0\.x/);
  // The help is paginated: `.lus` is guaranteed to appear on one of the pages.
  const pages = [];
  for (let index = 0; index < 12; index += 1) {
    const text = buildHelpContainer('en', t, index).map(item => JSON.stringify(item.toJSON())).join('\n');
    if (pages.includes(text)) break;
    pages.push(text);
  }
  assert.match(pages.join('\n'), /\.lus/);
});

test('Luast v1.0.1 sample is statically reconstructed into readable Lua without execution', t => {
  const dir = tempDir(t);
  const output = path.join(dir, 'decoded.luau');
  const run = spawnSync(process.env.PYTHON_BIN || 'python3', [adapter, sample, output], {
    cwd: path.dirname(adapter), encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^LUAST_V1:MODE=source/m);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /^-- Deobfuscated by Arena Deobfuscations \(Luast Deobfuscation\)/);
  assert.match(source, /for i = 1, 3 do[\s\S]*print\(i, "Hello from luast"\)[\s\S]*end/);
  assert.doesNotMatch(source, /\[deobf\]\s+unstructured jump/i);
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});

test('Luast v1.1.3 Level 1 statically recovers the complete print("67") source', t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'level1.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.copyFileSync(sampleV113Level1, input);
  const run = spawnSync(process.env.PYTHON_BIN || 'python3', [adapter, input, output], {
    cwd: path.dirname(adapter), encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /LUAST_V1:STATIC=v1\.1\.3-level1-constant-shuffle/);
  const source = fs.readFileSync(output, 'utf8').replace(/^--[^\n]*\n/, '').trim();
  assert.equal(source, 'print("67")');
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});

test('Luast v1.1.3 Level 1 completes the full bot tool path and retains source output', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'level1.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.copyFileSync(sampleV113Level1, input);
  assert.equal(detectEngine(fs.readFileSync(input)), 'luast');
  const result = await runTool('luast', input, output, {
    tmpDir: dir,
    timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua51');
  assert.notEqual(result.partialAnalysis, true);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /^-- Deobfuscated by Arena Deobfuscations \(Luast Deobfuscation\)/);
  assert.equal(source.replace(/^--[^\n]*\n/, '').trim(), 'print("67")');
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});

test('Luast v1.1.3 Level 1 dispatcher is recovered through the bot path', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'dispatch.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.copyFileSync(path.join(engine, 'deobfuscator', 'tests', 'fixtures', 'level1_dispatch_synthetic.lua'), input);
  assert.equal(detectEngine(fs.readFileSync(input)), 'luast');
  const result = await runTool('luast', input, output, {
    tmpDir: dir,
    timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  assert.notEqual(result.partialAnalysis, true);
  assert.match(result.stdout || '', /LUAST_V1:DECOMPILER=standalone/);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /(?:print|printRef)\("hello"\)/);
  assert.doesNotMatch(source, /\{|e\[/);
  assert.doesNotMatch(source, /while true/);
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1', scope: true }));
});

test('Luast v1.1.3 supplied sample reaches the bot output path without executing it',
  { skip: !process.env.LUAST_LEVEL1_SAMPLE }, async t => {
    const dir = tempDir(t);
    const output = path.join(dir, 'decoded.luau');
    const input = process.env.LUAST_LEVEL1_SAMPLE;
    const result = await runTool('luast', input, output, { tmpDir: dir, timeoutMs: 90000 });
    const source = fs.readFileSync(output, 'utf8');
    assert.match(result.stdout || '', /LUAST_V1:STATIC=v1\.1\.3-level1-dispatch-unrolled/);
    assert.match(source, /^-- Deobfuscated by Arena Deobfuscations/);
    assert.doesNotMatch(source, /STATIC DATA ONLY|\[deobf\]\s+unstructured jump/i);
    assert.equal(result.syntax, 'luau');
    assert.ok(result.size > 1000 && result.size < 300000);
    assert.equal(result.luastReadableCandidate?.method, 'factored');
    const candidate = fs.readFileSync(result.luastReadableCandidate.outputPath, 'utf8');
    assert.match(candidate, /behavior is unverified/);
    assert.match(candidate, /Hash folding may assume standard/);
    assert.ok(result.luastReadableCandidate.size < result.size);
    assert.doesNotMatch(candidate, /while true do/);
  });

test('Luast Level 1 retains synthetic Luau conditionals, loops, and compound assignments', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'synthetic.luau');
  const output = path.join(dir, 'decoded.luau');
  const fixture = fs.readFileSync(path.join(engine, 'deobfuscator', 'tests', 'fixtures', 'level1_dispatch_synthetic.lua'), 'utf8');
  const original = fixture.replace('e[1](e[4])', `local selected = if enabled then e[4] else "off"
        local count = 0
        while count < 4 do
            count += 1
            if count == 2 then continue end
            e[1](selected, count)
        end`);
  fs.writeFileSync(input, original);
  const result = await runTool('luast', input, output, {
    tmpDir: dir, timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  assert.notEqual(result.partialAnalysis, true);
  const recovered = fs.readFileSync(output, 'utf8');
  assert.match(recovered, /if enabled then "hello" else "off"/);
  assert.match(recovered, /\+= 1/);
  assert.match(recovered, /continue/);
  // The only executed code here is the deliberately authored synthetic test.
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  const harness = `local enabled = true
local observed = {}
local function print(a,b) table.insert(observed,a .. ":" .. b) end
local function before()\n${original}\nend
local function after()\n${recovered}\nend
before()
local expected = table.concat(observed, "|")
table.clear(observed)
after()
assert(table.concat(observed, "|") == expected)
assert(expected == "hello:1|hello:3|hello:4")`;
  try { await state.loadstring(harness, '=trusted-level1-regression', true)(); }
  finally { state.destroy(); }
});

test('Luast Level 1 preserves both synthetic runtime dispatcher branches', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'synthetic-branch.luau');
  const output = path.join(dir, 'decoded.luau');
  const fixture = fs.readFileSync(path.join(engine, 'deobfuscator', 'tests', 'fixtures', 'level1_dispatch_synthetic.lua'), 'utf8');
  const original = fixture.replace('        s = 1\n', '        local q = e[4]\n        s = if guard(q) then 1 else 2\n');
  fs.writeFileSync(input, original);
  await runTool('luast', input, output, {
    tmpDir: dir, timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.match(recovered, /guard\(/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  const harness = `local enabled = false
local observed = {}
local function print(value) table.insert(observed, value) end
local function guard(value) table.insert(observed, "guard:" .. value); return enabled end
local function before()\n${original}\nend
local function after()\n${recovered}\nend
for _, flag in {false, true} do
  enabled = flag
  table.clear(observed); before(); local expected = table.concat(observed, "|")
  table.clear(observed); after(); assert(table.concat(observed, "|") == expected)
  assert(expected == (if flag then "guard:hello|hello" else "guard:hello"))
end`;
  try { await state.loadstring(harness, '=trusted-level1-dynamic-branches', true)(); }
  finally { state.destroy(); }
});

test('Luast Level 1 keeps branch-specific synthetic pool shuffles separate', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'synthetic-pool-branch.luau');
  const output = path.join(dir, 'decoded.luau');
  const original = `-- generated by luast v1.1.3
local d = {print, "hello", 1, 3}
local s = 0
while true do
  s = 10 - s
  if s == 10 then
    local e = d
    e[2], e[4] = e[4], e[2]
    s = if enabled then 1 else 2
  elseif s == 9 then
    local e = d
    e[2], e[4] = e[4], e[2]
    e[1](e[4])
    s = 3
  elseif s == 8 then
    local e = d
    e[1](e[4])
    s = 3
  elseif s == 7 then
    break
  else
    break
  end
end`;
  fs.writeFileSync(input, original);
  await runTool('luast', input, output, {
    tmpDir: dir, timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  const recovered = fs.readFileSync(output, 'utf8');
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  // Both programs below are generated from this trusted synthetic fixture.
  const harness = `local enabled = false
local observed
local function print(x) observed = x end
local function before()\n${original}\nend
local function after()\n${recovered}\nend
for _, flag in {false, true} do
  enabled = flag; observed = nil; before(); local expected = observed
  observed = nil; after(); assert(observed == expected)
  assert(expected == (if flag then 3 else "hello"))
end`;
  try { await state.loadstring(harness, '=trusted-level1-branch-pool', true)(); }
  finally { state.destroy(); }
});

test('Luast v1.1.3 Level 2 does not attach a constants file as source', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'level2.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.copyFileSync(sampleV113Level2, input);
  fs.writeFileSync(output, 'stale');
  await assert.rejects(runTool('luast', input, output, { tmpDir: dir, timeoutMs: 60000 }),
    error => error.code === 'LUAST_PARTIAL' && error.reason === 'LEVEL2');
  assert.equal(fs.existsSync(output), false);
});

test('Luast partial reasons are allowlisted and localized without leaking diagnostics', async context => {
  const dir = tempDir(context);
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.writeFileSync(input, '-- luast');
  for (const [marker, expected] of [
    ['LUAST_V1:ERROR=PARTIAL;REASON=LEVEL2', 'LEVEL2'],
    ['LUAST_V1:ERROR=PARTIAL;REASON=KEY_SCHEDULE', 'KEY_SCHEDULE'],
    ['LUAST_V1:ERROR=PARTIAL;REASON=AMBIGUOUS_STRINGS', 'AMBIGUOUS_STRINGS'],
    ['LUAST_V1:ERROR=PARTIAL;REASON=CONTROL_FLOW', 'CONTROL_FLOW'],
    ['LUAST_V1:ERROR=PARTIAL;REASON=UNSUPPORTED_VARIANT', 'UNSUPPORTED_VARIANT'],
    ['LUAST_V1:ERROR=PARTIAL;REASON=SECRET', undefined],
    ['LUAST_V1:ERROR=PARTIAL;DETAIL=secret input', undefined],
    ['LUAST_V1:ERROR=PARTIAL', undefined],
  ]) {
    await assert.rejects(runTool('luast', input, output, {
      tmpDir: dir,
      runProcess: async () => { throw Object.assign(new Error('private'), { code: 'ENGINE_EXIT', stderr: marker }); },
    }), error => {
      assert.equal(error.code, 'LUAST_PARTIAL');
      assert.equal(error.reason, expected);
      for (const lang of ['en', 'ar', 'rs']) {
        const message = userError(error, lang);
        assert.doesNotMatch(message, /secret|private/i);
        if (expected) assert.notEqual(message, t('err_luast_partial', lang));
        else assert.equal(message, t('err_luast_partial', lang));
      }
      return true;
    });
  }
});

test('older Luast adapters returning static data cannot attach a constants file', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.writeFileSync(input, '-- luast');
  await assert.rejects(runTool('luast', input, output, {
    tmpDir: dir,
    runProcess: async () => {
      fs.writeFileSync(output, '-- Static Luast data dump; this is NOT reconstructed source.\nreturn {}');
      return { stdout: 'LUAST_V1:MODE=static-data\n', stderr: '', code: 0 };
    },
  }), error => error.code === 'LUAST_PARTIAL');
  assert.equal(fs.existsSync(output), false);
});

test('unsupported Luast v1.1.3 control flow remains fail-closed', t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'unsupported.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.writeFileSync(input, '-- generated by luast v1.1.3\nlocal t = {}\nwhile true do break end\n');
  fs.writeFileSync(output, 'stale output must not survive');
  const run = spawnSync(process.env.PYTHON_BIN || 'python3', [adapter, input, output], {
    cwd: path.dirname(adapter), encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
  });
  assert.equal(run.status, 3, run.stdout + run.stderr);
  assert.match(run.stderr, /LUAST_V1:ERROR=PARTIAL/);
  assert.equal(fs.existsSync(output), false);
});

test('runTool executes the static adapter and validates the recovered Lua syntax', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'protected.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.copyFileSync(sample, input);
  const result = await runTool('luast', input, output, {
    tmpDir: dir,
    timeoutMs: 30000,
    runFormatterProcess: async (_command, _args, options) => ({ stdout: options.input, stderr: '', code: 0 }),
  });
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua51');
  assert.equal(result.formattingWarning, false);
  assert.match(fs.readFileSync(output, 'utf8'), /Hello from luast/);
});

test('unsupported inputs fail closed and do not leave a stale output artifact', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'ordinary.lua');
  const output = path.join(dir, 'decoded.luau');
  fs.writeFileSync(input, 'local value = 1\nreturn value\n');
  fs.writeFileSync(output, 'stale output must not survive');
  await assert.rejects(runTool('luast', input, output, { tmpDir: dir, timeoutMs: 15000 }), error => error.code === 'LUAST_FAILED');
  assert.equal(fs.existsSync(output), false);
});

test('truncated Luast token fails promptly without leaving output', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'truncated.lua');
  const output = path.join(dir, 'decoded.lua');
  fs.writeFileSync(input, '-- generated by luast v1.1.3\nlocal value = 0b');
  fs.writeFileSync(output, 'stale');
  await assert.rejects(runTool('luast', input, output, { tmpDir: dir, timeoutMs: 5000 }),
    error => error.code === 'LUAST_FAILED');
  assert.equal(fs.existsSync(output), false);
});

test('Luast timeout removes an artifact written before process termination', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.lua');
  fs.writeFileSync(input, '-- generated by luast v1.1.3\n');
  await assert.rejects(runTool('luast', input, output, {
    tmpDir: dir,
    runProcess: async () => {
      fs.writeFileSync(output, 'partial');
      throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
    },
  }), error => error.code === 'ETIMEDOUT');
  assert.equal(fs.existsSync(output), false);
});

test('Luast deployment errors and output licensing are explicit', async t => {
  const dir = tempDir(t);
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, '-- generated by luast v1.0.1\n');
  await assert.rejects(runTool('luast', input, path.join(dir, 'out.lua'), {
    paths: { luastAdapter: path.join(dir, 'missing', 'bot_adapter.py') }, tmpDir: dir,
  }), error => error.code === 'LUAST_UNAVAILABLE');
  assert.match(userError(Object.assign(new Error('partial'), { code: 'LUAST_PARTIAL' }), 'ar'), /Luast reconstruction is incomplete/);
  assert.match(fs.readFileSync(path.join(engine, 'README.md'), 'utf8'), /© 2026 Arena Deobfuscations/);
  assert.match(fs.readFileSync(path.join(engine, 'LICENSE'), 'utf8'), /Copyright \(c\) 2026 the Deobfuscations authors/);
});

test('headerless Luast-like 1.1.3 dispatcher works through .lus without guessing a version', async t => {
  const dir = tempDir(t), input = path.join(dir, 'no-banner.lua'), output = path.join(dir, 'decoded.luau');
  const fixture = fs.readFileSync(path.join(engine, 'deobfuscator', 'tests', 'fixtures', 'level1_dispatch_synthetic.lua'), 'utf8');
  fs.writeFileSync(input, fixture.replace(/^--[^\n]*\n/, ''));
  const result = await runTool('luast', input, output, { tmpDir: dir, timeoutMs: 30000 });
  assert.match(result.stdout, /LUAST_V1:STATIC=v1\.1\.3-level1-dispatch-unrolled/);
  const recovered = fs.readFileSync(output, 'utf8');
  assert.match(recovered, /"hello"/);
  assert.doesNotMatch(recovered, /while true do/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    await state.loadstring(`local log = {}\nlocal function print(s) table.insert(log,s) end\nlocal function before()\n${fixture}\nend\nlocal function after()\n${recovered}\nend\nbefore(); local expected = table.concat(log)\ntable.clear(log); after(); assert(table.concat(log) == expected and expected == "hello")`, '=trusted-headerless-luast', true)();
  } finally { state.destroy(); }
});

test('headerless simple ordinary Lua is not claimed as Luast', async t => {
  const dir = tempDir(t), input = path.join(dir, 'ordinary.lua'), output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'local x = 67\nprint(x)\n');
  await assert.rejects(runTool('luast', input, output, { tmpDir: dir, timeoutMs: 30000 }), e => ['LUAST_FAILED', 'LUAST_PARTIAL'].includes(e.code));
  assert.equal(fs.existsSync(output), false);
});
