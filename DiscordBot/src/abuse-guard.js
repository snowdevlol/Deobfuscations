'use strict';

/**
 * Self-protection for the command surface.
 *
 * The bot is shared, so one account that keeps probing it — spamming commands,
 * feeding the parser garbage, asking it to fetch internal addresses, or
 * uploading hostile code — costs everyone else. The guard is deliberately
 * boring and predictable:
 *
 *   strike 1 → 5 minutes without commands
 *   strike 2 → 30 minutes
 *   strike 3 → permanent
 *
 * It never deletes anything and it never touches Discord permissions: the
 * "ban" is this bot refusing the account's commands. An administrator can lift
 * it with `.guard reset @member`. Strikes lapse after a week without a new
 * violation, so an honest mistake does not accumulate forever; a permanent ban
 * does not lapse and only `.guard reset` clears it.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ID = /^[0-9]{5,20}$/;

const LADDER = Object.freeze([
  Object.freeze({ strike: 1, ms: 5 * 60 * 1000 }),
  Object.freeze({ strike: 2, ms: 30 * 60 * 1000 }),
  Object.freeze({ strike: 3, ms: 0 }), // 0 means permanent
]);

/** A week without a violation forgets the earlier strikes. */
const STRIKE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * How much of one kind of abuse is tolerated inside one window before it counts
 * as a violation. `flood` sits above what a person doing real work needs even
 * with the per-user cooldown switched off; the rest count hostile intent, not
 * clumsiness.
 */
const DEFAULT_LIMITS = Object.freeze({
  flood: 12,
  'invalid-command': 6,
  'unsafe-input': 3,
  oversized: 3,
  'hostile-upload': 1,
});

const REASONS = Object.freeze(Object.keys(DEFAULT_LIMITS));

function emptyState() {
  return { version: 1, users: {} };
}

function validEntry(entry) {
  return entry && typeof entry === 'object' && !Array.isArray(entry)
    && Number.isSafeInteger(entry.strikes) && entry.strikes >= 0
    && Number.isSafeInteger(entry.lastAt) && entry.lastAt >= 0
    && typeof entry.permanent === 'boolean'
    && Number.isSafeInteger(entry.mutedUntil) && entry.mutedUntil >= 0
    && (entry.reason === null || typeof entry.reason === 'string');
}

function validState(state) {
  if (!state || typeof state !== 'object' || state.version !== 1) return false;
  if (!state.users || typeof state.users !== 'object' || Array.isArray(state.users)) return false;
  return Object.entries(state.users).every(([id, entry]) => ID.test(id) && validEntry(entry));
}

/**
 * Strikes are only counted while they are fresh; a permanent flag never expires.
 * Kept as a pure function so the ladder can be tested without a store.
 */
function ladderFor(strikes, now, lastAt, { ttlMs = STRIKE_TTL_MS, ladder = LADDER } = {}) {
  const fresh = Number.isSafeInteger(lastAt) && now - lastAt <= ttlMs ? strikes : 0;
  return ladder.find(step => step.strike === fresh + 1) || ladder[ladder.length - 1];
}

