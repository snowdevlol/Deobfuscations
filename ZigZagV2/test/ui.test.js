'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MessageFlags } = require('discord.js');
const { ENGINES } = require('../src/catalog');
const { getEmojiTokens } = require('../src/emoji-assets');
const {
  ANALYSIS_STEPS,
  CARD_ACCENTS,
  CHAOTICGOOD_STEPS,
  DUMP_STEPS,
  IRONBREW2_STEPS,
  MOONSEC_STEPS,
  MOONVEIL_STEPS,
  displayFamilyName,
  PROMETHEUS_STEPS,
  RENAME_STEPS,
  TWENTYFIVE_STEPS,
  buildAnalysisProgressCard,
  buildDetectionCard,
  buildEngineProcessingCard,
  buildErrorCard,
  buildFetchedCard,
  buildHelpCard,
  buildPickerCard,
  buildSuccessCard,
  engineProgressKey,
  engineProgressSteps,
} = require('../src/ui');

function assertComponentsV2(payload) {
  assert.ok(payload.flags & MessageFlags.IsComponentsV2, 'message has the Components V2 flag');
  assert.equal(payload.content, undefined, 'V2 messages do not use legacy content');
  assert.equal(payload.embeds, undefined, 'V2 messages do not use embeds');
  assert.equal(payload.components.length, 1);
  assert.equal(payload.components[0].type, 17, 'message uses a Container component');
  return payload.components[0];
}

function walk(container) {
  const nodes = [];
  const visit = node => {
    nodes.push(node);
    for (const child of node.components || []) visit(child);
    if (node.accessory) visit(node.accessory);
  };
  visit(container);
  return nodes;
}

function displayText(container) {
  return walk(container).filter(component => component.type === 10).map(component => component.content).join('\n');
}

test('Prometheus family names render without the WeAreDevs qualifier', () => {
  assert.equal(displayFamilyName('Prometheus / WeAreDevs'), 'Prometheus');
  assert.equal(displayFamilyName('prometheus / wearedevs'), 'Prometheus');
  assert.equal(displayFamilyName('WeAreDevs / Prometheus'), 'Prometheus');
  assert.equal(displayFamilyName('MoonSec V3'), 'MoonSec V3');

  const report = { status: 'identified', candidates: [{ family: 'Prometheus / WeAreDevs', confidence: 'high', evidence: ['static signature'] }] };
  const detected = displayText(assertComponentsV2(buildDetectionCard(report)));
  const picker = displayText(assertComponentsV2(buildPickerCard(report, '0123456789abcdefabcd')));
  for (const text of [detected, picker]) {
    assert.match(text, /Prometheus/);
    assert.doesNotMatch(text, /WeAreDevs/i);
  }
});

test('engine picker remains a Components V2 card with approved engines and nested action rows', () => {
  const payload = buildPickerCard({ status: 'unknown', candidates: [] }, '0123456789abcdefabcd');
  const container = assertComponentsV2(payload);
  assert.match(displayText(container), /Choose a deobfuscator/);
  assert.match(displayText(container), /plain Lua \/ not confidently identified/);
  assert.match(displayText(container), /try a deobfuscator below/);

  const rows = container.components.filter(component => component.type === 1);
  assert.deepEqual(rows.map(row => row.components.length), [3, 3]);
  assert.ok(rows.flatMap(row => row.components).some(button => button.label === 'MoonSec Engine'));
  assert.equal(ENGINES.find(engine => engine.id === 'moonsec')?.toolKey, 'moonsec');
  assert.ok(rows.flatMap(row => row.components).some(button => button.label === 'Prometheus'));
  assert.equal(ENGINES.find(engine => engine.id === 'prometheus')?.toolKey, 'wearedevs');
  assert.deepEqual(rows.flatMap(row => row.components).map(button => button.custom_id.split(':').at(-1)), ENGINES.map(engine => engine.id));
  assert.ok(rows.flatMap(row => row.components).every(button => button.type === 2));
});

