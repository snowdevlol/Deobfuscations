'use strict';

/**
 * Turns a hostile-file finding into the message an operator sees: who sent it,
 * what it tried to do, and where the stored copy is.
 *
 * Mentions are explicit. Every announcement pings the owner and, when one is
 * configured, the admin role plus the submitter, and nothing else — a report
 * that could resolve to `@everyone` is a second incident.
 */

const { escapeMarkdown } = require('discord.js');
const { card, cardMessage, fact, block } = require('./card');

const MAX_FINDINGS = 5;
const MAX_EVIDENCE_PER_FINDING = 2;

function clip(value, limit = 120) {
  const text = escapeMarkdown(String(value ?? '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim());
  return text.length <= limit ? text : `${text.slice(0, limit)}…`;
}

function formatBytes(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) return 'unknown size';
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * @param {object} input
 * @param {object} input.scan      result of scanHostileSource
 * @param {string} input.userId    submitter id
 * @param {string} [input.userTag] submitter name, already resolved by the caller
 * @param {string} [input.fileName]
 * @param {number} [input.bytes]
 * @param {string} [input.channelId]
 * @param {object} [input.quarantine] result of quarantineSource
 * @param {string} [input.ownerId]
 * @param {string} [input.roleId]
 */
function buildHostileAlert({ scan, reportOnly = false, userId, userTag, fileName, bytes, channelId, quarantine, ownerId, roleId }) {
  const mentions = [];
  if (ownerId) mentions.push(`<@${ownerId}>`);
  if (roleId) mentions.push(`<@&${roleId}>`);

  // The alert is the same card as every other message: heading, who and what,
  // the findings as a quoted block, then what was done about it.
  const facts = [
    fact('Submitted by:', `<@${userId || '0'}>${userTag ? ` (${clip(userTag, 60)})` : ''}${channelId ? ` in <#${channelId}>` : ''}`),
    fact('File:', `\`${clip(fileName || 'input.lua', 80)}\` (${formatBytes(bytes)})`),
  ];
  if (quarantine?.sha256) facts.push(fact('SHA-256:', `\`${quarantine.sha256}\``));

  const findings = (scan?.findings ?? []).slice(0, MAX_FINDINGS).map((finding) => {
    const lines = [`• **${clip(finding.category, 60)}** (${clip(finding.severity, 12)}) — ${clip(finding.detail, 100)}`];
    for (const evidence of (finding.evidence ?? []).slice(0, MAX_EVIDENCE_PER_FINDING)) {
      lines.push(`  - line ${evidence.line}: \`${clip(evidence.snippet, 120)}\``);
    }
    return lines.join('\n');
  });

  facts.push(fact('Stored for review:', quarantine?.stored
    ? `\`${clip(quarantine.id, 80)}\` — the file was saved and ${reportOnly ? 'the job continued with host access withheld' : 'was not executed on the host'}.`
    : 'no — the copy could not be written; the details above are all the evidence.'));

  const title = reportOnly ? 'Hostile-shaped upload — reported, not refused' : 'Hostile file detected';
  const caution = reportOnly
    ? 'Detection is static and this bot is running with `HOSTILE_SCREEN=report`: the file was screened, stored and reported, and the job was allowed to continue. The sandbox still gives it no host access.'
    : 'Detection is static. The sandbox never gives a target real file access, so nothing on disk was changed.';

  return {
    payload: cardMessage([card({
      title,
      tone: 'warn',
      lead: mentions.length ? mentions.join(' ') : null,
      facts,
      blocks: [
        block('What it tried to do', findings.join('\n') || '• no finding was recorded'),
        block('Caution', caution),
      ],
    })]),
    allowedMentions: {
      parse: [],
      users: [ownerId, userId].filter(Boolean),
      roles: roleId ? [roleId] : [],
    },
  };
}

/**
 * One alert per submitter and file hash per window: a loop of the same hostile
 * upload should not become a spam channel for the very people who need to read
 * it.
 */
function createAlertDeduper({ ttlMs = 10 * 60 * 1000, now = () => Date.now() } = {}) {
  const seen = new Map();
  return {
    /** @returns {boolean} true when this alert should be sent */
    shouldSend(userId, sha256) {
      const key = `${userId || 'unknown'}:${sha256 || 'no-hash'}`;
      const previous = seen.get(key);
      const stamp = now();
      for (const [entryKey, entryTime] of seen) {
        if (stamp - entryTime > ttlMs) seen.delete(entryKey);
      }
      if (previous !== undefined && stamp - previous <= ttlMs) return false;
      seen.set(key, stamp);
      return true;
    },
    get size() { return seen.size; },
  };
}

/** Short line for the submitter; states what happened without pinging anyone. */
function submitterNotice(scan, quarantine) {
  const what = scan?.verdict === 'hostile' ? 'hostile' : 'suspicious';
  return [
    `This file was flagged as **${what}** (${scan?.findings?.map((f) => f.category).join(', ') || 'unknown'}).`,
    quarantine?.stored
      ? 'A copy was stored for review and the administrators were notified.'
      : 'The administrators were notified.',
    'Nothing was analysed and no output was produced.',
  ].join(' ');
}

module.exports = { buildHostileAlert, createAlertDeduper, submitterNotice, formatBytes };
