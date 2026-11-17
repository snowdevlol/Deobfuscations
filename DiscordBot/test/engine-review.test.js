'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseEngineReview, runTool } = require('../src/tools');
const { engineReviewNote } = require('../src/index');
const { t } = require('../src/i18n');
const root = path.resolve(__dirname, '../..');

test('engine review protocol fails closed on missing, injected, duplicate, or malformed values', () => {
  assert.deepEqual(parseEngineReview('WRD_REVIEW_V1:ok\n', 'wearedevs'), []);
  assert.deepEqual(parseEngineReview('WRD_REVIEW_V1:step-failed,warning,warning\n', 'wearedevs'), ['step-failed', 'warning']);
  assert.deepEqual(parseEngineReview('RBXLOL_REVIEW_V1:warning\n', 'rbxlol'), ['warning']);
  for (const text of ['', 'WRD_REVIEW_V1:@everyone\n', 'WRD_REVIEW_V1:ok,warning\n', 'WRD_REVIEW_V1:ok\nWRD_REVIEW_V1:warning\n']) {
    assert.deepEqual(parseEngineReview(text, 'wearedevs'), ['unavailable']);
  }
  assert.deepEqual(parseEngineReview('RBXLOL_REVIEW_V1:step-failed\n', 'rbxlol'), ['unavailable']);
  for (const lang of ['en', 'ar', 'rs']) {
    const note = engineReviewNote('wearedevs', ['step-failed', 'warning'], lang);
    assert.ok(note.includes(t('status_engine_step_failed', lang)));
    assert.ok(note.includes(t('status_engine_warning', lang)));
    assert.ok(!engineReviewNote('rbxlol', ['@everyone'], lang).includes('@everyone'));
    assert.equal(engineReviewNote('rbxlol', [], lang), t('status_engine_review_clean', lang));
  }
});

test('real WeAreDevs adapter emits fixed warnings after an actual injected pipeline failure', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrd-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua'), preload = path.join(dir, 'preload.js');
  fs.writeFileSync(input, 'return 42');
  // Force one pipeline step to fail on trusted synthetic source. The real
  // engine catches this, produces a warning, and the real adapter reports it.
  const index = path.join(root, 'WeAreDevs-Deobfuscator/src/index.js');
  fs.writeFileSync(preload, `const m = require(${JSON.stringify(index)});\nconst original = m.deobfuscate;\nm.STEPS[0].run = () => { throw Error('secret @everyone'); };\nm.deobfuscate = (source, options) => original(source, {...options, detect:false});\n`);
  const child = spawnSync(process.execPath, ['--require', preload, path.join(root, 'WeAreDevs-Deobfuscator/bot-adapter.js'), input, output], { encoding: 'utf8', timeout: 30000 });
  assert.equal(child.status, 0, child.stderr);
  assert.match(fs.readFileSync(output, 'utf8'), /return 42/);
  assert.deepEqual(parseEngineReview(child.stdout, 'wearedevs'), ['step-failed']);
  assert.doesNotMatch(child.stdout + child.stderr, /secret|@everyone/);
});

test('bot retains review codes for both engines, including formatting fallback', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, 'return 1');
  for (const [engine, line, expected] of [
    ['wearedevs', 'WRD_REVIEW_V1:step-failed\n', ['step-failed']],
    ['rbxlol', 'RBXLOL_REVIEW_V1:warning\n', ['warning']],
  ]) {
    const result = await runTool(engine, input, output, {
      paths: { weAreDevsDir: dir, rbxLolDir: dir }, tmpDir: dir,
      runProcess: async () => { fs.writeFileSync(output, 'return 1\n'); return { stdout: line, stderr: 'secret @everyone' }; },
    });
    assert.deepEqual(result.engineReview, expected);
    assert.doesNotMatch(engineReviewNote(engine, result.engineReview, 'en'), /secret|@everyone/);
  }
  const fallback = await runTool('wearedevs', input, output, {
    paths: { weAreDevsDir: dir }, tmpDir: dir,
    runProcess: async () => { fs.writeFileSync(output, 'local = ('); return { stdout: 'WRD_REVIEW_V1:warning\n', stderr: '' }; },
  });
  assert.equal(fallback.formattingWarning, true);
  assert.deepEqual(fallback.engineReview, ['warning']);
  assert.equal(fs.readFileSync(output, 'utf8'), 'local = (');
});

test('real WeAreDevs subprocess and formatter propagate a clean synthetic review', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrd-real-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  // Small trusted source accepted by the heuristic, not proof of protected-VM coverage.
  fs.writeFileSync(input, 'local a=1 local b=2 return a+b');
  const result = await runTool('wearedevs', input, output, {
    paths: { weAreDevsDir: path.join(root, 'WeAreDevs-Deobfuscator') }, tmpDir: dir, timeoutMs: 30000,
  });
  assert.deepEqual(result.engineReview, []);
  assert.match(fs.readFileSync(output, 'utf8'), /return 3/);
});
