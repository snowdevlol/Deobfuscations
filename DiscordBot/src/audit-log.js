'use strict';

// An append-only trail of what the bot was asked to do and what it refused.
//
// This exists because "someone tried and I could not tell who" is not an answer:
// the identity of a submitter has to outlive the message, a restart and a
// redeploy. Every record is one JSON line, so a partial file is still readable up
// to the last complete line.
//
// Two rules, both of them about not making a bad situation worse:
//
//   * a credential is never written. Every string in an event is passed through
//     `credential-scrub` and clipped, so an upload that *contains* a token cannot
//     put it back into a log that an operator will paste somewhere;
//   * the log is bounded. It rotates once at `maxBytes` (the previous file is kept
//     as `<file>.1`), because a full disk stops the bot as effectively as an
//     attacker would.
const fs = require('node:fs');
const path = require('node:path');

const { scrubCredentials } = require('./credential-scrub');

const MAX_FIELD = 400;
const MAX_DEPTH = 4;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;

function sanitize(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const scrubbed = scrubCredentials(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
    return scrubbed.length <= MAX_FIELD ? scrubbed : `${scrubbed.slice(0, MAX_FIELD)}…`;
  }
  if (Array.isArray(value)) {
    if (depth >= MAX_DEPTH) return `[${value.length} items]`;
    return value.slice(0, 50).map(item => sanitize(item, depth + 1));
  }
  if (typeof value === 'object') {
    if (depth >= MAX_DEPTH) return '[object]';
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      // A token field is dropped by name before its value is even looked at.
      if (/^(?:token|authorization|password|secret|cookie)$/i.test(key)) { out[key] = '[removed]'; continue; }
      out[key] = sanitize(item, depth + 1);
    }
    return out;
  }
  return String(value);
}

function defaultPath() {
  return String(process.env.AUDIT_LOG_PATH || '').trim()
    || path.join(process.env.AUDIT_DIR || path.join(process.cwd(), 'data'), 'audit.jsonl');
}

/**
 * @param {object} options
 * @param {string} [options.filePath]
 * @param {number} [options.maxBytes]
 * @param {() => number} [options.now]
 */
function createAuditLog({ filePath = defaultPath(), maxBytes = DEFAULT_MAX_BYTES, now = Date.now } = {}) {
  let disabled = false;

  function rotateIfNeeded() {
    try {
      const stat = fs.statSync(filePath);
      if (stat.size < maxBytes) return;
      fs.renameSync(filePath, `${filePath}.1`);
    } catch { /* no file yet, or no permission to rotate: appending is still tried */ }
  }

  /** Append one event. Never throws: an audit failure must not fail a command. */
  function record(type, fields = {}) {
    if (disabled || typeof type !== 'string' || !type) return false;
    const line = JSON.stringify({ at: new Date(now()).toISOString(), type, ...sanitize(fields) });
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
      rotateIfNeeded();
      fs.appendFileSync(filePath, `${line}\n`, { mode: 0o600 });
      return true;
    } catch (error) {
      // Reported once per process, and the log stays disabled after that rather
      // than throwing on every command.
      disabled = true;
      console.error('Audit log unavailable:', error.code || 'write-failed');
      return false;
    }
  }

  /** The last `count` events, newest last. Unreadable lines are skipped. */
  function tail(count = 20) {
    const wanted = Math.max(1, Math.min(200, Number.isSafeInteger(count) ? count : 20));
    let text = '';
    try { text = fs.readFileSync(filePath, 'utf8'); } catch { return []; }
    const events = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try { events.push(JSON.parse(line)); } catch { /* a torn last line is not an event */ }
    }
    return events.slice(-wanted);
  }

  /** `{events, bytes, path}` without leaking anything about the content. */
  function stats() {
    try {
      const stat = fs.statSync(filePath);
      return { events: tail(200).length, bytes: stat.size, path: filePath };
    } catch {
      return { events: 0, bytes: 0, path: filePath };
    }
  }

  return { record, tail, stats, filePath };
}

/** One line per event, for `.audit` in Discord: time, type, then the fields. */
function formatEvent(event) {
  if (!event || typeof event !== 'object') return '';
  const when = typeof event.at === 'string' ? event.at.replace('T', ' ').replace(/\.\d+Z$/, 'Z') : '?';
  const rest = Object.entries(event)
    .filter(([key]) => key !== 'at' && key !== 'type')
    .map(([key, value]) => `${key}=${typeof value === 'object' ? JSON.stringify(value) : value}`)
    .join(' ');
  return `${when} ${event.type}${rest ? ` ${rest}` : ''}`;
}

module.exports = { createAuditLog, formatEvent, sanitize, defaultPath, MAX_FIELD, DEFAULT_MAX_BYTES };
