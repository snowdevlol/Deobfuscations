'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
const tools = require('../src/tools');
const raw = Buffer.from([0, 255, 1, 13, 10]);
let calls = 0;
download.fetchRobloxUrl = async url => { calls++; assert.equal(url, 'https://example.org/?key=secret'); return { buffer: raw, status: 403, html: true, encoded: false }; };
download.downloadFromUrl = async () => { throw new Error('unexpected engine download'); };
tools.runTool = async () => { throw new Error('unexpected engine'); };
const { parseCommand } = require('../src/commands');
const { handleMessage } = require('../src/index');

test('get parsing requires one URL argument, not text or multiple URLs', () => {
  assert.equal(parseCommand('.GET https://example.org/a').kind, 'get');
  assert.equal(parseCommand('.get').url, null);
  assert.equal(parseCommand('.get https://example.org/a https://example.org/b').url, null);
});

test('Discord get attaches exact bytes and status without executing or exposing URL', async () => {
  let sent; let removed = false;
  const channel = { send: async payload => { sent = payload; return { attachments: { size: 1 } }; } };
  const message = { content: '.get https://example.org/?key=secret', attachments: { values: () => [] }, author: { id: 'get-user-1', bot: false }, guildId: null, channelId: 'c', channel,
    reply: async () => ({ channel, delete: async () => { removed = true; } }) };
  await handleMessage(message);
  assert.equal(calls, 1); assert.deepEqual(sent.files[0].attachment, raw); assert.equal(sent.files[0].name, 'response.txt');
  assert.match(JSON.stringify(sent.components), /HTTP 403/); assert.match(JSON.stringify(sent.components), /HTML/); assert.doesNotMatch(JSON.stringify(sent.components), /secret/);
  assert.deepEqual(sent.allowedMentions, { parse: [] }); assert.equal(removed, true);
});

test('missing, multiple, attached and reply inputs are rejected before fetch', async () => {
  const forms = [ ['.get', false, false], ['.get https://example.org/a extra', false, false], ['.get https://example.org/a', true, false], ['.get https://example.org/a', false, true] ];
  for (const [i, [content, attachment, reference]] of forms.entries()) {
    let answer;
    await handleMessage({ content, attachments: { values: () => attachment ? [{}] : [] }, reference: reference ? { channelId: 'c' } : null, author: { id: `bad-get-${i}`, bot: false }, guildId: null, channelId: 'c', reply: async payload => { answer = payload; } });
    assert.match(JSON.stringify(answer), /\.get/);
  }
  assert.equal(calls, 1);
});
