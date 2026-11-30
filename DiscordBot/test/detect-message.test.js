'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
// Stub only network retrieval: the real handler, input routing and bounded
// detector worker still run. No submitted Lua is ever executed.
download.downloadFromUrl = async () => ({ buffer: Buffer.from('-- generated using MoonVeil\nreturn 1'), name: 'input.lua' });
const { handleMessage } = require('../src/index');

test('Discord .detect handles attachment, URL, and replied attachment/URL without invoking an engine', async () => {
  const empty = { values: () => [] }, attachment = { name: 'input.lua', size: 42, url: 'https://example.org/input.lua' };
  const forms = [
    { content: '.detect', attachments: { values: () => [attachment] } },
    { content: '.detect https://example.org/input.lua', attachments: empty },
    { content: '.detect', attachments: empty, reference: { channelId: 'c' }, source: { channelId: 'c', guildId: '1562196937506295928', attachments: { values: () => [attachment] }, content: '' } },
    { content: '.detect', attachments: empty, reference: { channelId: 'c' }, source: { channelId: 'c', guildId: '1562196937506295928', attachments: empty, content: 'https://example.org/input.lua' } },
  ];
  let id = 0;
  for (const form of forms) {
    const edits = [], sends = [];
    const message = {
      ...form, author: { id: `detect-test-${id++}`, bot: false }, guildId: '1562196937506295928', channelId: 'c',
      channel: { send: async payload => sends.push(payload) },
      fetchReference: async () => form.source,
      reply: async () => ({ editable: true, edit: async payload => edits.push(payload) }),
    };
    await handleMessage(message);
    // MoonVeil is a supported family now, so the handler also tries to attach
    // the Deobfuscation button; this fake cannot carry it and the report is
    // edited once more to say so. The report itself is the first edit.
    assert.ok(edits.length >= 1);
    const content = JSON.stringify(edits[0]);
    assert.match(content, /MoonVeil/);
    assert.match(content, /confidence: low/);
    assert.match(content, /does not mean/);
    assert.equal(sends.length, 0);
  }
});


test('detection result retains meaningful text when Components V2 edit is rejected', async () => {
  let fallback;
  const message = {
    content: '.detect https://example.org/input.lua', attachments: { values: () => [] },
    author: { id: 'detect-fallback-test', bot: false }, guildId: '1562196937506295928', channelId: 'c',
    reply: async () => ({ editable: true, edit: async () => { throw new Error('components disabled'); }, channel: { send: async payload => { fallback = payload; } } }),
  };
  await handleMessage(message);
  assert.match(JSON.stringify(fallback.components), /MoonVeil/);
  assert.match(JSON.stringify(fallback.components), /confidence: low/);
  assert.ok(fallback.flags & (1 << 15)); assert.equal(fallback.content, undefined);
  assert.deepEqual(fallback.allowedMentions, { parse: [] });
});
