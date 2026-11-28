'use strict';

/**
 * The cooldown every account except the owner is held to.
 *
 * The deployment value comes from configuration; `.cd <seconds>` lets the owner
 * change it at run time without a redeploy. `null` means "no override", so a
 * bot nobody has configured keeps behaving exactly as before.
 */

const MIN_SECONDS = 0;
const MAX_SECONDS = 3600;

function describe(ms) {
  return ms === 0 ? 'off' : `${Math.round(ms / 1000)}s`;
}

function createCooldownStore({ defaultMs = 120000, now = () => Date.now() } = {}) {
  let overrideMs = null;
  return {
    /** Effective cooldown in milliseconds. */
    ms() {
      return overrideMs === null ? defaultMs : overrideMs;
    },
    /** True when an owner set the value explicitly. */
    isOverridden() {
      return overrideMs !== null;
    },
    describe() {
      return describe(this.ms());
    },
    /** Milliseconds still to wait for an account. */
    remaining(since, { exempt = false } = {}) {
      if (exempt || since === undefined || since === null) return 0;
      return Math.max(0, this.ms() - (now() - since));
    },
    /**
     * Accepts "30", "off", "none" or "disable".
     * @returns {{ok:true, ms:number, seconds:number} | {ok:false, error:'invalid'}}
     */
    setSeconds(raw) {
      const text = String(raw ?? '').trim().toLowerCase();
      if (!text) return { ok: false, error: 'invalid' };
      const seconds = ['off', 'none', 'disable'].includes(text) ? 0 : Number(text);
      if (!Number.isInteger(seconds) || seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
        return { ok: false, error: 'invalid' };
      }
      overrideMs = seconds * 1000;
      return { ok: true, ms: overrideMs, seconds };
    },
    /** Test seam: forget the override. */
    reset() {
      overrideMs = null;
    },
  };
}

module.exports = { createCooldownStore, describe, MIN_SECONDS, MAX_SECONDS };
