'use strict';

// What the deployment thinks its settings are, printed once at startup.
//
// After an incident the first question is "did that variable actually take effect",
// and the answer cannot be "paste your secrets into chat". This prints presence and
// shape only: never a token, never a length, never a prefix of one. An operator
// reads a Railway log and sees whether the feature is on, without the log becoming
// the place the secret is stored.
const { pastefyConfig } = require('./pastefy');
const { linksPlan } = require('./result-links');
const { defaultPath } = require('./audit-log');
const { describeSafeMode } = require('./safe-mode');
const { describeSandbox } = require('./sandbox');

function flag(value, fallback = 'off') {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return fallback;
  if (['1', 'true', 'yes', 'on'].includes(text)) return 'on';
  return 'off';
}

function hostOf(endpoint) {
  try { return new URL(endpoint).host; } catch { return 'invalid'; }
}

/** One line per setting. `describeEnv()` with no argument reads `process.env`. */
function describeEnv(env = process.env) {
  const pastefy = pastefyConfig(env);
  const links = linksPlan(env);
  const auditPath = String(env.AUDIT_LOG_PATH || '').trim() || defaultPath();
  const lines = [
    `Discord token: ${env.DISCORD_TOKEN ? 'set' : 'MISSING — the bot cannot log in'}`,
    `Access: guild id fixed in config; extra users ${env.ALLOWED_USER_IDS ? 'restricted by ALLOWED_USER_IDS' : 'not restricted (owner + any guild member)'}`,
    pastefy
      ? `Pastefy: on (${hostOf(pastefy.endpoint)}, ${pastefy.visibility}${pastefy.tags.length ? `, tags: ${pastefy.tags.join(',')}` : ''}${pastefy.expireHours ? `, expires in ${pastefy.expireHours}h` : ''})`
      : 'Pastefy: off (PASTEFY_TOKEN not set)',
    links
      ? `Result links: on (${hostOf(links.provider === 'pastefy' ? links.pastefy.endpoint : links.raw.endpoint)}, ${links.provider}, ${links.source ? 'result + report' : 'report only'}${links.provider === 'raw' ? `, expires ${links.raw.expiration}` : ''})`
      : 'Result links: off — results are attachments only',
    `Audit log: ${auditPath} (cap ${Number.parseInt(env.AUDIT_LOG_MAX_BYTES, 10) > 0 ? `${Number.parseInt(env.AUDIT_LOG_MAX_BYTES, 10)} bytes` : '8 MiB'})`,
    `Message log channel: ${env.LOG_CHANNEL_ID ? 'set' : 'not set — the audit file is the only copy'}`,
    `Message log detail: content ${flag(env.LOG_MESSAGE_CONTENT, 'on')}, new messages ${flag(env.LOG_MESSAGES, 'off')}`,
    `Hostile alerts: ${env.ADMIN_ALERT_CHANNEL_ID ? 'go to ADMIN_ALERT_CHANNEL_ID' : "go to the owner's DMs"}`,
    `Sandbox: ${describeSandbox()}`,
    `Safe mode: ${describeSafeMode(env)}`,
    `Hostile uploads: ${String(env.HOSTILE_BLOCK || 'permanent').toLowerCase() === 'strikes' ? 'ladder (5m, 30m, permanent)' : 'permanent block of this bot for the account'}`,
    `Anti-raid: timeout ${flag(env.ANTI_RAID_AUTO_TIMEOUT)}, join monitoring ${flag(env.ANTI_RAID_JOIN_MONITOR)}`,
    `Health: ${env.PORT ? `GET /healthz on :${env.PORT}` : 'no HTTP port set'}`,
  ];
  return lines;
}

module.exports = { describeEnv };
