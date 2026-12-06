'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

function positiveInteger(value, fallback, ceiling) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, ceiling);
}

/**
 * Optional captured request headers for script hosts, as a JSON object in
 * SCRIPT_HOST_HEADERS. Invalid input is ignored rather than fatal: a typo in an
 * optional setting must not stop the bot from starting.
 */
function headerObject(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [key, raw] of Object.entries(parsed)) {
      if (typeof raw === 'string' || typeof raw === 'number') out[key] = String(raw);
    }
    return out;
  } catch {
    return {};
  }
}

function csvSet(value) {
  return new Set(String(value || '').split(',').map((part) => part.trim()).filter(Boolean));
}

module.exports = {
  token: process.env.DISCORD_TOKEN || '',
  clientId: process.env.DISCORD_APPLICATION_ID || process.env.CLIENT_ID || '',
  // Only used to read a pack from a private repository; public ones need none.
  githubToken: process.env.GITHUB_TOKEN || '',
  // A pack zip that already sits on the host; `.emojis add 128` then needs no
  // attachment and no link.
  emojiPackPath: process.env.EMOJI_PACK_PATH || '',
  guildId: '1562196937506295928',
  ownerId: '1568317536465068124',
  welcomeChannelId: '1579183331717816501',
  memberRoleId: '1574207549115465819',
  updatesChannelId: String(process.env.UPDATES_CHANNEL_ID || '').trim(),
  // Where a hostile upload is reported. When this is unset the alert goes to the
  // owner's DMs — never to the channel the file arrived in, which is a channel the
  // submitter can read.
  adminAlertChannelId: String(process.env.ADMIN_ALERT_CHANNEL_ID || '').trim(),
  // Optional role to ping alongside the owner. An id, never a name.
  adminRoleId: /^\d{16,20}$/.test(String(process.env.ADMIN_ROLE_ID || '').trim())
    ? String(process.env.ADMIN_ROLE_ID).trim() : '',
  // Optional additional ID check; the exact username must also be uyk2.
  monitoredUserId: String(process.env.MONITORED_USER_ID || '').trim(),
  antiRaidAutoTimeout: process.env.ANTI_RAID_AUTO_TIMEOUT === '1',
  antiRaidJoinMonitor: process.env.ANTI_RAID_JOIN_MONITOR === '1',
  disableEnvLogger: process.env.DISABLE_ENV_LOGGER === '1',
  allowedGuildIds: csvSet(process.env.ALLOWED_GUILD_IDS),
  allowedUserIds: csvSet(process.env.ALLOWED_USER_IDS),
  maxInputBytes: positiveInteger(process.env.MAX_INPUT_BYTES, 4 * 1024 * 1024, 8 * 1024 * 1024),
  maxOutputBytes: positiveInteger(process.env.MAX_OUTPUT_BYTES, 8 * 1024 * 1024, 16 * 1024 * 1024),
  processTimeoutMs: positiveInteger(process.env.PROCESS_TIMEOUT_MS, 150000, 180000),
  // Runtime execution can hang on tamper loops. Bound .dump's whole job
  // separately so it cannot occupy the single queue worker for minutes.
  dumpTimeoutMs: positiveInteger(process.env.DUMP_TIMEOUT_MS, 30000, 120000),
  userCooldownMs: Math.max(120000, positiveInteger(process.env.USER_COOLDOWN_MS, 120000, 300000)),
  maxQueuedJobs: positiveInteger(process.env.MAX_QUEUED_JOBS, 20, 100),
  queueTimeoutMs: positiveInteger(process.env.QUEUE_TIMEOUT_MS, 300000, 900000),
  scriptHostHeaders: headerObject(process.env.SCRIPT_HOST_HEADERS),
  // The PlaceId a script-host request claims. Empty means "use the default".
  scriptHostRobloxId: /^\d{5,20}$/.test(String(process.env.SCRIPT_HOST_ROBLOX_ID || '').trim())
    ? String(process.env.SCRIPT_HOST_ROBLOX_ID).trim() : '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  geminiEndpoint: process.env.GEMINI_ENDPOINT || 'https://generativelanguage.googleapis.com/v1beta/models',
};
