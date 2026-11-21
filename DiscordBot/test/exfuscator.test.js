'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {parseCommand} = require('../src/commands');
const {runTool} = require('../src/tools');
const {runProcess} = require('../src/process-runner');
const {analyze} = require('../src/detect');
const {outputExtensionFor, userError} = require('../src/index');
const {hasLifterPrototype, hasRequiredPartialLiftNotices} = require('../src/exfuscator');
const root = path.resolve(__dirname, '../..');
const deps = process.env.EXFUSCATOR_DEPS || process.env.GOOFY_DEPS || path.join(root, 'GoofyScrator/.bot-deps');
const available = process.platform === 'linux' && process.getuid?.() !== 0 && fs.existsSync('/usr/bin/python3.11')
  && ['luaparser', 'antlr4', 'multimethod'].every(name => fs.existsSync(path.join(deps, name)));

test('.exf is selectable and always produces .lua, even for .luau input', () => {
  const parsed = parseCommand('.exf https://example.org/file.luau');
  assert.equal(parsed.tool.key, 'exfuscator');
  assert.equal(parsed.remainder, 'https://example.org/file.luau');
  assert.equal(outputExtensionFor(parsed.tool, 'file.luau'), '.lua');
});

test('ExFuscator detection checks the marker as a call argument rather than a comment', () => {
  const marker = '\\069\\088\\070\\049';
  const tail = ' -- 32768 8192\n' + '-- filler\n'.repeat(300);
  const positive = `local function deny() fail("${marker}",0) end\n${tail}`;
  assert.deepEqual(analyze(positive).candidates.find(x => x.family === 'ExFuscator'),
    {family:'ExFuscator', evidence:['exfShape'], confidence:'low'});
  for (const text of [`-- ${marker}\n${tail}`, `local x="${marker}"\n${tail}`]) {
    assert.equal(analyze(text).candidates.some(x => x.family === 'ExFuscator'), false);
  }
});

test('ExFuscator cleanup failure keeps a clearly marked raw candidate', () => {
  const decompile = fs.readFileSync(path.join(root, 'ExFuscator/decompile.py'), 'utf8');
  assert.match(decompile, /cleanup_failed = None/);
  assert.match(decompile, /raw partial candidate retained/);
  assert.match(decompile, /CLEANUP_STATUS=failed/);
  assert.match(decompile, /CLEANUP_STATUS=applied/);
  const exfuscator = fs.readFileSync(path.join(root, 'DiscordBot/src/exfuscator.js'), 'utf8');
  assert.match(exfuscator, /cleanupFailed/);
  assert.match(exfuscator, /cleanupApplied/);
  const index = fs.readFileSync(path.join(root, 'DiscordBot/src/index.js'), 'utf8');
  assert.match(index, /status_exf_cleanup_applied/);
  assert.match(index, /status_exf_cleanup_failed/);
});

test('partial-lift cleanup preserves the runtime barrier required by bot validation', () => {
  const decompile = fs.readFileSync(path.join(root, 'ExFuscator/decompile.py'), 'utf8');
  const exfuscator = fs.readFileSync(path.join(root, 'DiscordBot/src/exfuscator.js'), 'utf8');
  assert.match(decompile, /quarantine\.add\('barrier'\)/);
  assert.match(exfuscator, /const STOP = 'error\("UNRESOLVED: runtime guards and environment have not been recovered"\)\\n'/);
  assert.match(exfuscator, /text\.includes\(STOP\)/);
});

test('non-lifter candidates are rejected with the precise unsupported-format message', () => {
  assert.equal(hasLifterPrototype('-- candidate with no prototype declaration'), false);
  assert.equal(hasLifterPrototype('prototype_12 = function(...) end'), true);
  assert.equal(userError({code:'EXF_UNSUPPORTED'}, 'en'), 'unsupported format: not a lifter partial lift');
});