test('SynCrypt help card matches the command and button layout without promotional copy', () => {
  const payload = buildHelpCard('.');
  const container = assertComponentsV2(payload);
  const text = displayText(container);
  assert.match(text, /^## SynCrypt$/m);
  for (const command of ['.deobf', '.dump', '.detect', '.rename', '.get <url>']) assert.ok(text.includes(command));
  assert.match(text, /Attach a \.lua\/\.luau\/\.txt file, paste code, provide a URL, or reply to a sample\./);
  assert.doesNotMatch(text, /Veltrix|Sponsored|cheats|discord\.gg|\.gg\/syncrypt/i);

  const row = container.components.find(component => component.type === 1);
  assert.deepEqual(row.components.map(button => button.label), ['Start', 'Deobfuscation', 'Dump', 'Tools']);
  assert.deepEqual(row.components.map(button => button.custom_id), [
    'zigzag-help:start',
    'zigzag-help:deobfuscation',
    'zigzag-help:dump',
    'zigzag-help:tools',
  ]);
});

test('analysis progress uses the inline loading emoji, exact steps, and elapsed time without an ad', () => {
  const reading = buildAnalysisProgressCard('reading-sample', '1.2s elapsed');
  const readingContainer = assertComponentsV2(reading);
  const readingText = displayText(readingContainer);
  assert.match(readingText, new RegExp(`^## ${getEmojiTokens().loading} Analyzing sample$`, 'm'));
  assert.equal(walk(readingContainer).some(component => component.type === 11), false, 'loading emoji is inline, not a thumbnail');
  assert.match(readingText, /^Working on your sample\.$/m);
  assert.match(readingText, /Reading sample/);
  assert.match(readingText, /Detecting obfuscator/);
  assert.match(readingText, /Preparing choices/);
  assert.match(readingText, /1\.2s elapsed/);
  assert.doesNotMatch(readingText, /Veltrix|Sponsored|discord\.gg|\.gg\/syncrypt/i);
  assert.deepEqual(ANALYSIS_STEPS.map(step => step.label), ['Reading sample', 'Detecting obfuscator', 'Preparing choices']);

  const detectingText = displayText(assertComponentsV2(buildAnalysisProgressCard('detecting-obfuscator', '2.3s elapsed', 1536)));
  assert.match(detectingText, /1\.5 KB input • 2\.3s elapsed/);
  assert.match(detectingText, /▸ \*\*Detecting obfuscator\*\*/);
});

test('Prometheus progress exposes the engine pipeline, input size, and elapsed time without promotional copy', () => {
  const input = { buffer: Buffer.alloc(1536) };
  const payload = buildEngineProcessingCard({ id: 'prometheus', label: 'Prometheus' }, input, 'prometheus-strings', '4.2s elapsed');
  const text = displayText(assertComponentsV2(payload));
  assert.match(text, /^## .* Running Prometheus Deobfuscator$/m);
  assert.match(text, /Parsing Prometheus source/);
  assert.match(text, /Recovering constants/);
  assert.match(text, /Decrypting strings/);
  assert.match(text, /Removing wrappers/);
  assert.match(text, /Removing Vmify layers/);
  assert.match(text, /Restructuring source/);
  assert.match(text, /Generating reconstructed Lua source/);
  assert.match(text, /Checking generated output file and text/);
  assert.match(text, /Preparing download/);
  assert.match(text, /▸ \*\*Decrypting strings\*\*/);
  assert.match(text, /1\.5 KB input • 4\.2s elapsed/);
  assert.doesNotMatch(text, /Veltrix|Sponsored|discord\.gg|\.gg\/syncrypt/i);
  assert.deepEqual(PROMETHEUS_STEPS.map(step => step.id), [
    'engine-preflight',
    'prometheus-parsing',
    'prometheus-wrappers',
    'prometheus-constants',
    'prometheus-strings',
    'prometheus-vmify',
    'prometheus-restructure',
    'prometheus-compile-decompile',
    'verifying-source',
    'preparing-download',
  ]);
});

test('MoonSec progress follows bytecode lifting, decompilation, cleanup, and real output checks', () => {
  const input = { buffer: Buffer.alloc(2048) };
  const payload = buildEngineProcessingCard({ id: 'moonsec', label: 'MoonSec Engine' }, input, 'moonsec-decompiling', '3.1s elapsed');
  const text = displayText(assertComponentsV2(payload));
  assert.match(text, /^## .* Running MoonSec Engine$/m);
  assert.match(text, /Lifting MoonSec bytecode/);
  assert.match(text, /▸ \*\*Decompiling extracted bytecode\*\*/);
  assert.match(text, /Simplifying and validating recovered Lua/);
  assert.match(text, /Checking generated output file and text/);
  assert.match(text, /Preparing download/);
  assert.match(text, /2\.0 KB input • 3\.1s elapsed/);
  assert.deepEqual(MOONSEC_STEPS.map(step => step.id), [
    'engine-preflight',
    'moonsec-lifting',
    'moonsec-decompiling',
    'moonsec-simplifying',
    'verifying-source',
    'preparing-download',
  ]);
});

test('ChaoticGood progress follows the actual family gate, reconstruction, and validation events', () => {
  const engine = { id: 'chaoticgood', label: 'ChaoticGood' };
  const payload = buildEngineProcessingCard(engine, { buffer: Buffer.alloc(1) }, 'chaoticgood-detection', '0.1s elapsed');
  const text = displayText(assertComponentsV2(payload));
  assert.match(text, /▸ \*\*Checking the ChaoticGood family signature\*\*/);
  assert.match(text, /Reconstructing the confirmed ChaoticGood sample/);
  assert.match(text, /Formatting and validating recovered Lua/);
  assert.equal(engineProgressKey(engine, 'engine-start'), 'chaoticgood-reconstruction');
  assert.deepEqual(CHAOTICGOOD_STEPS.map(step => step.id), [
    'engine-preflight',
    'chaoticgood-detection',
    'chaoticgood-reconstruction',
    'chaoticgood-validation',
    'verifying-source',
    'preparing-download',
  ]);
});

test('all remaining engines have stage ids tied to their real pipeline callbacks', () => {
  const cases = [
    ['ironbrew2', IRONBREW2_STEPS, ['engine-preflight', 'ironbrew2-original', 'ironbrew2-edition-fallback', 'ironbrew2-cleanup', 'verifying-source', 'preparing-download']],
    ['moonveil', MOONVEIL_STEPS, ['engine-preflight', 'moonveil-inspecting', 'moonveil-static-analysis', 'moonveil-version-detection',
      'moonveil-runtime-check', 'moonveil-runtime', 'moonveil-fallback-analysis', 'moonveil-candidate-verification',
      'moonveil-writing-output', 'moonveil-delivery', 'verifying-source', 'preparing-download']],
    ['25ms', TWENTYFIVE_STEPS, ['engine-preflight', '25ms-inspecting', '25ms-normalizing', '25ms-validating', 'verifying-source', 'preparing-download']],
    ['rename', RENAME_STEPS, ['engine-preflight', 'rename-reading', 'rename-transforming', 'rename-formatting', 'verifying-source', 'preparing-download']],
    ['dump', DUMP_STEPS, ['engine-preflight', 'dump-starting-sandbox', 'dump-hooking-environment', 'dump-executing-script', 'dump-capturing-output',
      'dump-verifying-output', 'dump-cleaning-output', 'verifying-source', 'preparing-download']],
  ];
  for (const [id, steps, expected] of cases) {
    assert.deepEqual(steps.map(step => step.id), expected, `${id} has engine-specific progress`);
    assert.equal(engineProgressSteps({ id }), steps);
    assert.equal(engineProgressKey({ id }, 'engine-preflight'), 'engine-preflight');
    assert.equal(engineProgressKey({ id }, 'engine-start'), steps[1].id, `${id} maps tool startup to its first real phase`);
  }

  const moonveilText = displayText(assertComponentsV2(buildEngineProcessingCard(
    { id: 'moonveil', label: 'MoonVeil' },
    { buffer: Buffer.alloc(1) },
    'moonveil-runtime',
    '7.0s elapsed',
    new Set(['engine-preflight', 'moonveil-inspecting', 'moonveil-version-detection', 'moonveil-runtime-check']),
  )));
  assert.match(moonveilText, /✓ ~~Checking safe-mode and input limits~~/);
  assert.match(moonveilText, /✓ ~~Inspecting MoonVeil input and reader options~~/);
  assert.match(moonveilText, /▫ Running the configured static MoonVeil analyzers/);
  assert.match(moonveilText, /✓ ~~Checking built-in runtime availability~~/);
  assert.match(moonveilText, /▸ \*\*Running the enabled MoonVeil reader\*\*/);
  assert.match(moonveilText, /▫ Reviewing static analysis after a runtime refusal/);
});

test('Components V2 accent colors match the supplied loading and success image palettes', () => {
  assert.deepEqual(CARD_ACCENTS, { loading: 0x5964f2, success: 0x23a559 });
  const loading = assertComponentsV2(buildAnalysisProgressCard()).accent_color;
  const success = assertComponentsV2(buildSuccessCard({
    engine: { id: 'prometheus', label: 'Prometheus' },
    durationMs: 0,
    buffer: Buffer.from('return true'),
  })).accent_color;
  const fetched = assertComponentsV2(buildFetchedCard({ buffer: Buffer.from('return true') })).accent_color;
  const detection = assertComponentsV2(buildDetectionCard({ status: 'unknown', candidates: [] })).accent_color;
  assert.equal(loading, CARD_ACCENTS.loading);
  for (const accent of [success, fetched, detection]) assert.equal(accent, CARD_ACCENTS.success);
});

test('success card follows the inline SynCrypt title, repeated title, preview, attachment, and footer', () => {
  const buffer = Buffer.from('one\ntwo\nthree\nfour\nfive\nsix');
  const payload = buildSuccessCard({
    engine: { id: 'prometheus', label: 'Prometheus', note: 'Static test result.' },
    inputName: 'sample.lua', outputName: 'sample.out.lua', durationMs: 900, buffer,
  }, {
    attachmentName: 'sample.out.lua',
    file: { attachment: buffer, name: 'sample.out.lua' },
  });
  const container = assertComponentsV2(payload);
  const text = displayText(container);
  assert.match(text, new RegExp(`^## ${getEmojiTokens().success} Prometheus Deobfuscated!$`, 'm'));
  assert.match(text, /^Prometheus Deobfuscated!$/m);
  assert.match(text, /^Preview \(first 5 lines\):$/m);
  assert.match(text, /```lua\n\none\ntwo\nthree\nfour\nfive\n\n```/);
  assert.doesNotMatch(text, /\nsix/);
  assert.match(text, /This file was generated in 0\.9000s/);
  assert.doesNotMatch(text, /Veltrix|Sponsored|discord\.gg|\.gg\/syncrypt/i);
  assert.equal(walk(container).some(component => component.type === 11), false, 'animated success emoji is inline, not a thumbnail');
  assert.ok(container.components.some(component => component.type === 13 && component.file?.url === 'attachment://sample.out.lua'));
  assert.equal(payload.files[0].name, 'sample.out.lua');
  assert.equal(getEmojiTokens().success, '<a:43799:1582649832353304586>');
});

test('detection and error cards remain Components V2 payloads with no legacy embeds', () => {
  const detection = buildDetectionCard({
    status: 'identified',
    candidates: [{ family: 'MoonVeil 2.x', confidence: 'medium', evidence: ['banner'] }],
  });
  const detectionText = displayText(assertComponentsV2(detection));
  assert.match(detectionText, /Detection results/);
  assert.match(detectionText, /not proof/);
  assert.match(detectionText, /MoonVeil 2\.x/);
  assert.match(detectionText, /Confidence:\*\* medium/);
  assert.match(detectionText, /Evidence:\*\* banner/);
  assert.ok(detectionText.includes(getEmojiTokens().success));

  const ordinary = buildErrorCard('A safe error message.');
  const ephemeral = buildErrorCard('An invalid interaction.', { ephemeral: true, title: 'Unable to continue' });
  assertComponentsV2(ordinary);
  assertComponentsV2(ephemeral);
  assert.ok(ephemeral.flags & MessageFlags.Ephemeral);
  assert.match(displayText(ephemeral.components[0]), /An invalid interaction/);
});
