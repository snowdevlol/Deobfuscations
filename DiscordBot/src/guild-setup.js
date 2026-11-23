'use strict';

const { randomBytes, createHash } = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, OverwriteType, PermissionFlagsBits } = require('discord.js');
const { UPDATE_TOPIC } = require('./updates');

const EXPIRY_MS = 120000;
const noMentions = { parse: [] };
const publicPermissions = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.AddReactions, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak];
const moderatorPermissions = [...publicPermissions, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ModerateMembers];
const botAllow = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];

function canDeleteRole(role, guildId, me) {
  return !!role && role.id !== guildId && !role.managed && role.editable !== false &&
    Number.isFinite(role.position) && role.position < me.roles.highest.position;
}

function createGuildSetup({ guildId, ownerId, onCompleted = async () => {}, canStart = () => true }) {
  const pending = new Map();
  let running = false, planning = false;
  async function inspect(guild) {
    if (!guild || guild.id !== guildId) throw new Error('This server is not allowed.');
    if (guild.features?.includes('COMMUNITY')) throw new Error('Disable Community first; its rules and updates channels are protected from deletion.');
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.Administrator)) {
      throw new Error('The bot needs Administrator permission.');
    }
    const [roles, channels] = await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
    const allRoles = [...roles.values()].filter(Boolean);
    const oldRoles = allRoles.filter(r => canDeleteRole(r, guild.id, me));
    // Preserve Discord-managed roles, @everyone, and roles which are at or
    // above the bot (or are otherwise not editable). Never attempt to delete
    // them, but warn that they can still grant powerful permissions.
    const preserved = allRoles.filter(r => !canDeleteRole(r, guild.id, me));
    const managedCount = preserved.filter(r => r.id !== guild.id && r.managed).length;
    const blockedCount = preserved.filter(r => r.id !== guild.id && !r.managed).length;
    const oldChannels = [...channels.values()].filter(Boolean);
    if (oldChannels.some(c => c.deletable === false)) throw new Error('A channel cannot be deleted. Check the bot permissions.');
    const digest = createHash('sha256').update(JSON.stringify({
      roles: [...roles.values()].filter(Boolean).map(r => [r.id, r.position, r.managed, r.editable === false, String(r.permissions?.bitfield ?? '')]).sort(),
      channels: oldChannels.map(c => [c.id, c.type]).sort(), highest: me.roles.highest.position,
    })).digest('hex');
    return { me, oldRoles, oldChannels, preserved, managedCount, blockedCount, digest };
  }
  async function prompt(message) {
    if (message.guildId !== guildId || message.author?.id !== ownerId) return;
    if (running || planning || pending.size) return message.reply({ content: 'A setup is already pending or running.', allowedMentions: noMentions });
    if (!canStart()) return message.reply({ content: 'Wait for processing and pending selections to finish, then retry.', allowedMentions: noMentions });
    planning = true;
    try {
      const plan = await inspect(message.guild);
      const token = randomBytes(16).toString('hex');
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`setup:${token}:confirm`).setLabel('Confirm delete and rebuild').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`setup:${token}:cancel`).setLabel('Cancel').setStyle(ButtonStyle.Secondary));
      const reply = await message.reply({ content: `⚠️ **Destructive and irreversible action**\nThis deletes ${plan.oldChannels.length} channels including this one and ${plan.oldRoles.length} manageable roles, then creates new channels and roles and changes @everyone permissions. Deleted messages and content cannot be restored.\n@everyone, ${plan.managedCount} managed roles and ${plan.blockedCount} roles the bot cannot delete due to hierarchy or permissions will remain. Remaining roles may retain permissions, including Administrator; review them manually. Make an external backup first. Only the owner can confirm within two minutes.`, components: [row], allowedMentions: noMentions });
      const timer = setTimeout(() => pending.delete(token), EXPIRY_MS); timer.unref?.();
      pending.set(token, { digest: plan.digest, messageId: reply.id, channelId: message.channelId, expiresAt: Date.now() + EXPIRY_MS, timer });
    } catch (error) {
      console.error('Server setup preflight failed:', error?.code || 'PREFLIGHT_FAILED');
      const details = /^(This server is not allowed|Disable Community first|The bot needs Administrator|A channel cannot be deleted)/.test(error.message || '') ? error.message : 'Check the bot permissions and Discord connection.';
      await message.reply({ content: `Could not prepare the setup plan: ${details}`, allowedMentions: noMentions });
    } finally { planning = false; }
  }
  async function interaction(interaction) {
    if (!interaction.isButton?.() || !String(interaction.customId).startsWith('setup:')) return false;
    const parts = String(interaction.customId).split(':'), item = parts.length === 3 ? pending.get(parts[1]) : null;
    if (!item || Date.now() >= item.expiresAt || interaction.guildId !== guildId || interaction.user?.id !== ownerId ||
        interaction.message?.id !== item.messageId || interaction.channelId !== item.channelId || !['confirm', 'cancel'].includes(parts[2])) {
      await interaction.reply({ content: 'This confirmation is invalid, expired, or unauthorized.', ephemeral: true, allowedMentions: noMentions }); return true;
    }
    pending.delete(parts[1]); clearTimeout(item.timer);
    if (parts[2] === 'cancel') { await interaction.update({ content: 'Setup cancelled; nothing was deleted.', components: [], allowedMentions: noMentions }); return true; }
    if (running || !canStart()) { await interaction.reply({ content: 'Processing or selections are pending; wait and request .set-up again.', ephemeral: true, allowedMentions: noMentions }); return true; }
    running = true;
    let logChannel, changed = false;
    const createdRoles = [], createdChannels = [];
    try {
      await interaction.deferReply({ ephemeral: true });
      const plan = await inspect(interaction.guild);
      if (plan.digest !== item.digest) throw new Error('Channels or roles changed since the preview; run .set-up again.');
      const guild = interaction.guild, reason = 'Owner-confirmed Deobfuscation server setup';
      const createRole = async (name, permissions) => { const role = await guild.roles.create({ name, permissions, reason }); createdRoles.push(role); return role; };
      const admin = await createRole('Deobfuscation Admin', [PermissionFlagsBits.Administrator]);
      const mod = await createRole('Deobfuscation Moderator', moderatorPermissions);
      const member = await createRole('Deobfuscation Member', publicPermissions);
      const everyone = guild.roles.everyone.id, bot = plan.me.id;
      const common = [
        { id: everyone, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages] },
        { id: mod.id, allow: botAllow }, { id: bot, type: OverwriteType.Member, allow: botAllow },
      ];
      const staff = [ { id: everyone, deny: [PermissionFlagsBits.ViewChannel] }, { id: mod.id, allow: botAllow }, { id: bot, type: OverwriteType.Member, allow: botAllow }, { id: ownerId, type: OverwriteType.Member, allow: botAllow } ];
      const create = async (name, type, parent, overwrites, topic) => {
        const channel = await guild.channels.create({ name, type, ...(parent ? {parent: parent.id} : {}), permissionOverwrites: overwrites, ...(topic ? {topic} : {}), reason });
        createdChannels.push(channel); return channel;
      };
      const info = await create('📌 information', ChannelType.GuildCategory, null, common);
      const rules = await create('rules', ChannelType.GuildText, info, common);
      const updates = await create('updates', ChannelType.GuildText, info, common, UPDATE_TOPIC);
      await create('announcements', ChannelType.GuildText, info, common);
      const community = await create('💬 community', ChannelType.GuildCategory, null, common);
      const chat = [...common.filter(x => x.id !== everyone), { id: everyone, allow: publicPermissions }];
      await create('general', ChannelType.GuildText, community, chat);
      await create('support', ChannelType.GuildText, community, chat);
      await create('voice-lounge', ChannelType.GuildVoice, community, chat);
      const tools = await create('🛠 deobfuscation', ChannelType.GuildCategory, null, common);
      await create('deobfuscate', ChannelType.GuildText, tools, chat);
      await create('detection', ChannelType.GuildText, tools, chat);
      await create('formatting', ChannelType.GuildText, tools, chat);
      const staffCategory = await create('🔒 staff', ChannelType.GuildCategory, null, staff);
      logChannel = await create('staff-log', ChannelType.GuildText, staffCategory, staff);
      await create('staff-chat', ChannelType.GuildText, staffCategory, staff);
      await rules.send({ content: 'Welcome! Use the tool channels for deobfuscation. Do not share secrets or files you have no right to use. Results are not guaranteed.', allowedMentions: noMentions });
      await updates.send({ content: 'Bot release notes will be posted here automatically when configured.', allowedMentions: noMentions });
      await logChannel.send({ content: 'Started the server setup confirmed by the owner.', allowedMentions: noMentions });
      // Abort before touching the old layout if another administrator changed
      // the set of resources during provisioning. New resources are excluded.
      const [currentRoles, currentChannels] = await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
      const sameIds = (actual, expected) => {
        const a = [...actual.values()].filter(Boolean).map(x => x.id).sort();
        const b = expected.map(x => x.id).sort();
        return a.length === b.length && a.every((id, i) => id === b[i]);
      };
      if (!sameIds(currentRoles, [...plan.oldRoles, ...plan.preserved, ...createdRoles]) ||
          !sameIds(currentChannels, [...plan.oldChannels, ...createdChannels])) throw new Error('Channels or roles changed since the preview; run .set-up again.');
      // Hierarchy may change while resources are being provisioned. Never
      // expand the confirmed deletion set; only drop roles that became unsafe.
      const currentMe = await guild.members.fetchMe();
      if (!currentMe.permissions.has(PermissionFlagsBits.Administrator)) throw new Error('The bot lost Administrator permission.');
      const rolesToDelete = plan.oldRoles.map(role => currentRoles.get(role.id)).filter(role => canDeleteRole(role, guild.id, currentMe));
      const blockedAfterPreview = plan.oldRoles.length - rolesToDelete.length;
      const remainingBlocked = plan.blockedCount + blockedAfterPreview;
      // From this point the operation is destructive; if any action fails,
      // stop and report the partial state rather than claiming success.
      changed = true;
      for (const channel of plan.oldChannels.sort((a, b) => (a.type === ChannelType.GuildCategory) - (b.type === ChannelType.GuildCategory))) await channel.delete(reason);
      for (const role of rolesToDelete) await role.delete(reason);
      // Do not widen @everyone's global permissions while old channels still
      // exist: private old channels may have relied on the previous defaults.
      await guild.roles.everyone.edit({ permissions: publicPermissions, reason });
      await logChannel.send({ content: `✅ Setup complete. New roles: ${admin.name}, ${mod.name}, ${member.name}. Assign them manually. @everyone, ${plan.managedCount} managed roles and ${remainingBlocked} other roles were not deleted; review their permissions manually.`, allowedMentions: noMentions });
      await onCompleted(interaction.client).catch(() => {});
      await interaction.editReply('Setup complete. Review staff-log and assign roles manually.').catch(() => {});
    } catch (error) {
      let rollbackFailed = false;
      if (!changed) {
        for (const channel of [...createdChannels].reverse()) try { await channel.delete('Rollback of incomplete server setup'); } catch { rollbackFailed = true; }
        for (const role of [...createdRoles].reverse()) try { await role.delete('Rollback of incomplete server setup'); } catch { rollbackFailed = true; }
      }
      const message = changed ? '⚠️ Setup stopped after partial changes; inspect channels, roles and bot logs before retrying.' : rollbackFailed
        ? '⚠️ Old channel deletion did not start, but some new resources could not be rolled back; inspect the server.'
        : '⚠️ Old channel deletion did not start; new resources were rolled back.';
      console.error('Server setup failed:', error?.code || 'SETUP_FAILED');
      if (changed && logChannel) await logChannel.send({ content: message, allowedMentions: noMentions }).catch(() => {});
      await interaction.editReply(`${message}\n${error.message && /Channels or roles changed/.test(error.message) ? error.message : 'Check permissions and role hierarchy.'}`).catch(() => {});
    } finally { running = false; }
    return true;
  }
  return { prompt, interaction, isRunning: () => running };
}
module.exports = { createGuildSetup };