test('accepts a cleaned partial lift when cleanup removes only the descriptive entry comment', () => {
  const candidate = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n'
    + 'error("UNRESOLVED: runtime guards and environment have not been recovered")\n'
    + 'prototype_0 = function(...) end\nprototype_0(...)\n';
  assert.equal(candidate.includes('-- UNRESOLVED entry,'), false);
  assert.equal(hasRequiredPartialLiftNotices(candidate), true);
  assert.equal(hasLifterPrototype(candidate), true);
  assert.equal(hasRequiredPartialLiftNotices(candidate.replace(
    'error("UNRESOLVED: runtime guards and environment have not been recovered")\n', '')), false);
});

test('sandbox blocks filesystem, sockets and credentials', {skip:!available, timeout:15000}, async t => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-sandbox-test-'));
  t.after(() => fs.rmSync(work, {recursive:true, force:true}));
  for (const name of ['ExFuscator', 'deps', 'tmp']) fs.mkdirSync(path.join(work, name));
  fs.writeFileSync(path.join(work, 'ExFuscator/decompile.py'), `import os, socket\ntry:\n open('/etc/passwd').read(); print('FS_BAD')\nexcept OSError: print('FS_DENIED')\ntry:\n socket.socket(); print('NET_BAD')\nexcept OSError: print('NET_DENIED')\nprint('SECRET_SET' if os.environ.get('DISCORD_TOKEN') else 'SECRET_ABSENT')\n`);
  const result = await runProcess('/usr/bin/python3.11', [path.join(root, 'DiscordBot/src/exfuscator-sandbox.py'), work],
    {cwd:work, env:{PATH:'/usr/bin:/bin',DISCORD_TOKEN:'canary'}, timeoutMs:10000});
  assert.match(result.stderr, /EXF_SANDBOX_READY/);
  assert.match(result.stdout, /FS_DENIED/); assert.match(result.stdout, /NET_DENIED/); assert.match(result.stdout, /SECRET_ABSENT/);
  assert.doesNotMatch(result.stdout, /FS_BAD|NET_BAD|SECRET_SET/);
});

test('unsupported input and pre-existing output fail without overwriting', {skip:!available,timeout:30000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-reject-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'input.lua'), out = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'return "EXF1"'); fs.writeFileSync(out, 'keep');
  await assert.rejects(runTool('exfuscator', input, out, {timeoutMs:20000}), {code:'EXF_FAILED'});
  assert.equal(fs.readFileSync(out, 'utf8'), 'keep');
});

test('public samples are statically decoded within the real bot sandbox',
  {skip:!available || !process.env.EXF_SAMPLE_DIR, timeout:90000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-samples-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    for (const [file, needle] of [['out.lua', 'hello did u got the branchss'], ['examples/user_sample_v52_obfuscated.lua', 'hello v6']]) {
      const input = path.join(process.env.EXF_SAMPLE_DIR, file), output = path.join(dir, path.basename(file)+'.lua');
      const report = analyze(fs.readFileSync(input, 'utf8'));
      assert.ok(report.candidates.some(x => x.family === 'ExFuscator'));
      const result = await runTool('exfuscator', input, output, {timeoutMs:45000, maxOutputBytes:8*1024*1024});
      assert.equal(result.partialAnalysis, true); assert.equal(result.partialKind, 'exfuscator-candidate');
      assert.equal(result.syntax, 'lua52');
      const candidate = fs.readFileSync(output, 'utf8');
      assert.match(candidate, /^-- EXPERIMENTAL PARTIAL LIFT/);
      assert.match(candidate, /^-- EXF LIFTER REVISION: 12$/m);
      assert.match(candidate, /error\("UNRESOLVED: runtime guards/);
      assert.ok(candidate.includes(needle));
      if (file === 'out.lua') {
        await assert.rejects(runTool('exfuscator', input, output, {timeoutMs:30000}), {code:'EXF_FAILED'});
        assert.equal(fs.readFileSync(output, 'utf8'), candidate);
      }
    }
  });
