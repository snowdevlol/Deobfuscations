'use strict';
// `.dev on|off` — the switch that parks the whole bot.
//
// One owner flips it, every other member is answered with a maintenance notice
// and nothing else runs: no download, no engine, no queue slot. The state is a
// file rather than a variable on purpose — a restart during maintenance must not
// silently start serving again, and an operator who flipped it needs to be able
// to read back who did and when.
//
// The owner is deliberately exempt: the same switch has to be the way back.

const fs = require('node:fs');
const path = require('node:path');

const ID = /^[0-9]{5,20}$/;

function empty() {
  return { version: 1, enabled: false, since: 0, by: null };
}

/** Read the state, refusing anything that is not the shape this module writes. */
function read(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return empty();
    throw error;
  }
  const state = JSON.parse(raw);
  if (!state || state.version !== 1 || typeof state.enabled !== 'boolean'
    || !Number.isSafeInteger(state.since) || state.since < 0
    || (state.by !== null && (typeof state.by !== 'string' || !ID.test(state.by)))) {
    throw new Error('Invalid development-mode state');
  }
  return state;
}

function createDevMode(file = process.env.DEV_STATE_PATH || path.resolve(__dirname, '../data/dev-mode.json')) {
  return {
    /** `{enabled, since, by}` — what the gate and the owner's reply both read. */
    status() {
      return read(file);
    },

    /**
     * Flip the switch and return the state that was written. `by` is recorded so
     * the notice and the status line can name who parked the bot.
     */
    set(enabled, by = null, now = Date.now()) {
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean');
      if (by !== null && (typeof by !== 'string' || !ID.test(by))) throw new Error('Invalid operator id');
      const state = { version: 1, enabled, since: enabled ? now : 0, by: enabled ? by : null };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
      fs.renameSync(temporary, file);
      return state;
    },

    /**
     * True when this speaker must be turned away. A broken state file does not
     * park the bot: serving while a file is unreadable is the failure that keeps
     * working, and the caller reports it.
     */
    pausedFor(authorId, ownerId) {
      if (!authorId || authorId === ownerId) return null;
      const state = read(file);
      return state.enabled ? state : null;
    },
  };
}

module.exports = { createDevMode, empty };
