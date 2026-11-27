'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ID = /^[0-9]{5,20}$/;
const MAX_DURATION = 365 * 24 * 60 * 60 * 1000;
function parseDuration(text) {
  const match = /^(?:(\d{1,4})\s*)?(h|hour|hours|d|day|days|w|week|weeks)$/i.exec(String(text).trim());
  if (!match) return null;
  const count = match[1] ? Number(match[1]) : 1;
  const unit = match[2].toLowerCase()[0];
  const ms = count * ({h:3600000, d:86400000, w:604800000})[unit];
  return ms > 0 && ms <= MAX_DURATION ? ms : null;
}
function parseAccessCommand(text) {
  const match = /^\.(premium|ban|unban)(?:\s+([\s\S]*))?$/i.exec(String(text || '').trim());
  if (!match) return null;
  const action = match[1].toLowerCase();
  const tokens = (match[2] || '').trim().split(/\s+/).filter(Boolean);
  const targetToken = tokens.shift() || '';
  const mention = /^<@!?(\d{5,20})>$/.exec(targetToken);
  const target = targetToken.toLowerCase() === 'everyone' ? 'everyone' : mention ? mention[1] : ID.test(targetToken) ? targetToken : null;
  if (!target || (action !== 'premium' && target === 'everyone')) return {error:true};
  if (action === 'unban') return tokens.length ? {error:true} : {action,target};
  if (action === 'premium' && tokens.length === 1 && tokens[0].toLowerCase() === 'off') return {action,target,remove:true};
  const duration = parseDuration(tokens.join(' '));
  if (!duration) return {error:true};
  return {action,target,duration};
}
function createAccessStore(file = process.env.ACCESS_STATE_PATH || path.resolve(__dirname, '../data/access-control.json')) {
  function read() {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); }
    catch (e) { if (e.code === 'ENOENT') return {version:1, everyone:0, premium:{}, bans:{}}; throw e; }
    const state = JSON.parse(raw);
    const validMap = map => map && typeof map === 'object' && !Array.isArray(map) && Object.entries(map).every(([k,v]) => ID.test(k) && Number.isSafeInteger(v) && v >= 0);
    if (!state || state.version !== 1 || !Number.isSafeInteger(state.everyone) || state.everyone < 0 || !validMap(state.premium) || !validMap(state.bans) || (state.monitorEnabled !== undefined && typeof state.monitorEnabled !== 'boolean')) throw new Error('Invalid access state');
    return state;
  }
  function write(state) {
    fs.mkdirSync(path.dirname(file), {recursive:true});
    const temp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    try { fs.writeFileSync(temp, JSON.stringify(state), {mode:0o600, flag:'wx'}); fs.renameSync(temp,file); }
    finally { try { fs.unlinkSync(temp); } catch {} }
  }
  function status(user, now = Date.now()) {
    if (!ID.test(String(user))) return {bannedUntil:0, premiumUntil:0};
    const state = read();
    return {bannedUntil: state.bans[user] > now ? state.bans[user] : 0,
      premiumUntil: Math.max(state.everyone > now ? state.everyone : 0, state.premium[user] > now ? state.premium[user] : 0)};
  }
  function apply(command, now = Date.now()) {
    const state = read();
    // Prune old entries during mutations; no arbitrary eviction of active bans.
    for (const map of [state.premium,state.bans]) for (const [id, expiry] of Object.entries(map)) if (expiry <= now) delete map[id];
    const expiry = now + (command.duration || 0);
    if (command.action === 'premium') {
      if (command.target === 'everyone') state.everyone = command.remove ? 0 : expiry;
      else if (command.remove) delete state.premium[command.target];
      else state.premium[command.target] = expiry;
    } else if (command.action === 'ban') state.bans[command.target] = expiry;
    else if (command.action === 'unban') delete state.bans[command.target];
    else throw new Error('Invalid action');
    write(state);
    return expiry;
  }
  function isMonitorEnabled() { return read().monitorEnabled !== false; }
  function setMonitorEnabled(enabled) {
    if (typeof enabled !== 'boolean') throw new Error('Invalid monitor setting');
    const state = read(); state.monitorEnabled = enabled; write(state);
  }
  return {status,apply,isMonitorEnabled,setMonitorEnabled};
}
module.exports = {parseDuration,parseAccessCommand,createAccessStore};
