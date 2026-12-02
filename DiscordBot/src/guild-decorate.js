'use strict';
// Non-destructive server decoration. Channels are renamed and roles are created;
// nothing in this module can delete a channel, a role, or a message. Every plan
// is previewed with a digest, so a layout that changed since the preview is
// refused instead of being half-applied.
const {randomBytes, createHash} = require('node:crypto');
const {ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits} = require('discord.js');
const {textMessage} = require('./v2');

const EXPIRY_MS = 120000;
const MAX_PREVIEW = 12;

const PREFIX = Object.freeze({
  category: '✦・',
  text: '┃・',
  voice: '◈・',
  forum: '❖・',
  stage: '✧・',
  announcement: '✧・',
});

const ROLE_PLAN = Object.freeze([
  {name: 'Deobfuscation Admin', color: 0xE74C3C, permissions: ['Administrator']},
  {name: 'Deobfuscation Moderator', color: 0xE67E22, permissions: ['ManageMessages', 'ModerateMembers', 'KickMembers', 'ManageNicknames', 'ViewAuditLog', 'MuteMembers', 'MoveMembers']},
  {name: 'Deobfuscation Helper', color: 0xF1C40F, permissions: ['ManageMessages', 'AddReactions']},
  {name: 'Deobfuscation Member', color: 0x3498DB, permissions: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks', 'AddReactions', 'Connect', 'Speak']},
  {name: 'Deobfuscation Verified', color: 0x2ECC71, permissions: ['ViewChannel', 'ReadMessageHistory']},
  {name: 'Deobfuscation Muted', color: 0x95A5A6, permissions: [], deny: ['SendMessages', 'AddReactions', 'Speak']},
  {name: 'Deobfuscation Tool', color: 0x9B59B6, permissions: ['ViewChannel', 'SendMessages', 'EmbedLinks', 'AttachFiles']},
]);

function kindOf(channel) {
  if (channel.type === ChannelType.GuildCategory) return 'category';
  if (channel.type === ChannelType.GuildVoice) return 'voice';
  if (channel.type === ChannelType.GuildStageVoice) return 'stage';
  if (channel.type === ChannelType.GuildForum) return 'forum';
  if (channel.type === ChannelType.GuildAnnouncement) return 'announcement';
  return 'text';
}

function isThread(channel) {
  return [ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread].includes(channel.type);
}

function plainName(name) {
  return String(name || '').normalize('NFKC').replace(/^[^\p{L}\p{N}]+/u, '').trim();
}

function decoratedName(channel) {
  const base = plainName(channel.name) || 'channel';
  const prefix = PREFIX[kindOf(channel)];
  const room = 100 - prefix.length;
  const trimmed = [...base].slice(0, room).join('').trim();
  return prefix + (trimmed || 'channel');
}

function has(member, bit) {
  const permissions = member?.permissions;
  return Boolean(permissions?.has?.(bit) || permissions?.has?.(PermissionFlagsBits.Administrator));
}

function canManageChannels(member) {
  return has(member, PermissionFlagsBits.ManageChannels);
}

function canManageRoles(member) {
  return has(member, PermissionFlagsBits.ManageRoles);
}

function botCanDecorate(me) {
  return has(me, PermissionFlagsBits.ManageChannels) && has(me, PermissionFlagsBits.ManageRoles);
}

async function buildPlan(guild) {
  const me = await guild.members.fetchMe();
  if (!botCanDecorate(me)) {
    throw new Error('The bot needs Manage Channels and Manage Roles (Administrator covers both).');
  }
  const [channels, roles] = await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
  const renames = [], skipped = [];
  for (const channel of channels.values()) {
    if (!channel || isThread(channel)) continue;
    if (channel.manageable === false) { skipped.push({name: channel.name, why: 'not manageable'}); continue; }
    const target = decoratedName(channel);
    if (target === channel.name) continue;
    renames.push({id: channel.id, before: channel.name, after: target});
  }
  const existing = new Set([...roles.values()].filter(Boolean).map(role => String(role.name).toLowerCase()));
  const create = ROLE_PLAN.filter(item => !existing.has(item.name.toLowerCase()));
  const present = ROLE_PLAN.filter(item => existing.has(item.name.toLowerCase())).map(item => item.name);
  const digest = createHash('sha256').update(JSON.stringify({
    renames: renames.map(item => [item.id, item.before, item.after]).sort(),
    create: create.map(item => item.name).sort(),
    roles: [...roles.values()].filter(Boolean).map(role => [role.id, String(role.name)]).sort(),
    channels: [...channels.values()].filter(Boolean).map(channel => [channel.id, channel.name]).sort(),
  })).digest('hex');
  return {me, renames, skipped, create, present, digest};
}

function previewText(plan) {
  const lines = [
    '**Server decoration — nothing is deleted**',
    `This renames ${plan.renames.length} channel(s) and creates ${plan.create.length} role(s). Channels, roles, messages, permissions and this channel stay exactly where they are.`,
  ];
  if (plan.renames.length) {
    lines.push('', `**Channel names (${plan.renames.length})**`);
    for (const item of plan.renames.slice(0, MAX_PREVIEW)) lines.push(`> ${item.before} → ${item.after}`);
    if (plan.renames.length > MAX_PREVIEW) lines.push(`> … and ${plan.renames.length - MAX_PREVIEW} more`);
  }
  if (plan.create.length) {
    lines.push('', `**Roles to create (${plan.create.length})**`);
    for (const item of plan.create) lines.push(`> ${item.name} — ${item.permissions.join(', ') || 'no permissions'}${item.deny ? ` · deny ${item.deny.join(', ')}` : ''}`);
  }
  if (plan.present.length) lines.push('', `Skipped, already present: ${plan.present.join(', ')}`);
  if (plan.skipped.length) lines.push(`Skipped, not manageable: ${plan.skipped.map(item => item.name).join(', ')}`);
  lines.push('', 'Only the owner or an administrator can confirm, within two minutes.');
  return lines.join('\n');
}

function createGuildDecorator({guildId, ownerId, onCompleted = async () => {}, canStart = () => true}) {
  const pending = new Map();
  let running = false;

  async function prompt(message) {
    if (!message.guild || message.guildId !== guildId) {
      await message.reply(textMessage('This command only works inside the configured server.'));
      return;
    }
    const member = message.member;
    const admin = message.author?.id === ownerId || has(member, PermissionFlagsBits.Administrator);
    if (!admin) { await message.reply(textMessage('Only the owner or an administrator can decorate the server.')); return; }
    if (!canManageChannels(member) || !canManageRoles(member)) {
      await message.reply(textMessage('You need Manage Channels and Manage Roles.'));
      return;
    }
    if (running || !canStart()) { await message.reply(textMessage('Another job is running; retry in a moment.')); return; }
    let plan;
    try { plan = await buildPlan(message.guild); }
    catch (error) {
      await message.reply(textMessage(`Could not prepare the decoration plan: ${error.message}`));
      return;
    }
    if (!plan.renames.length && !plan.create.length) {
      await message.reply(textMessage('Nothing to do: every channel is already decorated and every role already exists.'));
      return;
    }
    const token = randomBytes(16).toString('hex');
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`decor:${token}:apply`).setLabel('Rename and create roles').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`decor:${token}:cancel`).setLabel('Cancel').setStyle(ButtonStyle.Secondary));
    const reply = await message.reply(textMessage(previewText(plan), {rows: [row]}));
    const timer = setTimeout(() => pending.delete(token), EXPIRY_MS);
    timer.unref?.();
    pending.set(token, {
      digest: plan.digest, guildId, userId: message.author.id, messageId: reply?.id, channelId: message.channelId,
      expiresAt: Date.now() + EXPIRY_MS, timer, lang: 'en',
    });
  }

  async function applyPlan(interaction, plan, reason) {
    const guild = interaction.guild;
    let renamed = 0, renameFailed = 0, created = 0, createFailed = 0;
    for (const item of plan.renames) {
      const channel = guild.channels.cache.get(item.id);
      if (!channel || typeof channel.setName !== 'function') { renameFailed++; continue; }
      try { await channel.setName(item.after, reason); renamed++; }
      catch { renameFailed++; }
    }
    for (const item of plan.create) {
      try {
        const permissions = item.permissions.flatMap((name) => PermissionFlagsBits[name] ?? []);
        const deny = (item.deny || []).flatMap((name) => PermissionFlagsBits[name] ?? []);
        await guild.roles.create({
          name: item.name, color: item.color, permissions, reason,
          ...(deny.length ? {permissions: permissions.concat(deny.map(bit => bit))} : {}),
        });
        created++;
      } catch { createFailed++; }
    }
    return {renamed, renameFailed, created, createFailed};
  }

  async function interaction(handle) {
    const customId = String(handle?.customId || '');
    if (!handle?.isButton?.() || !customId.startsWith('decor:')) return false;
    const parts = customId.split(':');
    const item = parts.length === 3 ? pending.get(parts[1]) : null;
    if (!item || Date.now() >= item.expiresAt || parts[2] !== 'apply' && parts[2] !== 'cancel' ||
        handle.guildId !== item.guildId || handle.user?.id !== item.userId ||
        (item.messageId && handle.message?.id !== item.messageId)) {
      await handle.reply(textMessage('This decoration confirmation is invalid, expired, or not yours.', {ephemeral: true}));
      return true;
    }
    pending.delete(parts[1]);
    clearTimeout(item.timer);
    if (parts[2] === 'cancel') { await handle.update(textMessage('Decoration cancelled; nothing was changed.')); return true; }
    if (running || !canStart()) {
      await handle.reply(textMessage('Another job is running; retry `.decor` with a new preview.', {ephemeral: true}));
      return true;
    }
    running = true;
    try {
      const admin = handle.user?.id === ownerId || has(handle.member, PermissionFlagsBits.Administrator);
      if (!admin) { await handle.reply(textMessage('Only the owner or an administrator can apply this.', {ephemeral: true})); return true; }
      await handle.deferReply({ephemeral: true});
      const plan = await buildPlan(handle.guild);
      if (plan.digest !== item.digest) throw new Error('Channels or roles changed since the preview; run `.decor` again.');
      const result = await applyPlan(handle, plan, 'Server decoration confirmed by an administrator');
      const summary = [
        '**Decoration applied — nothing was deleted**',
        `Renamed ${result.renamed} channel(s)${result.renameFailed ? `, ${result.renameFailed} failed` : ''}.`,
        `Created ${result.created} role(s)${result.createFailed ? `, ${result.createFailed} failed` : ''}.`,
        'Channels, roles, messages and permissions that already existed were left in place.',
      ].join('\n');
      await handle.editReply(textMessage(summary)).catch(() => {});
      await onCompleted(handle.client).catch(() => {});
    } catch (error) {
      await handle.editReply(textMessage(`Decoration stopped: ${error.message} Nothing was deleted.`)).catch(() => {});
    } finally { running = false; }
    return true;
  }

  return {prompt, interaction, plan: buildPlan, previewText};
}

module.exports = {createGuildDecorator, decoratedName, plainName, buildPlan, previewText, ROLE_PLAN, PREFIX};
