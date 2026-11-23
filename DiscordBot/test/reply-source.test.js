'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchReplySource } = require('../src/reply-source');

function commandMessage(overrides = {}) {
  return {
    channelId: 'channel-1',
    guildId: 'guild-1',
    reference: { channelId: 'channel-1', guildId: 'guild-1', messageId: 'source-1' },
    fetchReference: async () => ({ channelId: 'channel-1', guildId: 'guild-1', content: 'https://example.org/source.lua' }),
    ...overrides,
  };
}

test('fetches the referenced message in the same channel and guild', async () => {
  const source = await fetchReplySource(commandMessage());
  assert.equal(source.content, 'https://example.org/source.lua');
});

test('does not fetch a reply from another channel or guild', async () => {
  let fetchCount = 0;
  const fetchReference = async () => { fetchCount += 1; return null; };
  await assert.rejects(fetchReplySource(commandMessage({ reference: { channelId: 'channel-2', guildId: 'guild-1' }, fetchReference })), /same channel and server/);
  await assert.rejects(fetchReplySource(commandMessage({ reference: { channelId: 'channel-1', guildId: 'guild-2' }, fetchReference })), /same channel and server/);
  assert.equal(fetchCount, 0);
});

test('validates the fetched message location and handles unavailable references safely', async () => {
  await assert.rejects(fetchReplySource(commandMessage({ fetchReference: async () => ({ channelId: 'channel-2', guildId: 'guild-1' }) })), /same channel and server/);
  await assert.rejects(fetchReplySource(commandMessage({ fetchReference: async () => { throw new Error('private details'); } })), /Could not load the replied-to message/);
});

test('returns null when the command is not a reply', async () => {
  const message = commandMessage({ reference: null, fetchReference: () => { throw new Error('must not fetch'); } });
  assert.equal(await fetchReplySource(message), null);
});
