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

test('ExFuscator options are retained for .exf and .deobf', () => {
  for (const command of ['.exf', '.deobf']) {
    const parsed = parseCommand(`${command} --no-close --no-deadcode --no-block-constants --quarantine=decoy,upvalues --report https://example.org/a.lua`);
    assert.deepEqual(parsed.exfFlags, ['--no-close', '--no-deadcode', '--no-block-constants', '--quarantine=decoy,upvalues', '--report']);
    assert.equal(parsed.remainder, 'https://example.org/a.lua');
    assert.equal(parseCommand(`${command} --quarantine=unknown`).kind, 'invalid');
  }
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
  assert.match(decompile, /conditional_safety_quarantine\(result, args\.quarantine\)/);
  assert.match(exfuscator, /const STOP = 'error\("UNRESOLVED: runtime guards and environment have not been recovered"\)\\n'/);
  assert.match(exfuscator, /text\.includes\(STOP\)/);
});

test('non-lifter candidates are rejected with the precise unsupported-format message', () => {
  assert.equal(hasLifterPrototype('-- candidate with no prototype declaration'), false);
  assert.equal(hasLifterPrototype('prototype_12 = function(...) end'), true);
  assert.equal(userError({code:'EXF_UNSUPPORTED'}, 'en'), 'unsupported format: expected a supported ExFuscator VM or partial lift');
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

test('conditional prefix requires matching evidence, barriers, bounds and keeps the raw lift', () => {
  const {combinePartialPrefix}=require('../src/exfuscator');
  const stop='error("UNRESOLVED: runtime guards and environment have not been recovered")\n';
  const lift='-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n'+stop+
    'prototype_0 = function() UNRESOLVED_INSTRUCTION(151, 15) end\n';
  const preview='-- Source reconstruction unavailable; this is an incomplete conditional prefix.\n'+
    '-- Not original source; wrapper, environment, and effects are unverified.\n'+stop+
    'local function __exf_reconstructed_prefix(environment)\n'+
    '    error("UNRESOLVED: incomplete source prefix; do not execute")\n'+
    '    local partial = 1\nend\n';
  const report={status:'unavailable',prototypes:[{instructions:30}],partial_prefix:{source:preview,complete:false,prototype:0,stopped_before:15}};
  const combined=combinePartialPrefix(lift,preview,report,true,10000).toString();
  const resolverPreview = preview.replace('prefix(environment)', 'prefix(environment, resolve_global)');
  const resolverReport = {...report, partial_prefix:{...report.partial_prefix, source:resolverPreview}};
  assert.ok(combinePartialPrefix(lift, resolverPreview, resolverReport, true, 10000));
  assert.ok(combined.includes('local function __exf_reconstructed_prefix'));
  assert.ok(combined.includes('UNRESOLVED_INSTRUCTION(151, 15)'));
  assert.ok(combined.indexOf(stop)<combined.indexOf('local function __exf_reconstructed_prefix'));
  for(const [text,source,doc,valid,limit] of [
    [lift,preview,report,false,10000], [lift,preview,report,true,10],
    [lift,preview,{...report,status:'partial_model_reconstructed'},true,10000],
    [lift,preview,{...report,partial_prefix:{...report.partial_prefix,complete:true}},true,10000],
    [lift,preview,{...report,partial_prefix:{...report.partial_prefix,stopped_before:31}},true,10000],
    [lift,preview+'evil',report,true,10000], [lift,preview.replace('    error(', '    print('),report,true,10000],
    [lift.replace(stop,''),preview,report,true,10000],
  ]) assert.equal(combinePartialPrefix(text,source,doc,valid,limit),null);
});

test('sandbox blocks filesystem, sockets and credentials', {skip:!available, timeout:15000}, async t => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-sandbox-test-'));
  t.after(() => fs.rmSync(work, {recursive:true, force:true}));
  for (const name of ['ExFuscator', 'deps', 'tmp']) fs.mkdirSync(path.join(work, name));
  fs.writeFileSync(path.join(work, 'ExFuscator/bot_dispatch.py'), `import os, socket\ntry:\n open('/etc/passwd').read(); print('FS_BAD')\nexcept OSError: print('FS_DENIED')\ntry:\n socket.socket(); print('NET_BAD')\nexcept OSError: print('NET_DENIED')\nprint('SECRET_SET' if os.environ.get('DISCORD_TOKEN') else 'SECRET_ABSENT')\n`);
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
  await assert.rejects(runTool('exfuscator', input, out, {timeoutMs:20000}), {code:'EXF_UNSUPPORTED'});
  assert.equal(fs.readFileSync(out, 'utf8'), 'keep');
  fs.writeFileSync(input, 'prototype_0 = function() return 1 end\n');
  await assert.rejects(runTool('exfuscator', input, out, {timeoutMs:20000}), {code:'EXF_FAILED'});
  assert.equal(fs.readFileSync(out, 'utf8'), 'keep');
});

test('partial lifts are cleaned statically inside the real bot sandbox', {skip:!available, timeout:30000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-lift-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'local prototype_0\nprototype_0 = function()\nerror("UNRESOLVED: DECOY_1 at instruction 1")\nend\n');
  const result = await runTool('exfuscator', input, output, {exfFlags:['--quarantine=decoy', '--report'], timeoutMs:20000});
  assert.equal(result.partialKind, 'exfuscator-candidate');
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /^-- EXPERIMENTAL PARTIAL LIFT/);
  assert.match(text, /error\("UNRESOLVED: runtime guards/);
  assert.match(text, /UNRESOLVED: DECOY_1/);
  assert.match(text, /Quarantined \(not run\):[^\n]*\bdecoy\b/);
  assert.ok(result.exfReadableCandidate?.outputPath);
  const readable = fs.readFileSync(result.exfReadableCandidate.outputPath, 'utf8');
  assert.match(readable, /^-- READING AID ONLY; EQUIVALENCE NOT PROVEN\./);
  assert.match(readable, /error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
  assert.match(readable, /UNRESOLVED: DECOY_1/);
});

test('a pre-existing readable path cannot replace or discard the safe result', {skip:!available, timeout:30000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-readable-existing-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'local prototype_0\nprototype_0 = function() return 1 end\n');
  fs.writeFileSync(`${output}.readable.lua`, 'keep');
  const result = await runTool('exfuscator', input, output, {timeoutMs:20000});
  assert.equal(result.exfReadableCandidate, undefined);
  assert.equal(fs.readFileSync(`${output}.readable.lua`, 'utf8'), 'keep');
  assert.match(fs.readFileSync(output, 'utf8'), /error\("UNRESOLVED: runtime guards/);
});

test('checked-in lift reaches cleanup through the real sandbox without executing it', {skip:!available, timeout:45000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-lift-fixture-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(root, 'ExFuscator/tests/fixtures/raw_lift.lua');
  const output = path.join(dir, 'out.lua');
  const result = await runTool('exfuscator', input, output, {exfFlags:['--no-upvalues', '--report'], timeoutMs:40000});
  assert.equal(result.partialKind, 'exfuscator-candidate');
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
  assert.match(text, /prototype_0 = function/);
  assert.match(text, /-- Cleanup report \(verification not run\)/);
  assert.match(text, /upvalues bound=0/);
  assert.ok(result.exfReadableCandidate?.outputPath);
  const readable = fs.readFileSync(result.exfReadableCandidate.outputPath, 'utf8');
  assert.match(readable, /^-- READING AID ONLY;/);
  assert.match(readable, /UNRESOLVED_UPVALUES\[/);
});

test('non-lift VM wrappers receive unsupported format', {skip:!available, timeout:30000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-unsupported-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'return "EXF1"');
  await assert.rejects(runTool('exfuscator', input, output, {timeoutMs:20000}), {code:'EXF_UNSUPPORTED'});
  assert.equal(fs.existsSync(output), false);
});

test('attached hello partial lift remains protected and unresolved',
  {skip:!available, timeout:60000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-hello-lift-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const input = path.join(root, 'tests/fixtures/hello_lift.lua');
    const output = path.join(dir, 'out.lua');
    const result = await runTool('exfuscator', input, output, {timeoutMs:45000});
    const text = fs.readFileSync(output, 'utf8');
    assert.equal(result.exfInputKind, 'partial');
    assert.equal(hasRequiredPartialLiftNotices(text), true);
    assert.match(text, /UNRESOLVED_INSTRUCTION\(151, 15\)/);
    assert.match(text, /UNRESOLVED_ENV\.print/);
  });

test('multi-closure VM returns a barrier-protected lift with numeric-only fallback metadata',
  {skip:!available, timeout:120000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-multi-source-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const input = path.join(root, 'ExFuscator/tests/fixtures/exfuscator_multi_closure.vm.lua');
    const output = path.join(dir, 'out.lua');
    const result = await runTool('exfuscator', input, output, {timeoutMs:90000, exfFlags:['--report']});
    assert.equal(result.exfSourceCandidate.status, 'unavailable');
    assert.deepEqual(result.exfSourceCandidate.fallback, {stage:'RECONSTRUCTION', prototype:0, instruction:15});
    assert.equal(result.exfSourceCandidate.hasPrefix, true);
    const combined = fs.readFileSync(output, 'utf8');
    assert.equal(hasRequiredPartialLiftNotices(combined), true);
    assert.match(combined, /local function __exf_reconstructed_prefix\(environment\)/);
    assert.match(combined, /local packed_result_6 = closure_2\("Lua"\)/);
    assert.match(combined, /error\("UNRESOLVED: incomplete source prefix; do not execute"\)/);
    assert.match(combined, /UNRESOLVED_INSTRUCTION\(151, 15\)/);
    assert.match(combined, /-- Cleanup report \(verification not run\):/);
    assert.ok(combined.indexOf('local function __exf_reconstructed_prefix') < combined.indexOf('UNRESOLVED_INSTRUCTION(151, 15)'));
    assert.equal(result.size, Buffer.byteLength(combined));
    require('luaparse').parse(combined, {luaVersion:'5.2',scope:true});
    assert.equal(result.outputPath, output);
  });

test('public VM sample source and report are produced statically in the bot sandbox',
  {skip:!available || !process.env.EXF_DECOMPILER_SAMPLE, timeout:120000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-source-sample-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const output = path.join(dir, 'out.lua');
    const result = await runTool('exfuscator', process.env.EXF_DECOMPILER_SAMPLE, output, {timeoutMs:90000});
    assert.ok(result.exfSourceCandidate?.outputPath);
    assert.ok(result.exfSourceCandidate?.reportPath);
    const candidate = fs.readFileSync(result.exfSourceCandidate.outputPath, 'utf8');
    const report = JSON.parse(fs.readFileSync(result.exfSourceCandidate.reportPath, 'utf8'));
    assert.equal(report.status, 'partial_model_reconstructed');
    assert.match(candidate, /local call_result = environment\.print\(text_value\)/);
    assert.doesNotMatch(candidate, /UNRESOLVED|prototype_|goto/);
    assert.match(fs.readFileSync(output, 'utf8'), /error\("UNRESOLVED: runtime guards/);
  });

test('public VM samples are analyzed statically through the bot sandbox',
  {skip:!available || !process.env.EXF_SAMPLE_DIR, timeout:120000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-samples-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    for (const file of ['out.lua', 'examples/user_sample_v52_obfuscated.lua']) {
      const input = path.join(process.env.EXF_SAMPLE_DIR, file), output = path.join(dir, path.basename(file)+'.lua');
      const report = analyze(fs.readFileSync(input, 'utf8'));
      assert.ok(report.candidates.some(x => x.family === 'ExFuscator'));
      const result = await runTool('exfuscator', input, output, {timeoutMs:45000});
      const candidate = fs.readFileSync(output, 'utf8');
      assert.equal(result.partialKind, 'exfuscator-candidate');
      assert.ok(result.cleanupApplied || result.cleanupFailed);
      assert.equal(hasRequiredPartialLiftNotices(candidate), true);
      assert.equal(hasLifterPrototype(candidate), true);
      await assert.rejects(runTool('exfuscator', input, output, {timeoutMs:45000}), {code:'EXF_FAILED'});
      assert.equal(fs.readFileSync(output, 'utf8'), candidate);
    }
  });
