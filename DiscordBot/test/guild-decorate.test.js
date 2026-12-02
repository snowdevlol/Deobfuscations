'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {ChannelType} = require('discord.js');
const {buildPlan, decoratedName, plainName, previewText, PREFIX} = require('../src/guild-decorate');
const {createGuildDecorator} = require('../src/guild-decorate');

const ADMIN = 8n, MANAGE_CHANNELS = 16n, MANAGE_ROLES = 268435456n;

function permissions(...bits) {
  const set = new Set(bits.map(String));
  return {has: (bit) => set.has(String(bit))};
}

function channel(id, name, type = ChannelType.GuildText, extra = {}) {
  const calls = {renames: [], deletes: 0};
  return {
    id, name, type, manageable: true, calls,
    setName: async (value) => { calls.renames.push(value); return true; },
    delete: async () => { calls.deletes++; throw new Error('delete must never be called'); },
    ...extra,
  };
}

function fakeGuild({channels, roles = [], me = permissions(ADMIN)}) {
  const created = [];
  const channelMap = new Map(channels.map(item => [item.id, item]));
  const roleMap = new Map(roles.map((role, index) => [`r${index}`, role]));
  return {
    id: 'guild-1',
    created,
    channels: Object.assign(channelMap, {fetch: async () => channelMap, cache: channelMap}),
    roles: Object.assign(roleMap, {
      fetch: async () => roleMap,
      create: async (options) => { created.push(options); const role = {id: 'new-' + created.length, ...options}; roleMap.set(role.id, role); return role; },
    }),
    members: {fetchMe: async () => ({id: 'bot', permissions: me})},
  };
}

function fakeMessage(guild, {id = 'owner', admin = true, memberPermissions} = {}) {
  const replies = [];
  return {
    id: 'msg-1', guild, guildId: guild.id, channelId: 'c1',
    author: {id},
    member: {permissions: memberPermissions || (admin ? permissions(ADMIN) : permissions(MANAGE_CHANNELS, MANAGE_ROLES))},
    reply: async (payload) => { replies.push(JSON.parse(JSON.stringify(payload))); return {id: 'reply-1'}; },
    replies,
  };
}

test('channel names get one decoration, never a stack of them', () => {
  const text = channel('1', 'general');
  const voice = channel('2', 'Lounge', ChannelType.GuildVoice);
  const category = channel('3', 'information', ChannelType.GuildCategory);
  assert.equal(decoratedName(text), PREFIX.text + 'general');
  assert.equal(decoratedName(voice), PREFIX.voice + 'Lounge');
  assert.equal(decoratedName(category), PREFIX.category + 'information');
  const once = channel('4', decoratedName(text));
  assert.equal(decoratedName(once), decoratedName(text));
  assert.equal(decoratedName(channel('5', '┃・┃・deep')), PREFIX.text + 'deep');
  assert.equal(plainName('✦・rules'), 'rules');
  const long = channel('6', 'x'.repeat(200));
  assert.ok([...decoratedName(long)].length <= 100);
});

test('the plan renames channels and creates only missing roles', async () => {
  const guild = fakeGuild({
    channels: [channel('1', 'general'), channel('2', 'Lounge', ChannelType.GuildVoice), channel('3', 'general-chat', ChannelType.PublicThread)],
    roles: [{id: 'x', name: 'Deobfuscation Admin'}, {id: 'y', name: 'Random'}],
  });
  const plan = await buildPlan(guild);
  assert.equal(plan.renames.length, 2);
  assert.equal(plan.renames.every(item => item.after.startsWith(PREFIX.text) || item.after.startsWith(PREFIX.voice)), true);
  assert.equal(plan.create.some(item => item.name === 'Deobfuscation Admin'), false);
  assert.equal(plan.present.includes('Deobfuscation Admin'), true);
  assert.ok(plan.create.length >= 6);
  assert.match(previewText(plan), /nothing is deleted/i);
  assert.match(previewText(plan), /Deobfuscation Moderator/);
});

test('the bot needs Manage Channels and Manage Roles before planning', async () => {
  const guild = fakeGuild({channels: [channel('1', 'general')]});
  guild.members.fetchMe = async () => ({id: 'bot', permissions: permissions(MANAGE_CHANNELS)});
  await assert.rejects(() => buildPlan(guild), /Manage Channels and Manage Roles/);
});