function createAbuseGuard({
  file = process.env.ABUSE_STATE_PATH || path.resolve(__dirname, '../data/abuse-guard.json'),
  now = () => Date.now(),
  ladder = LADDER,
  strikeTtlMs = STRIKE_TTL_MS,
} = {}) {
  function read() {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return emptyState(); throw error; }
    const state = JSON.parse(raw);
    if (!validState(state)) throw new Error('Invalid guard state');
    return state;
  }

  function write(state) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${crypto.randomBytes(8).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
      fs.renameSync(temp, file);
    } finally {
      try { fs.unlinkSync(temp); } catch { /* the rename already moved it */ }
    }
  }

  /** Read-only view: current strikes, mute and the reason of the last violation. */
  function status(userId) {
    const id = String(userId ?? '');
    if (!ID.test(id)) return { strikes: 0, mutedUntil: 0, permanent: false, reason: null, lastAt: null };
    const entry = read().users[id];
    if (!entry) return { strikes: 0, mutedUntil: 0, permanent: false, reason: null, lastAt: null };
    const current = now();
    const strikes = current - entry.lastAt <= strikeTtlMs ? entry.strikes : 0;
    return {
      strikes,
      mutedUntil: entry.permanent ? 0 : (entry.mutedUntil > current ? entry.mutedUntil : 0),
      permanent: entry.permanent,
      reason: strikes ? entry.reason : null,
      lastAt: entry.lastAt,
    };
  }

  /** What the message handler asks before running a command. */
  function blocked(userId) {
    const state = status(userId);
    if (state.permanent) return { blocked: true, permanent: true, remainingMs: 0, strike: state.strikes, reason: state.reason };
    const remaining = Math.max(0, state.mutedUntil - now());
    return { blocked: remaining > 0, permanent: false, remainingMs: remaining, strike: state.strikes, reason: state.reason };
  }

  /**
   * Record one violation and apply the next rung of the ladder.
   * @returns {{strike:number, action:'temporary'|'permanent', mutedUntil:number, remainingMs:number, reason:string|null, escalated:boolean}}
   */
  function record(userId, { reason = null, detail = null, permanent: forcePermanent = false } = {}) {
    const id = String(userId ?? '');
    if (!ID.test(id)) throw new Error('Invalid user id');
    const current = now();
    const state = read();
    const previous = state.users[id];
    const fresh = previous && current - previous.lastAt <= strikeTtlMs ? previous.strikes : 0;
    // `permanent: true` is used for an attack (a hostile upload), where the ladder's
    // first rung — five minutes — would be the attacker's best-case outcome.
    const strikes = forcePermanent
      ? ladder.length
      : Math.min(previous?.permanent ? ladder.length : fresh + 1, ladder.length);
    const step = ladder.find(entry => entry.strike === strikes) || ladder[ladder.length - 1];
    const permanent = step.ms === 0;
    const entry = {
      strikes,
      permanent,
      mutedUntil: permanent ? 0 : current + step.ms,
      reason: typeof reason === 'string' && /^[a-z-]{1,32}$/.test(reason) ? reason : null,
      lastAt: current,
    };
    if (typeof detail === 'string' && /^[A-Za-z0-9_.:-]{1,40}$/.test(detail)) entry.detail = detail;
    state.users[id] = entry;
    write(state);
    return {
      strike: strikes,
      action: permanent ? 'permanent' : 'temporary',
      mutedUntil: entry.mutedUntil,
      remainingMs: permanent ? 0 : step.ms,
      reason: entry.reason,
      escalated: Boolean(previous && previous.strikes >= 1),
    };
  }

  /** Lift a mute or a permanent ban and forget the strikes. */
  function reset(userId) {
    const id = String(userId ?? '');
    if (!ID.test(id)) throw new Error('Invalid user id');
    const state = read();
    const existed = Boolean(state.users[id]);
    if (existed) { delete state.users[id]; write(state); }
    return { ok: true, existed };
  }

  /** Counts for `.guard status`; bounded, so a large state cannot flood a reply. */
  function summary() {
    const current = now();
    const users = Object.values(read().users);
    let muted = 0;
    let permanent = 0;
    for (const entry of users) {
      if (entry.permanent) permanent += 1;
      else if (entry.mutedUntil > current) muted += 1;
    }
    return { tracked: users.length, muted, permanent };
  }

  return { status, blocked, record, reset, summary };
}

/**
 * Sliding-window counter that decides when repeated behaviour is a violation.
 *
 * It is separate from the store so the thresholds can be tuned and tested
 * without touching disk, and it forgets a burst once it has fired: one long
 * attack is one strike, not one per message.
 */
function createAbuseDetector({ now = () => Date.now(), windowMs = 60000, limits = DEFAULT_LIMITS, maxTracked = 5000 } = {}) {
  const counts = new Map(); // userId -> {kind -> [timestamps]}

  function prune(entry, current) {
    for (const [kind, times] of Object.entries(entry)) {
      const fresh = times.filter(time => current - time < windowMs);
      if (fresh.length) entry[kind] = fresh; else delete entry[kind];
    }
    return entry;
  }

  /**
   * @returns {null | string} the reason (a key of `limits`) once the threshold is
   * crossed, otherwise null. The counter for that reason is cleared so the same
   * burst cannot count twice.
   */
  function observe(userId, kind) {
    const id = String(userId ?? '');
    const limit = Number(limits[kind]);
    if (!ID.test(id) || !Number.isInteger(limit) || limit <= 0) return null;
    const current = now();
    let entry = counts.get(id);
    if (!entry) {
      if (counts.size >= maxTracked) counts.delete(counts.keys().next().value);
      entry = {};
      counts.set(id, entry);
    }
    prune(entry, current);
    const times = entry[kind] || [];
    times.push(current);
    entry[kind] = times;
    if (times.length < limit) return null;
    delete entry[kind];
    return kind;
  }

  /** Test seam and `.guard status` helper. */
  function countOf(userId, kind) {
    const entry = counts.get(String(userId ?? ''));
    if (!entry) return 0;
    const current = now();
    const times = (entry[kind] || []).filter(time => current - time < windowMs);
    return times.length;
  }

  return { observe, countOf, windowMs, limits };
}

module.exports = {
  LADDER, STRIKE_TTL_MS, DEFAULT_LIMITS, REASONS,
  ladderFor, createAbuseGuard, createAbuseDetector,
};
