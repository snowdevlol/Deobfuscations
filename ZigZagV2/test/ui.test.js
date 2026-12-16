'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ENGINES } = require('../src/catalog');
const {
  SUCCESS_EMOJI,
  buildDetectionEmbed,
  buildPickerEmbed,
  buildPickerRows,
  buildSuccessEmbed,
} = require('../src/ui');

test('picker follows the requested ZigZag layout and only includes approved engines', () => {
  const embed = buildPickerEmbed({ status: 'unknown', candidates: [] }).toJSON();
  assert.equal(embed.title, 'Choose a deobfuscator');
  assert.match(embed.description, /plain Lua \/ not confidently identified/);
  assert.match(embed.description, /try a deobfuscator below/);
  const rows = buildPickerRows('0123456789abcdefabcd').map(row => row.toJSON());
  assert.deepEqual(rows.map(row => row.components.length), [3, 2]);
  assert.deepEqual(ENGINES.map(engine => engine.id), ['prometheus', 'chaoticgood', 'ironbrew2', 'moonveil', '25ms']);
  const rendered = JSON.stringify({ embed, rows });
  assert.doesNotMatch(rendered, /Veltrix|Sponsored|Syncrypt|SynCrypt/i);
});

test('detection card renders family evidence and warns that heuristics are not proof', () => {
  const embed = buildDetectionEmbed({
    status: 'identified',
    candidates: [{ family: 'MoonVeil 2.x', confidence: 'medium', evidence: ['banner'] }],
  }).toJSON();
  assert.equal(embed.title, 'Detection results');
  assert.match(embed.description, /not proof/);
  assert.equal(embed.fields[0].name, 'MoonVeil 2.x');
  assert.ok(embed.fields[0].value.includes('Confidence: **medium**'));
  assert.match(embed.fields[0].value, /Evidence: banner/);
});

test('success card previews five lines and uses only the supplied animated success marker', () => {
  const result = buildSuccessEmbed({
    engine: { label: 'Prometheus', note: 'Static result.' },
    inputName: 'sample.lua', durationMs: 900,
    buffer: Buffer.from('one\ntwo\nthree\nfour\nfive\nsix'),
  }).toJSON();
  assert.equal(result.title, 'Prometheus complete');
  const preview = result.fields.find(field => field.name === 'Preview (first 5 lines)').value;
  assert.match(preview, /five/);
  assert.doesNotMatch(preview, /six/);
  assert.equal(SUCCESS_EMOJI, '<a:zigzag_success:1530485613856423988>');
  assert.doesNotMatch(JSON.stringify(result), /Veltrix|Sponsored|Syncrypt|SynCrypt/i);
});
