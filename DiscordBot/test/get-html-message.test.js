'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
download.fetchRobloxUrl = async () => { throw Object.assign(new Error('internal secret not for display'), { code: 'GET_HTML', httpStatus: 403 }); };
const { handleMessage } = require('../src/index');

test('HTML becomes a clear error without uploading the page or exposing URL', async () => {
  const sends = [], edits = [];
  const channel = { send: async payload => sends.push(payload) };
  await handleMessage({ content: '.get https://example.org/?secret=private', attachments: { values: () => [] }, author: { id: 'get-html-user', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
    reply: async () => ({ channel, editable: true, edit: async payload => edits.push(payload) }) });
  assert.equal(sends.length, 0);
  assert.equal(edits.length, 1);
  const text = JSON.stringify(edits[0]);
  assert.match(text, /HTML/); assert.match(text, /403/);
  assert.doesNotMatch(text, /private|internal secret/);
  assert.deepEqual(edits[0].allowedMentions, { parse: [] });
});
