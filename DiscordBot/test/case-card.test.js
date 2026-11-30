'use strict';

// The case card is one layout for every enforcement message: heading, who it is
// about, the facts as bullet rows, reason and note as quoted blocks, the id, a
// divider and the bot's name. These tests pin that order — a redesign that
// drops a row or moves the divider is a change to what people read.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildCaseCard, caseMessage, caseId, formatCaseDate,
} = require('../src/case-card');

const AT = Date.UTC(2026, 10, 29, 1, 45); // Sunday, November 29, 2026 1:45 AM

function card(overrides = {}) {
  return {
    title: 'User Banned',
    tone: 'fail',
    user: { name: 'bozinga.', id: '1193246278507839592' },
    avatarUrl: 'https://cdn.discordapp.com/avatars/1/abc.png',
    caseId: 'B-42e540f667fd6',
    moderator: 'Lunaris',
    date: AT,
    reason: { title: 'Reason', body: 'No reason provided' },
    note: { title: 'Note', body: 'Days cleared: 7' },
    id: '1193246278507839592',
    footer: 'Lunaris',
    ...overrides,
  };
}

function payload(overrides = {}) {
  return caseMessage(card(overrides));
}

function flatten(json) {
  const out = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 10) out.push(node.content);
    for (const child of node.components || []) walk(child);
  };
  for (const component of json.components) walk(component);
  return out;
}

test('the card is a section with the avatar, then the facts, then a divider', () => {
  const message = payload();
  const container = message.components[0];
  assert.equal(container.type, 17, 'container');
  const types = container.components.map(component => component.type);
  assert.deepEqual(types, [9, 10, 14, 10], 'user row, facts, divider, footer');

  const section = container.components[0];
  assert.equal(section.accessory.type, 11, 'the avatar is a thumbnail accessory');
  assert.equal(section.accessory.media.url, 'https://cdn.discordapp.com/avatars/1/abc.png');
  assert.match(section.components[0].content, /^## .*User Banned/);
  assert.match(section.components[0].content, /\*\*User:\*\* bozinga\. \(`1193246278507839592`\)/);
});

test('the rows keep the reference order: case, moderator, date', () => {
  const text = flatten(payload()).join('\n');
  const positions = ['Case', 'Moderator', 'Date', 'Reason', 'Note', 'ID:'].map(label => text.indexOf(label));
  assert.ok(positions.every(index => index >= 0), 'every row is present');
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, 'rows appear in order');
  assert.match(text, /• \*\*Case\*\* `B-42e540f667fd6`/);
  assert.match(text, /• \*\*Moderator\*\* Lunaris/);
  assert.match(text, /• \*\*Date\*\* Sunday, November 29, 2026 1:45 AM/);
});

test('reason and note are quoted blocks, the id is code, the footer is small print', () => {
  const texts = flatten(payload());
  const body = texts.join('\n');
  assert.match(body, /\*\*Reason\*\*\n> No reason provided/);
  assert.match(body, /\*\*Note\*\*\n> Days cleared: 7/);
  assert.match(body, /ID: `1193246278507839592`/);
  assert.equal(texts[texts.length - 1], '-# Lunaris');
  // No embed colors, no traditional embed: Components V2 only.
  assert.equal(payload().flags & 32768, 32768);
  assert.equal(payload().embeds, undefined);
  assert.deepEqual(payload().allowedMentions, { parse: [] });
});

test('without an avatar the user row is a plain display and nothing else moves', () => {
  const container = payload({ avatarUrl: null }).components[0];
  assert.deepEqual(container.components.map(component => component.type), [10, 10, 14, 10]);
});

test('a name cannot inject markdown, and ids are shown as code not as mentions', () => {
  const text = flatten(payload({ user: { name: '**boom** @everyone', id: '42' } })).join('\n');
  assert.ok(!text.includes('**boom**'), 'the decorators are escaped');
  assert.match(text, /@everyone/);
  assert.equal(payload().allowedMentions.parse.length, 0);
});

test('the case id is deterministic, short, and changes with the action', () => {
  const base = { userId: '1', reason: 'flood', at: AT, strike: 1, action: 'blocked' };
  const first = caseId(base);
  assert.match(first, /^B-[0-9a-f]{12}$/);
  assert.equal(caseId({ ...base }), first, 'the same action keeps its id');
  assert.notEqual(caseId({ ...base, strike: 2 }), first);
  assert.notEqual(caseId({ ...base, action: 'permanent' }), first);
  assert.notEqual(caseId({ ...base, at: AT + 1000 }), first);
});

test('the date is formatted once, in one zone, and degrades safely', () => {
  assert.equal(formatCaseDate(AT), 'Sunday, November 29, 2026 1:45 AM');
  assert.equal(formatCaseDate(0), '—');
  assert.equal(formatCaseDate('nope'), '—');
});

test('a huge note is bounded instead of being rejected by Discord', () => {
  const texts = flatten(payload({ note: { title: 'Note', body: 'x'.repeat(9000) } }));
  assert.ok(texts.every(text => text.length <= 3900), 'each display stays under the limit');
});
