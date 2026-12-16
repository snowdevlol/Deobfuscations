'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MessageFlags } = require('discord.js');
const { ENGINES } = require('../src/catalog');
const {
  SUCCESS_EMOJI_URL,
  buildDetectionCard,
  buildErrorCard,
  buildPickerCard,
  buildSuccessCard,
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

function hasSuccessThumbnail(container) {
  return walk(container).some(component => component.type === 9
    && component.accessory?.type === 11
    && component.accessory.media?.url === SUCCESS_EMOJI_URL);
}

test('engine picker is a Components V2 card with the approved engines and nested action rows', () => {
  const payload = buildPickerCard({ status: 'unknown', candidates: [] }, '0123456789abcdefabcd');
  const container = assertComponentsV2(payload);
  assert.match(displayText(container), /Choose a deobfuscator/);
  assert.match(displayText(container), /plain Lua \/ not confidently identified/);
  assert.match(displayText(container), /try a deobfuscator below/);

  const rows = container.components.filter(component => component.type === 1);
  assert.deepEqual(rows.map(row => row.components.length), [3, 2]);
  assert.deepEqual(rows.flatMap(row => row.components).map(button => button.custom_id.split(':').at(-1)), ENGINES.map(engine => engine.id));
  assert.ok(rows.flatMap(row => row.components).every(button => button.type === 2));
  assert.doesNotMatch(JSON.stringify(container), /Veltrix|Sponsored|Syncrypt|SynCrypt/i);
});

test('detection card shows family evidence and the heuristic warning in Components V2 text', () => {
  const payload = buildDetectionCard({
    status: 'identified',
    candidates: [{ family: 'MoonVeil 2.x', confidence: 'medium', evidence: ['banner'] }],
  });
  const container = assertComponentsV2(payload);
  const text = displayText(container);
  assert.match(text, /Detection results/);
  assert.match(text, /not proof/);
  assert.match(text, /MoonVeil 2\.x/);
  assert.match(text, /Confidence:\*\* medium/);
  assert.match(text, /Evidence:\*\* banner/);
  assert.ok(hasSuccessThumbnail(container), 'success icon is the supplied CDN thumbnail, not a custom-emoji mention');
  assert.doesNotMatch(text, /:zigzag_success:/);
});

test('success card includes the preview, attachment component, and uploaded file without embeds', () => {
  const buffer = Buffer.from('one\ntwo\nthree\nfour\nfive\nsix');
  const payload = buildSuccessCard({
    engine: { label: 'Prometheus', note: 'Static result.' },
    inputName: 'sample.lua', outputName: 'sample.out.lua', durationMs: 900, buffer,
  }, {
    attachmentName: 'sample.out.lua',
    file: { attachment: buffer, name: 'sample.out.lua' },
  });
  const container = assertComponentsV2(payload);
  const text = displayText(container);
  assert.match(text, /Prometheus complete/);
  assert.match(text, /Preview \(first 5 lines\)/);
  assert.match(text, /five/);
  assert.doesNotMatch(text, /\nsix/);
  assert.ok(hasSuccessThumbnail(container), 'the provided animated image is a V2 thumbnail');
  assert.doesNotMatch(text, /:zigzag_success:/);
  assert.ok(container.components.some(component => component.type === 13 && component.file?.url === 'attachment://sample.out.lua'));
  assert.equal(payload.files[0].name, 'sample.out.lua');
  assert.doesNotMatch(JSON.stringify(payload), /Veltrix|Sponsored|Syncrypt|SynCrypt/i);
  assert.equal(SUCCESS_EMOJI_URL, 'https://cdn.discordapp.com/emojis/1530485613856423988.webp?size=128&animated=true');
});

test('error cards and ephemeral component replies use Components V2 flags', () => {
  const ordinary = buildErrorCard('A safe error message.');
  const ephemeral = buildErrorCard('An invalid interaction.', { ephemeral: true, title: 'Unable to continue' });
  assertComponentsV2(ordinary);
  assertComponentsV2(ephemeral);
  assert.ok(ephemeral.flags & MessageFlags.Ephemeral);
  assert.match(displayText(ephemeral.components[0]), /An invalid interaction/);
});
