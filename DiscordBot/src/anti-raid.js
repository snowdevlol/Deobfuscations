'use strict';
const {textMessage} = require('./v2');

// Heuristics, not proof of a raid. No role/channel mutations or automatic bans.
function createAntiRaid({guildId, ownerId, autoTimeout=false, now=Date.now,
  windowMs=10000, spamThreshold=12, joinWindowMs=20000, joinThreshold=8, alertCooldownMs=60000}={}) {
  const messages = new Map(), lastAlerts = new Map();
  const joins = [], activeUsers = [];
  const alertedUsers = new Map();
  const maxTracked = 1000;
  function staff(member, id) {
    if (id === ownerId || id === member?.guild?.ownerId || typeof member?.permissions?.has !== 'function') return true;
    try { return ['Administrator','ManageGuild','ModerateMembers','ManageRoles','ManageChannels','ManageMessages','BanMembers','KickMembers'].some(p=>member.permissions.has(p)); }
    catch { return true; } // Don't punish when permissions cannot be established.
  }
  async function alert(guild, key, text, current) {
    if (current - (lastAlerts.get(key) ?? -Infinity) < alertCooldownMs) return;
    lastAlerts.set(key,current);
    // Avoid spraying untrusted content or identifying users via active mentions.
    const channels=[...(guild?.channels?.cache?.values?.() || [])].filter(c=>c.name==='staff-log' && typeof c.send==='function' && c.isTextBased?.());
    if (channels.length!==1) { console.warn('Anti-raid alert unavailable: staff-log channel not unique.'); return; }
    try { await channels[0].send(textMessage(text)); }
    catch { console.warn('Anti-raid alert delivery failed.'); }
  }
  async function onMessage(message) {
    if (!message || message.guildId!==guildId || message.author?.bot || !/^\d{5,20}$/.test(message.author?.id || '')) return;
    const id=message.author.id, current=now();
    if (staff(message.member,id)) return;
    while (activeUsers.length && current-activeUsers[0].time>=15000) activeUsers.shift();
    if (!activeUsers.some(item=>item.id===id)) activeUsers.push({id,time:current});
    if (activeUsers.length>20) activeUsers.shift();
    if (activeUsers.length>=20) {
      void alert(message.guild,'distributed','Anti-raid: 20 distinct non-staff accounts sent messages within 15 seconds. This may be normal traffic; review before acting.',current);
    }
    for (const [key, item] of messages) if (current-item.last >= windowMs) messages.delete(key);
    for (const [key, until] of alertedUsers) if (until<=current) alertedUsers.delete(key);
    let entry=messages.get(id);
    if (!entry) {
      if (messages.size>=maxTracked) return;
      entry={times:[],last:current}; messages.set(id,entry);
    }
    entry.last=current; entry.times=entry.times.filter(t=>current-t<windowMs); entry.times.push(current);
    if (entry.times.length<spamThreshold || alertedUsers.has(id) || alertedUsers.size>=maxTracked) return;
    alertedUsers.set(id,current+alertCooldownMs);
    // Timeout requires explicit operator opt-in, an inspectable, moderatable
    // non-staff member, and Discord's Moderate Members permission.
    let outcome='automatic timeout disabled or unavailable';
    if (autoTimeout && message.member && message.member.moderatable === true && typeof message.member.timeout==='function') {
      try { await message.member.timeout(5*60*1000,'Anti-raid: repeated message burst'); outcome='five-minute timeout applied'; }
      catch { outcome='timeout failed; check permissions and role hierarchy'; }
    }
    await alert(message.guild,'spam',`Anti-raid: repeated message burst detected for user ID ${id}; ${outcome}. Review the channel and context.`,current);
  }
  async function onJoin(member) {
    if (!member || member.guild?.id!==guildId || member.user?.bot || !/^\d{5,20}$/.test(member.id || '')) return;
    const current=now();
    while (joins.length && current-joins[0].time>=joinWindowMs) joins.shift();
    if (!joins.some(j=>j.id===member.id)) joins.push({id:member.id,time:current});
    if (joins.length>joinThreshold) joins.shift();
    if (joins.length>=joinThreshold) await alert(member.guild,'joins',`Anti-raid: ${joinThreshold} distinct accounts joined within ${joinWindowMs/1000} seconds. Review recent joins and server security.`,current);
  }
  return {onMessage,onJoin};
}
module.exports={createAntiRaid};