test('a non-administrator cannot start a decoration', async () => {
  const guild = fakeGuild({channels: [channel('1', 'general')]});
  const message = fakeMessage(guild, {id: 'someone', admin: false, memberPermissions: permissions()});
  const decorator = createGuildDecorator({guildId: guild.id, ownerId: 'owner'});
  await decorator.prompt(message);
  assert.match(JSON.stringify(message.replies[0]), /Only the owner or an administrator/);
  assert.equal(guild.created.length, 0);
});

test('confirming renames and creates, and never deletes anything', async () => {
  const channels = [channel('1', 'general'), channel('2', 'rules')];
  const guild = fakeGuild({channels});
  const message = fakeMessage(guild);
  const decorator = createGuildDecorator({guildId: guild.id, ownerId: 'owner'});
  await decorator.prompt(message);
  const payload = JSON.stringify(message.replies[0]);
  assert.match(payload, /nothing is deleted/i);
  const token = /decor:([0-9a-f]{32}):apply/.exec(payload)[1];
  const edits = [];
  const interaction = {
    isButton: () => true, customId: `decor:${token}:apply`, guildId: guild.id, guild,
    user: {id: 'owner'}, member: {permissions: permissions(ADMIN)}, message: {id: 'reply-1'},
    deferReply: async () => {}, reply: async () => {}, update: async () => {},
    editReply: async (payloadValue) => { edits.push(JSON.stringify(payloadValue)); },
  };
  assert.equal(await decorator.interaction(interaction), true);
  assert.equal(channels[0].calls.renames.length, 1);
  assert.equal(channels[0].calls.deletes, 0);
  assert.equal(channels[1].calls.deletes, 0);
  assert.ok(guild.created.length >= 6);
  assert.match(edits.join(' '), /nothing was deleted/i);
});

test('a layout that changed after the preview is refused, not half-applied', async () => {
  const guild = fakeGuild({channels: [channel('1', 'general')]});
  const message = fakeMessage(guild);
  const decorator = createGuildDecorator({guildId: guild.id, ownerId: 'owner'});
  await decorator.prompt(message);
  const token = /decor:([0-9a-f]{32}):apply/.exec(JSON.stringify(message.replies[0]))[1];
  const late = channel('9', 'late-arrival');
  guild.channels.set(late.id, late);
  const edits = [];
  const interaction = {
    isButton: () => true, customId: `decor:${token}:apply`, guildId: guild.id, guild,
    user: {id: 'owner'}, member: {permissions: permissions(ADMIN)}, message: {id: 'reply-1'},
    deferReply: async () => {}, reply: async () => {}, update: async () => {},
    editReply: async (value) => { edits.push(JSON.stringify(value)); },
  };
  await decorator.interaction(interaction);
  assert.match(edits.join(' '), /changed since the preview/);
  assert.equal(guild.channels.get('1').calls.renames.length, 0);
});

test('cancelling changes nothing and a stale token is refused', async () => {
  const channels = [channel('1', 'general')];
  const guild = fakeGuild({channels});
  const message = fakeMessage(guild);
  const decorator = createGuildDecorator({guildId: guild.id, ownerId: 'owner'});
  await decorator.prompt(message);
  const token = /decor:([0-9a-f]{32}):cancel/.exec(JSON.stringify(message.replies[0]))[1];
  const updates = [], replies = [];
  const interaction = {
    isButton: () => true, customId: `decor:${token}:cancel`, guildId: guild.id, guild,
    user: {id: 'owner'}, member: {permissions: permissions(ADMIN)}, message: {id: 'reply-1'},
    deferReply: async () => {}, editReply: async () => {},
    reply: async (value) => { replies.push(JSON.stringify(value)); },
    update: async (value) => { updates.push(JSON.stringify(value)); },
  };
  await decorator.interaction(interaction);
  assert.match(updates.join(' '), /nothing was changed/i);
  assert.equal(channels[0].calls.renames.length, 0);
  const again = {...interaction, update: async (value) => { replies.push(JSON.stringify(value)); }};
  await decorator.interaction(again);
  assert.match(replies.join(' '), /invalid, expired, or not yours/);
});
