'use strict';

const { escapeMarkdown } = require('discord.js');
const { card, cardMessage } = require('./card');

// The member list is paginated through the REST API, not the potentially
// incomplete gateway cache. Reconciliation also repairs roles removed while
// the bot was offline; Discord's single-role PUT is idempotent.
function createMemberWelcome({ client, guildId, channelId, roleId, log = console, delay = ms => new Promise(resolve => setTimeout(resolve, ms)), intervalMs = 60 * 60 * 1000 }) {
  let scanning = false;
  let timer = null;
  let stopped = false;
  const code = error => /^[A-Za-z0-9_.-]{1,40}$/.test(String(error?.code || '')) ? error.code : 'unknown';
  function inGuild(member) { return member?.guild?.id === guildId; }

  async function giveRole(member) {
    if (!inGuild(member) || !member.roles?.cache || member.roles.cache.has(roleId)) return false;
    await member.roles.add(roleId, 'Automatic member role');
    return true;
  }

  async function announce(member, joined) {
    if (!inGuild(member)) return;
    const channel = await client.channels.fetch(channelId);
    if (!channel || channel.guildId !== guildId || typeof channel.send !== 'function') throw new Error('Welcome channel unavailable');
    // Never interpolate untrusted names into a mention; goodbye does not ping.
    const id = String(member.id || member.user?.id || '');
    if (!/^\d{5,20}$/.test(id)) throw new Error('Invalid member ID');
    const name = escapeMarkdown(String(member.user?.globalName || member.user?.username || 'A member').replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').slice(0, 80));
    const payload = cardMessage([card({
      title: joined ? 'Welcome!' : 'Member left',
      tone: joined ? 'done' : 'info',
      lead: joined ? `Welcome <@${id}>! We are glad you joined the server.` : `**${name}** has left the server. Goodbye!`,
    })]);
    payload.allowedMentions = { parse: [], users: joined ? [id] : [] };
    await channel.send(payload);
  }

  async function onJoin(member) {
    if (!inGuild(member)) return;
    // A missing role permission must not suppress the welcome (or vice versa).
    await Promise.all([
      giveRole(member).catch(error => log.warn(`Member role assignment failed: ${code(error)}`)),
      announce(member, true).catch(error => log.warn(`Welcome message failed: ${code(error)}`)),
    ]);
  }
  async function onLeave(member) {
    if (!inGuild(member)) return;
    await announce(member, false).catch(error => log.warn(`Goodbye message failed: ${code(error)}`));
  }

  async function reconcile() {
    if (scanning || stopped) return;
    scanning = true;
    let assigned = 0, failed = 0;
    try {
      const guild = await client.guilds.fetch(guildId);
      await guild.members.fetchMe();
      const role = await guild.roles.fetch(roleId);
      if (!role || !role.editable) throw new Error('Member role is missing or not manageable');
      let after = '0';
      while (!stopped) {
        const page = await guild.members.list({ limit: 1000, after });
        if (!page.size) break;
        let lastId = after;
        for (const member of page.values()) {
          if (stopped) break;
          lastId = member.id;
          if (!member.roles?.cache || member.roles.cache.has(roleId)) continue;
          try { if (await giveRole(member)) assigned++; }
          catch (error) { failed++; log.warn(`Member role assignment failed: ${code(error)}`); }
          await delay(150);
        }
        if (page.size < 1000 || lastId === after) break;
        after = lastId;
      }
      log.log(`Member role scan: ${assigned} assigned, ${failed} failed${stopped ? ' (stopped)' : ''}.`);
    } catch (error) {
      log.warn(`Member role scan failed: ${code(error)}. Check Server Members Intent, Manage Roles, and role hierarchy.`);
    } finally { scanning = false; }
  }
  function start() {
    if (timer || stopped) return;
    void reconcile();
    timer = setInterval(() => { void reconcile(); }, intervalMs);
    timer.unref?.();
  }
  function stop() { stopped = true; if (timer) clearInterval(timer); timer = null; }
  return { onJoin, onLeave, reconcile, start, stop };
}
module.exports = { createMemberWelcome };
