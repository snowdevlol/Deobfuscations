'use strict';

const UPDATE_TOPIC = 'deobf-bot:deployment-updates:v1';
// A release is deliberately authored, not inferred from a deployment SHA.
// Changing notes requires a new ID so restarts and redeploys do not repost it.
const fs = require('node:fs');
const path = require('node:path');
const { textMessage } = require('./v2');
function loadNotes() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../release-notes.json'), 'utf8')); }
  catch { return null; }
}
function validNotes(notes) {
  const validId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id);
  if (!notes || !validId(notes.id) ||
      (notes.replaces !== undefined && (!validId(notes.replaces) || notes.replaces === notes.id)) ||
      typeof notes.title !== 'string' || !notes.title.trim() || notes.title.length > 252) return false;
  return ['new', 'fixed', 'removed'].every(key => Array.isArray(notes[key]) &&
    notes[key].every(item => typeof item === 'string' && item.trim() && !/[\r\n]/.test(item)) &&
    notes[key].map(item => `• ${item}`).join('\n').length <= 1024) &&
    ['new', 'fixed', 'removed'].some(key => notes[key].length);
}
async function announceDeployment(client, guildId, notes = loadNotes(), { channelId = '' } = {}) {
  if (!validNotes(notes)) return { status: 'no-release-notes' };
  if (!client.user?.id) return { status: 'no-user' };
  const guild = await client.guilds.fetch(guildId);
  const channels = await guild.channels.fetch();
  // Explicit ID wins; otherwise prefer a unique topic marker, then a unique
  // channel literally named updates. Ambiguity fails closed, never guess.
  if (channelId && !/^\d{16,20}$/.test(channelId)) return {status:'invalid-channel-id'};
  const eligible = [...channels.values()].filter(c => c && (c.type === undefined || c.type === 0 || c.type === 5)
    && c.isTextBased?.() && c.messages?.fetch && typeof c.send === 'function');
  let candidates;
  if (channelId) candidates = eligible.filter(c => c.id === channelId);
  else {
    candidates = eligible.filter(c => c.topic === UPDATE_TOPIC);
    if (!candidates.length) candidates = eligible.filter(c => c.name === 'updates');
  }
  if (candidates.length !== 1) return { status: 'no-unique-channel' };
  const channel = candidates[0], marker = `[deobf-deployment:${notes.id}]`;
  const history = await channel.messages.fetch({ limit: 100 });
  // Search both V2 components and the legacy embed/content marker so upgrades
  // do not announce an old release twice after restart.
  const hasMarker = (node, wanted) => {
    if (!node || typeof node !== 'object') return false;
    const value = typeof node.toJSON === 'function' ? node.toJSON() : node;
    if (typeof value.content === 'string' && value.content.includes(wanted)) return true;
    return Array.isArray(value.components) && value.components.some(child => hasMarker(child, wanted));
  };
  const ownMessages = [...history.values()].filter(m => m.author?.id === client.user.id);
  if (ownMessages.some(m => m.content?.includes(marker) || m.embeds?.some(embed => embed.footer?.text === marker)
      || m.components?.some(component => hasMarker(component, marker)))) return { status: 'already-posted' };
  const sections = [['new', 'New'], ['fixed', 'Fixed'], ['removed', 'Removed']].map(([key, name]) =>
    `## ${name}\n${notes[key].length ? notes[key].map(item => `• ${item}`).join('\n') : 'None in this release.'}`);
  const payload = textMessage(`# 📢 ${notes.title}\n\n${sections.join('\n\n')}\n\n-# ${marker}`);
  if (notes.replaces) {
    const oldMarker = `[deobf-deployment:${notes.replaces}]`;
    // Only replace a unique, bot-authored V2 announcement in this channel.
    const previous = ownMessages.filter(m => m.components?.some(component => hasMarker(component, oldMarker)));
    if (previous.length > 1) return { status: 'ambiguous-replacement' };
    if (previous.length === 1) {
      await previous[0].edit(payload);
      return { status: 'updated' };
    }
  }
  await channel.send(payload);
  return { status: 'posted' };
}
// Transient Discord failures should not require a full bot restart. Retries
// still check history before sending; stop() cancels any scheduled attempt.
function startDeploymentAnnouncements(client, guildId, { announce = announceDeployment,
  retryDelayMs = 30000, maxAttempts = 4, onError = () => {}, onStatus = () => {} } = {}) {
  let stopped = false, timer, attempts = 0;
  async function run() {
    if (stopped) return;
    attempts++;
    let retry = false;
    try {
      const result = await announce(client, guildId);
      onStatus(result?.status || 'unknown');
      retry = ['no-user', 'no-unique-channel', 'ambiguous-replacement'].includes(result?.status);
    } catch (error) { onError(error); retry = true; }
    if (retry && !stopped && attempts < maxAttempts) {
      timer = setTimeout(run, retryDelayMs * (2 ** (attempts - 1)));
      timer.unref?.();
    }
  }
  void run();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}
module.exports = { UPDATE_TOPIC, validNotes, announceDeployment, startDeploymentAnnouncements };
