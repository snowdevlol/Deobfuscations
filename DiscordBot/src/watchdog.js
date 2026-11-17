'use strict';

// discord.js handles normal reconnections. Only terminate after a sustained
// unready period, allowing the hosting platform's restart policy to recover a
// stuck worker. This cannot detect failures while isReady() remains true.
function startReadinessWatchdog({ isReady, onTimeout, now = () => performance.now(),
  intervalMs = 60_000, graceMs = 600_000, setIntervalFn = setInterval, clearIntervalFn = clearInterval }) {
  let unreadySince = null;
  let timedOut = false;
  const check = () => {
    let ready = false;
    try { ready = isReady() === true; } catch { /* conservatively unready */ }
    if (ready) { unreadySince = null; return; }
    const time = now();
    if (unreadySince === null) unreadySince = time;
    if (!timedOut && time - unreadySince >= graceMs) {
      timedOut = true;
      onTimeout();
    }
  };
  check();
  const timer = setIntervalFn(check, intervalMs);
  return () => clearIntervalFn(timer);
}
// discord.js can retain its aggregate ready status while an individual shard
// reconnects. Track shard events as well as the initial client readiness.
function trackDiscordReadiness(client, log = console) {
  const disconnected = new Set();
  client.on('shardDisconnect', (event, id) => {
    disconnected.add(id);
    log.warn(`Discord shard ${id} disconnected (code ${event.code}).`);
  });
  client.on('shardReconnecting', id => {
    disconnected.add(id);
    log.warn(`Discord shard ${id} is reconnecting.`);
  });
  client.on('shardResume', id => { disconnected.delete(id); log.log(`Discord shard ${id} resumed.`); });
  client.on('shardReady', id => { disconnected.delete(id); log.log(`Discord shard ${id} ready.`); });
  return () => client.isReady() && disconnected.size === 0;
}
module.exports = { startReadinessWatchdog, trackDiscordReadiness };
