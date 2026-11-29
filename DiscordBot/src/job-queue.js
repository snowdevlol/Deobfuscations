'use strict';

// A single bounded worker prevents expensive engines from overwhelming the
// host. Accepted waiters time out rather than retaining messages indefinitely.
function createJobQueue({ maxWaiting, timeoutMs }) {
  let running = false;
  const waiting = [];
  function next() {
    if (running) return;
    const entry = waiting.shift();
    if (!entry) return;
    running = true;
    clearTimeout(entry.timer);
    entry.resolve(true);
  }
  function reserve() {
    if (!running) {
      running = true;
      return { queued: false, ready: Promise.resolve(true) };
    }
    if (waiting.length >= maxWaiting) return null;
    let resolve;
    const ready = new Promise(r => { resolve = r; });
    const entry = { resolve, timer: null };
    entry.timer = setTimeout(() => {
      const index = waiting.indexOf(entry);
      if (index !== -1) { waiting.splice(index, 1); resolve(false); }
    }, timeoutMs);
    entry.timer.unref?.();
    waiting.push(entry);
    return { queued: true, ready, cancel() {
      const index = waiting.indexOf(entry);
      if (index !== -1) { waiting.splice(index, 1); clearTimeout(entry.timer); resolve(false); }
    } };
  }
  function release() { if (!running) throw new Error('Queue slot not held'); running = false; next(); }
  /** Read-only view for `.ping`; never reserves or releases anything. */
  function stats() { return { running, waiting: waiting.length, maxWaiting }; }
  return { reserve, release, stats };
}
module.exports = { createJobQueue };
