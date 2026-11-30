'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');
const { deobfuscateClyde } = require('../../Clyde/clyde_static_deob');
const { simplifyFunctionFallbacks } = require('../../Clyde/clyde/function-truthiness');
const { lex, WATERMARK, renameBindings, removeUnusedClydeHelpers } = require('../../Clyde/ClydeDecomplier');

// End-to-end bot path: static Clyde decoding, safe postprocessing, and the
// bot's normal Luau syntax check. This never executes the protected fixture.
test('Clyde bot invokes the attached restorer after deobfuscation', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-bot-restorer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  const fixture = fs.readFileSync(path.join(__dirname, '../../Clyde/test/fixtures/stack-v2-site-maximum.lua'), 'utf8');
  fs.writeFileSync(input, fixture);
  const result = await runTool('clyde', input, output, {
    paths: { clydeCli: path.resolve(__dirname, '../../Clyde/cli.js') }, tmpDir: dir, timeoutMs: 30000,
  });
  const restored = fs.readFileSync(output, 'utf8');
  assert.ok(restored.startsWith(WATERMARK + '\n'));
  assert.match(result.stdout, /Clyde restorer: (formatted|restored|preserved|cleaned)/);
  const original = deobfuscateClyde(fixture);
  assert.equal(original.success, true, original.error);
  const review = require('../../Clyde/clyde/review').reviewLift(original.output, {vmCallCaveat:true});
  const expectedCodes = [...review.codes];
  if ((original.recovered?.leakedStack || original.recovered?.missingStack) && !expectedCodes.includes('stack')) expectedCodes.push('stack');
  assert.deepEqual(result.clydeReview, expectedCodes);
  assert.match(result.stdout, /CLYDE_REVIEW_V1:[^\n]+[\s\S]*Clyde restorer:/);
  const tokens = s => lex(s).filter(x => x.type !== 'eof').map(x => [x.type, x.value]);
  const expected = simplifyFunctionFallbacks(removeUnusedClydeHelpers(renameBindings(original.output).output).output).output;
  assert.deepEqual(tokens(restored), tokens(expected));
});

test('review protocol is bounded and messages are localized, including unknown status', () => {
  const { parseClydeReview } = require('../src/tools');
  const { clydeReviewNote } = require('../src/index');
  const { buildResultContainer } = require('../src/components');
  const { t } = require('../src/i18n');
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:ok\n'), []);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:stack,undefined\n'), ['stack', 'undefined']);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:native,vmretained\n'), ['native', 'vmretained']);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:field\n'), ['field']);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:callmeta\n'), ['callmeta']);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:@everyone\n'), ['unavailable']);
  assert.deepEqual(parseClydeReview('CLYDE_REVIEW_V1:ok\nCLYDE_REVIEW_V1:stack'), ['unavailable']);
  assert.deepEqual(parseClydeReview(''), ['unavailable']);
  assert.equal(clydeReviewNote([], 'ar'), t('status_clyde_no_findings', 'ar'));
  for (const lang of ['ar', 'en', 'rs']) {
    const note = clydeReviewNote(['stack', 'undefined'], lang);
    assert.ok(note.includes(t('status_clyde_stack', lang)));
    assert.ok(note.includes(t('status_clyde_undefined', lang)));
    assert.ok(clydeReviewNote(['field'], lang).includes(t('status_clyde_field', lang)));
    assert.ok(clydeReviewNote(['callmeta'], lang).includes(t('status_clyde_callmeta', lang)));
    assert.ok(clydeReviewNote(['native'], lang).includes(t('status_clyde_native', lang)));
    assert.ok(clydeReviewNote(['vmretained'], lang).includes(t('status_clyde_vmretained', lang)));
    assert.ok(!clydeReviewNote(['@everyone'], lang).includes('@everyone'));
    const component = buildResultContainer({ success: true, reviewWarning: true, note, engine: 'Clyde', originalFilename: 'in.lua', durationMs: 1 }, lang, t)[0].toJSON();
    // Warnings are carried by wording, never by a Unicode icon: the pack owns icons.
    assert.doesNotMatch(JSON.stringify(component), /\p{Extended_Pictographic}/u);
    assert.ok(JSON.stringify(component).includes(t('status_clyde_partial', lang)));
    // The note is a quoted block now: every line of it is present, each behind
    // the quote marker.
    const quoted = note.split('\n').map((line) => `> ${line}`);
    for (const line of quoted) assert.ok(JSON.stringify(component).includes(JSON.stringify(line).slice(1, -1)), line);
  }
});

test('bot carries raw review findings through restoration to a warning result', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-bot-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  // Synthetic direct-form input only; it is analyzed, never executed.
  fs.writeFileSync(input, 'local clydeprotection = 1\nlocal v1\nreturn v0:GetPlayers(), v1\n');
  const result = await runTool('clyde', input, output, {
    paths: { clydeCli: path.resolve(__dirname, '../../Clyde/cli.js') }, tmpDir: dir, timeoutMs: 30000,
  });
  assert.deepEqual(result.clydeReview, ['undefined', 'uninitialized']);
  assert.match(result.stdout, /CLYDE_REVIEW_V1:undefined,uninitialized[\s\S]*Clyde restorer:/);
  assert.ok(fs.readFileSync(output, 'utf8').startsWith(WATERMARK));
  const { clydeReviewNote } = require('../src/index');
  assert.match(clydeReviewNote(result.clydeReview, 'ar'), /unresolved globals/);
});

test('bot retains VM arithmetic by default', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-bot-native-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  fs.copyFileSync(path.join(__dirname, '../../Clyde/test/fixtures/stack-v2-attached-maximum.lua'), input);
  const result = await runTool('clyde', input, output, {
    paths: { clydeCli: path.resolve(__dirname, '../../Clyde/cli.js') }, tmpDir: dir, timeoutMs: 30000,
  });
  const out = fs.readFileSync(output, 'utf8');
  assert.ok(!result.clydeReview.includes('native'));
  assert.ok(result.clydeReview.includes('callmeta'));
  assert.match(out, /__clyde_vm_op\d+/);
  assert.doesNotMatch(out, /Source-oriented arithmetic: VM metamethod behavior may differ/);
  // The fixture is only statically decoded, never run.
});
