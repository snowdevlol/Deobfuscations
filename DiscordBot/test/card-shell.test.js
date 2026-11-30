'use strict';

// One shell for every card.
//
// The builders in src/components.js and the moderation cards in
// src/case-card.js do not each invent a layout: they all go through
// src/card.js. This test walks every builder's payload and requires the same
// shape — a heading, a body, a divider, and the brand as the last line — so a
// new builder that skips the shell fails here instead of shipping a card that
// reads differently from the rest.

const test = require('node:test');
const assert = require('node:assert/strict');

const { t } = require('../src/i18n');
const {
  buildProcessingContainer,
  buildResultContainer,
  buildErrorContainer,
  buildDetectionContainer,
  buildObfuscatorSelectionContainer,
  buildEmojiContainer,
  buildHelpContainer,
  buildSupportContainer,
  buildLanguageConfirmationContainer,
  buildLanguageInvalidContainer,
  buildPingContainer,
  buildStatusContainer,
} = require('../src/components');
const { buildCaseCard } = require('../src/case-card');
const { setCardBrand, cardBrand } = require('../src/card');

const builders = {
  processing: () => buildProcessingContainer('Clyde V2', 'script.lua', 'en', t)[0],
  result: () => buildResultContainer({ success: true, engine: 'clyde', originalFilename: 'a.lua', durationMs: 12, note: 'done' }, 'en', t)[0],
  error: () => buildErrorContainer('engine refused the input', 'en', t)[0],
  detection: () => buildDetectionContainer({ status: 'identified', candidates: [{ family: 'Hercules', confidence: 'medium', evidence: ['banner'] }] }, 'en', t)[0],
  selection: () => buildObfuscatorSelectionContainer({ status: 'unknown', candidates: [] }, 'en', t, 'token')[0],
  emojis: () => buildEmojiContainer({ action: 'list', scope: 'application', emojis: [{ name: 'check' }] }, 'en', t)[0],
  help: () => buildHelpContainer('en', t, 0)[0],
  support: () => buildSupportContainer('en', t)[0],
  languageSet: () => buildLanguageConfirmationContainer('en', t, 'en')[0],
  languageInvalid: () => buildLanguageInvalidContainer('en', t)[0],
  ping: () => buildPingContainer({ gateway: 37, roundTrip: 40, uptimeMs: 7200000, queue: { running: false, waiting: 0, maxWaiting: 4 }, cooldownMs: 0 }, 'en', t, String)[0],
  status: () => buildStatusContainer({ counts: { working: 1, partial: 0, development: 0 }, sections: [{ title: 'Clyde', entries: [{ command: '.clyd', state: 'working' }] }] }, 'en', t)[0],
  case: () => buildCaseCard({
    title: 'User Banned',
    tone: 'fail',
    user: { name: 'someone', id: '1' },
    caseId: 'B-000000000000',
    date: Date.UTC(2026, 10, 29, 1, 45),
    reason: { title: 'Reason', body: 'flood' },
  })[0],
};

const displays = json => json.components.filter(component => component.type === 10);

test('every card is a container with a heading, a body, a divider and the brand', () => {
  for (const [name, build] of Object.entries(builders)) {
    const json = build().toJSON();
    assert.equal(json.type, 17, `${name}: container`);
    const texts = displays(json);
    assert.ok(texts.length >= 2, `${name}: heading and footer are separate displays`);
    assert.match(texts[0].content, /^## \S/, `${name}: the card opens with its heading`);
    assert.equal(json.components.at(-1).type, 10, `${name}: the last component is text`);
    assert.match(json.components.at(-1).content, /^-# \S/, `${name}: the brand line closes the card`);

    const divider = json.components.findIndex(component => component.type === 14 && component.divider);
    assert.ok(divider > 0, `${name}: a divider separates the body from the brand`);
    assert.ok(divider < json.components.length - 1, `${name}: the brand follows the divider`);
  }
});

test('no card carries an embed colour or a raw translation key', () => {
  for (const [name, build] of Object.entries(builders)) {
    const json = build().toJSON();
    assert.equal(json.accent_color, undefined, `${name}: no accent colour`);
    for (const display of displays(json)) {
      assert.doesNotMatch(display.content, /\b(?:card|help|detect|status|emojis|guard)_[a-z_]+\b/, `${name}: no raw key`);
      assert.ok(display.content.length <= 3900, `${name}: display is ${display.content.length} characters`);
    }
  }
});

test('facts use one row shape, and blocks are quoted', () => {
  const json = builders.result().toJSON();
  const text = displays(json).map(display => display.content).join('\n');
  assert.match(text, /^• \*\*Engine\*\* /m);
  assert.match(text, /^• \*\*File\*\* /m);
  assert.match(text, /^• \*\*Duration\*\* /m);
  assert.match(text, /\*\*Note\*\*\n> done/);
  assert.doesNotMatch(text, /\*\*Engine:\*\*/, 'labels are not folded back into one sentence');
});

test('buttons and attachments sit above the divider, never under the brand', () => {
  const selection = builders.selection().toJSON();
  const rows = selection.components.map((component, index) => (component.type === 1 ? index : -1)).filter(index => index >= 0);
  const divider = selection.components.findIndex(component => component.type === 14);
  assert.ok(rows.length > 0, 'the picker has its button rows');
  assert.ok(rows.every(index => index < divider), 'every row is above the divider');

  const result = buildResultContainer({ success: true, engine: 'dump', originalFilename: 'a.lua', durationMs: 1 }, 'en', t, ['out.lua'])[0].toJSON();
  const file = result.components.findIndex(component => component.type === 13);
  assert.ok(file >= 0 && file < result.components.findIndex(component => component.type === 14), 'the attachment is above the divider');
});

test('the brand line is the bot name once it is known', () => {
  const before = cardBrand();
  setCardBrand('Lunaris');
  assert.equal(cardBrand(), 'Lunaris');
  const json = builders.ping().toJSON();
  assert.equal(displays(json).at(-1).content, '-# Lunaris');
  setCardBrand(before === 'Deobfuscations' ? null : before);
});
