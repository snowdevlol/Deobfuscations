'use strict';

/**
 * Keeps a copy of a submitted file that was flagged as hostile, so an operator
 * can inspect exactly what was sent instead of taking the detection report on
 * trust.
 *
 * Files land under `data/quarantine`, which the repository ignores: this is
 * runtime evidence, not source. Nothing here is ever executed, and the copy is
 * written read-only so it cannot be run from that directory by accident.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DIR = path.join(__dirname, '../data/quarantine');
const MAX_STORED_BYTES = 8 * 1024 * 1024;

function quarantineDir(override) {
  return override || process.env.QUARANTINE_DIR || DEFAULT_DIR;
}

function safeName(name) {
  const base = path.basename(String(name || 'input.lua')).replace(/[^\w.-]+/g, '_').slice(-80);
  return base && base !== '.' && base !== '..' ? base : 'input.lua';
}

/**
 * @returns {{stored:boolean, id?:string, file?:string, sha256?:string, reason?:string}}
 */
function quarantineSource({ source, name, userId, guildId, channelId, scan, messageId, now = new Date(), dir } = {}) {
  const buffer = Buffer.isBuffer(source) ? source : Buffer.from(String(source ?? ''), 'utf8');
  if (!buffer.length) return { stored: false, reason: 'empty' };
  if (buffer.length > MAX_STORED_BYTES) return { stored: false, reason: 'too-large' };

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const id = `${stamp}-${sha256.slice(0, 12)}`;
  const root = quarantineDir(dir);

  try {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    // Two uploads of the same bytes can land in the same millisecond. Each one
    // is still a separate event, so a collision takes the next free suffix
    // instead of losing the second copy.
    let file = path.join(root, `${id}-${safeName(name)}`);
    let uniqueId = id;
    for (let attempt = 2; ; attempt += 1) {
      try {
        // 0o400: readable for review, not writable, and never executable.
        fs.writeFileSync(file, buffer, { mode: 0o400, flag: 'wx' });
        break;
      } catch (error) {
        if (error.code !== 'EEXIST' || attempt > 20) throw error;
        uniqueId = `${id}-${attempt}`;
        file = path.join(root, `${uniqueId}-${safeName(name)}`);
      }
    }
    const manifest = {
      id: uniqueId,
      sha256,
      bytes: buffer.length,
      originalName: safeName(name),
      submittedBy: userId ? String(userId) : null,
      guildId: guildId ? String(guildId) : null,
      channelId: channelId ? String(channelId) : null,
      messageId: messageId ? String(messageId) : null,
      receivedAt: now.toISOString(),
      verdict: scan?.verdict ?? 'unknown',
      severity: scan?.severity ?? 'unknown',
      findings: (scan?.findings ?? []).map((finding) => ({
        id: finding.id,
        category: finding.category,
        severity: finding.severity,
        detail: finding.detail,
        evidence: finding.evidence,
      })),
      note: 'Stored by the bot for review. Never executed from this directory.',
    };
    fs.writeFileSync(path.join(root, `${uniqueId}.json`), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o400, flag: 'wx' });
    return { stored: true, id: uniqueId, file, sha256, bytes: buffer.length };
  } catch (error) {
    return { stored: false, reason: error.code || 'write-failed' };
  }
}

module.exports = { quarantineSource, quarantineDir, safeName, MAX_STORED_BYTES };
