'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');

const fetched = [];
const payloadFor = (url) => ({buffer: Buffer.from('print("7")\n', 'utf8'), name: 'source.lua', url});
download.downloadFromUrl = async (url) => { fetched.push(url); return payloadFor(url); };
download.fetchRobloxUrl = async (url) => { fetched.push(url); return payloadFor(url); };

const config = require('../src/config');
const {handleMessage, handleSuggestion} = require('../src/index');
const GUILD = config.guildId;

let seq = 0;

function harness(content, overrides = {}) {
  const serial = ++seq;
  const replies = [];
  const sent = [];
  const status = {
    id: `status-${serial}`, editable: true, channel: null,
    edit: async (payload) => { replies.push(payload); return status; },
    delete: async () => {},
  };
  const channel = {
    id: 'c1',
    send: async (payload) => { sent.push(payload); return {id: 'sent-1'}; },
  };
  status.channel = channel;
  const message = {
    id: `m-${serial}`, content, channelId: `c-${serial}`, guildId: GUILD, channel,
    author: {id: `user-${serial}`, bot: false},
    member: {permissions: {has: () => true}},
    guild: {id: GUILD},
    attachments: {values: () => []},
    reply: async (payload) => { replies.push(payload); return status; },
    ...overrides,
  };
  return {message, replies, sent, userId: message.author.id, statusId: status.id};
}

const text = (payloads) => payloads.map((payload) => JSON.stringify(payload)).join('\n');

test('a mistyped command offers the command it resembles and runs it only after Yes', async () => {
  const {message, replies, userId, statusId} = harness('.ggt https://example.org/a.lua');
  await handleMessage(message);
  const shown = text(replies);
  assert.match(shown, /Did You Mean\?/);
  assert.match(shown, /You mean Get Command\?/);
  assert.match(shown, /\*\*You typed\*\* `\.ggt`/);
  assert.match(shown, /\*\*Closest command\*\* `\.get` · Get/);
  assert.match(shown, /"label":"Yes, run it"/);
  assert.match(shown, /"label":"No"/);
  assert.match(shown, /"style":3/);
  assert.match(shown, /"style":2/);
  const token = /dym:([0-9a-f]{16}):yes/.exec(shown)[1];

  const updates = [], followUps = [];
  const interaction = {
    isButton: () => true, customId: `dym:${token}:yes`, user: {id: userId}, message: {id: statusId},
    update: async (payload) => { updates.push(payload); },
    followUp: async (payload) => { followUps.push(payload); return {id: 'follow-1'}; },
    reply: async () => {},
  };
  assert.equal(await handleSuggestion(interaction), true);
  assert.match(text(updates), /Running the corrected command/);
  assert.match(text(updates), /`\.get` is now running with the arguments you typed/);
  assert.ok(fetched.includes('https://example.org/a.lua'), 'the corrected command ran with the original link');
});

test('No cancels the suggestion and runs nothing', async () => {
  const {message, replies, userId, statusId} = harness('.dumo');
  await handleMessage(message);
  const token = /dym:([0-9a-f]{16}):no/.exec(text(replies))[1];
  const updates = [];
  const interaction = {
    isButton: () => true, customId: `dym:${token}:no`, user: {id: userId}, message: {id: statusId},
    update: async (payload) => { updates.push(payload); }, followUp: async () => {}, reply: async () => {},
  };
  await handleSuggestion(interaction);
  assert.match(text(updates), /Suggestion dismissed/);
  assert.match(text(updates), /Nothing was run/);
});

test('a suggestion belongs to the person who typed the typo', async () => {
  const {message, replies, statusId} = harness('.ggt');
  await handleMessage(message);
  const token = /dym:([0-9a-f]{16}):yes/.exec(text(replies))[1];
  const repliesBack = [];
  const interaction = {
    isButton: () => true, customId: `dym:${token}:yes`, user: {id: 'someone-else'}, message: {id: statusId},
    update: async () => {}, followUp: async () => {},
    reply: async (payload) => { repliesBack.push(payload); },
  };
  await handleSuggestion(interaction);
  assert.match(text(repliesBack), /belongs to someone else|expired/);
});

test('pasted Lua after a command is accepted as the input', async () => {
  const {message, replies} = harness('.detect print("7")');
  await handleMessage(message);
  const shown = text(replies);
  assert.doesNotMatch(shown, /Input Error/);
  assert.ok(fetched.length > 0 || shown.length > 0);
});

test('every failure names its own title instead of a generic one', async () => {
  const getFail = harness('.get');
  await handleMessage(getFail.message);
  assert.match(text(getFail.replies), /Fetch Link Error/);

  const inputFail = harness('.dump');
  await handleMessage(inputFail.message);
  assert.match(text(inputFail.replies), /Input Error/);

  const badFlag = harness('.lph --nope');
  await handleMessage(badFlag.message);
  assert.match(text(badFlag.replies), /Command Not Recognised/);
});

test('.decor is a server-only action and explains the requirement', async () => {
  const {message, replies} = harness('.decor');
  message.guild = null;
  await handleMessage(message);
  assert.match(text(replies), /only works inside the configured server/);
});

test('.decor previews a non-destructive plan through the real message path', async () => {
  const {ChannelType} = require('discord.js');
  const channels = new Map([
    ['c1', {id: 'c1', name: 'general', type: ChannelType.GuildText, manageable: true, setName: async () => true, delete: async () => { throw new Error('no deletes'); }}],
    ['c2', {id: 'c2', name: 'information', type: ChannelType.GuildCategory, manageable: true, setName: async () => true, delete: async () => { throw new Error('no deletes'); }}],
  ]);
  const roles = new Map([['r1', {id: 'r1', name: 'Deobfuscation Admin'}]]);
  const created = [];
  const guild = {
    id: GUILD,
    channels: Object.assign(channels, {fetch: async () => channels}),
    roles: Object.assign(roles, {
      fetch: async () => roles,
      create: async (options) => { created.push(options); return {id: 'new', ...options}; },
    }),
    members: {fetchMe: async () => ({id: 'bot', permissions: {has: (bit) => bit === 8n || String(bit) === '8'}})},
  };
  const payloads = [];
  const message = {
    id: 'decor-msg', content: '.decor', channelId: 'c1', guildId: GUILD, guild,
    author: {id: 'owner-user', bot: false},
    member: {permissions: {has: (bit) => String(bit) === '8' || String(bit) === '16' || String(bit) === '268435456'}},
    attachments: {values: () => []},
    channel: {id: 'c1', send: async () => ({})},
    reply: async (payload) => { payloads.push(JSON.stringify(payload)); return {id: 'decor-status'}; },
  };
  await handleMessage(message);
  const shown = payloads.join('\n');
  assert.match(shown, /nothing is deleted/i);
  assert.match(shown, /general/);
  assert.match(shown, /"label":"Cancel"/);
  assert.equal(created.length, 0, 'nothing is created until the button is pressed');
});
