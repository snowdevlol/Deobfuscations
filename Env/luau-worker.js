'use strict';
// Runs untrusted Luau in a disposable worker. The parent enforces a hard wall
// clock timeout by terminating the worker, including for non-yielding Luau.
const { parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { callbackTable } = require('./callback-sources');
(async () => {
  let state;
  try {
    const { LuauState } = await import(pathToFileURL(workerData.runtimePath).href);
    state = await LuauState.createAsync();
    let target;
    if (workerData.guardExports === true) {
      // Named `debug.sethook` would let a target disable or spy on the loop
      // budget, so it is reported as absent in the target's environment.
      state.env.set('__arena_no_sethook', true, true);
    }
    try { target = state.loadstring(workerData.source, '=target', true); }
    catch (error) {
      parentPort.postMessage({ ok: false, code: 'SYNTAX_INVALID', message: String(error.message || error) });
      return;
    }
    state.env.set('__arena_target', target, true);
    const profile = workerData.profile || {name: 'default', playerCount: 1, scheduler: 'immediate', clockStep: 0.05, epoch: 1700000000};
    state.env.set('__arena_profile_name', profile.name, true);
    state.env.set('__arena_player_count', profile.playerCount, true);
    state.env.set('__arena_scheduler', profile.scheduler, true);
    state.env.set('__arena_clock_step', profile.clockStep, true);
    state.env.set('__arena_epoch', profile.epoch, true);
    state.env.set('__arena_trace', workerData.trace === true, true);
    state.env.set('__arena_psu_trace', workerData.psuTrace === true, true);
    state.env.set('__arena_probe_globals', workerData.probeGlobals === true, true);
    // Payload injection: the host recovered these streams from the same file.
    // Only hex travels through the boundary, because a JS string is UTF-8 and
    // would corrupt bytes above 0x7f.
    const payload = Array.isArray(workerData.payload) ? workerData.payload.slice(0, 2) : [];
    state.env.set('__arena_payload_count', payload.length, true);
    payload.forEach((entry, index) => {
      const slot = index + 1;
      if (!entry || typeof entry.plainHex !== 'string') return;
      state.env.set(`__arena_payload_plain_${slot}`, entry.plainHex, true);
      state.env.set(`__arena_payload_head_${slot}`, String(entry.headHex || ''), true);
      state.env.set(`__arena_payload_tail_${slot}`, String(entry.tailHex || ''), true);
      state.env.set(`__arena_payload_len_${slot}`, Number(entry.length) || 0, true);
    });
    state.env.set('__arena_compat', workerData.compat === true, true);
    if (workerData.instrumentation && workerData.instrumentation.instrumented) {
      state.env.set('__arena_loop_budget', 2000000, true);
    }
    if (workerData.exploreIndex) {
      state.env.set('__arena_explore_index', workerData.exploreIndex, true);
      state.env.set('__arena_explore_fingerprint', workerData.exploreFingerprint, true);
    }
    state.env.set('__arena_compile', src => {
      if (typeof src !== 'string' || Buffer.byteLength(src) > 1024 * 1024) return [null, 'Dynamic source exceeds the limit or is not a string'];
      try { return [state.loadstring(src, '=arena-dynamic', true), null]; }
      catch (error) { return [null, String(error.message || error).slice(0, 1000)]; }
    }, true);
    const runtime = fs.readFileSync(workerData.preludePath, 'utf8');
    const sourceMap = callbackTable(workerData.source);
    const result = await state.loadstring('local __arena_callback_map = ' + sourceMap + '\n' + runtime, '=arena-env', true)();
    const output = Array.isArray(result) ? result[0] : result;
    const lines = Array.isArray(result) ? Number(result[1]) || 0 : 0;
    const fingerprints = Array.isArray(result) ? String(result[2] || '').split(',').filter(Boolean).map(hex => Buffer.from(hex, 'hex').toString('utf8')) : [];
    const scenario = Array.isArray(result) ? String(result[3] || '') : '';
    const trace = Array.isArray(result) ? String(result[4] || '') : '';
    const diagnostics = Array.isArray(result) ? String(result[5] || '') : '';
    parentPort.postMessage({ ok: true, output: String(output || ''), lines, fingerprints, scenario, trace, diagnostics });
  } catch (error) {
    parentPort.postMessage({ ok: false, code: 'DUMPER_LUAU_FAILED', message: String(error.message || error) });
  } finally {
    if (state && !state.destroyed) state.destroy();
  }
})().catch((error) => parentPort.postMessage({ ok: false, code: 'DUMPER_LUAU_FAILED', message: String(error.message || error) }));
