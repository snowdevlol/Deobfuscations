'use strict';

// Runs one Polsec / Fulcrum payload in a disposable child process.
//
// The parent owns the wall clock: this child only reports, it never decides
// that a target has permission to keep running. Events are streamed as they
// happen, so a target that never yields still leaves the literals it built
// before the parent kills this process. A separate process (not a worker
// thread) means an out-of-memory target takes only this child down.
const fs = require('node:fs');
const path = require('node:path');

const MAX_TEXT = 32 * 1024;
// `while true do local J=m(A,B);local x=J//1024;local h=J%1024;local s=(x//4+K)%19;`
// is the fetch of one dispatch loop; the trace records which branch each step
// selects so the executed path can be read back out afterwards.
// One source of truth for the fetch shape, shared with the lift: a wrapper may
// write it behind an extra gate, and the two passes must agree on what a dispatch
// site is.
const { DISPATCH_FETCH_SOURCE, dispatchProbes, parseFetch } = require('./polsec-lift');
const DISPATCH_FETCH = new RegExp(DISPATCH_FETCH_SOURCE, 'g');

function traceDispatch(source, probes) {
  let sites = 0;
  // Per site, the memo flags and registers its own branch tests ask about. The
  // parent scans the file and sends the result, so the child parses nothing.
  const siteProbes = Array.isArray(probes) ? probes : dispatchProbes(source);
  const traced = source.replace(DISPATCH_FETCH, (match, ...rest) => {
    // `replace` hands the capture groups without the whole match, and `parseFetch`
    // reads them 1-based, so the match is put back in front.
    const groups = [match, ...rest.slice(0, 11)];
    const parsed = parseFetch(groups);
    if (!parsed) return match;
    const { word, x, h, state } = parsed.names;
    const [, , xDiv, , , hMod, , , sDiv, sAdd, sMod] = groups;
    // The site index travels with the step: a wrapper repeats the same fetch in
    // several generated functions, so the constants alone do not identify which
    // copy ran.
    const site = sites;
    sites += 1;
    const probe = siteProbes[site] || { flags: [], cells: [] };
    const hasProbe = probe.flags.length || probe.cells.length;
    // The probes are only read while the trace is short: `__flc_want` is asked
    // once per fetch, and the two readers are not evaluated when it says no, so a
    // wrapper that spins for 200,000 steps pays for the path, not for the probes.
    const guard = hasProbe ? `local __pw${site}=__flc_want(${site},${state},${x},${h});` : '';
    const readFlags = probe.flags.length
      ? `(__pw${site} and __flc_flags(${probe.flags.join(',')}) or '')` : "''";
    const readCells = probe.cells.length
      ? `(__pw${site} and __flc_cells(${probe.cells.map(index => `W[${index}]`).join(',')}) or '')` : "''";
    return `${match}${guard}__flc_trace(${site},${state},${x},${h},${xDiv},${hMod},${sDiv},${sAdd},${sMod},${readFlags},${readCells});`;
  });
  return { source: sites ? traced : source, sites };
}
const SEND_INTERVAL_MS = 120;

function loadLoopGuard() {
  const candidates = [path.join(__dirname, '..', '..', 'Env', 'loop-guard.js')];
  for (const candidate of candidates) {
    try { return require(candidate); } catch {}
  }
  return null;
}

function instrument(source) {
  const guard = loadLoopGuard();
  if (!guard || typeof guard.instrumentLoops !== 'function') {
    return { source, instrumented: false, loops: 0, skipped: 0, reason: 'guard-unavailable' };
  }
  try {
    const result = guard.instrumentLoops(source);
    if (!result || typeof result.source !== 'string') throw new Error('bad guard result');
    return result;
  } catch (error) {
    return { source, instrumented: false, loops: 0, skipped: 0, reason: 'guard-failed' };
  }
}

async function findRuntime() {
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..'), '/app'];
  let resolved;
  try { resolved = require.resolve('luau-web', { paths: search }); }
  catch (error) { throw Object.assign(new Error('Luau runtime is not installed.'), { code: 'POLSEC_UNAVAILABLE' }); }
  return resolved;
}

function start(send) {
  const events = [];
  let bytes = 0;
  let truncated = false;
  let pendingAt = Date.now();

  function flush() {
    if (!events.length) return;
    const batch = events.splice(0, events.length);
    pendingAt = Date.now();
    try { send({ type: 'events', events: batch }); } catch {}
  }

  function emit(kind, text) {
    if (bytes > 2 * 1024 * 1024 || events.length > 20000) { truncated = true; return; }
    const value = String(text === undefined || text === null ? '' : text).slice(0, MAX_TEXT);
    bytes += value.length;
    events.push([String(kind), value]);
    if (Date.now() - pendingAt > SEND_INTERVAL_MS) flush();
  }

  process.on('message', async message => {
    if (!message || message.type !== 'run') return;
    const { source, probes, budgetSteps, preludePath } = message;
    let state;
    try {
      const runtimePath = await findRuntime();
      const { LuauState } = await import(require('node:url').pathToFileURL(runtimePath).href);
      state = await LuauState.createAsync();
      state.env.set('__emit', emit, true);
      state.env.set('__step_budget_limit', Math.max(1000, Math.min(Number(budgetSteps) || 200000, 2000000)), true);
      const traced = traceDispatch(source, probes);
      const prepared = instrument(traced.source);
      await state.loadstring(fs.readFileSync(preludePath, 'utf8'), '=polsec-prelude')();
      const chunk = state.loadstring(prepared.source, '=target');
      state.env.set('__target', chunk, true);
      const runner = state.loadstring("local ok, err = pcall(function() return __target() end)\nreturn tostring(ok) .. '\\n' .. tostring(err)", '=polsec-runner');
      const raw = String(await runner());
      const newline = raw.indexOf('\n');
      const ok = raw.slice(0, newline) === 'true';
      const detail = raw.slice(newline + 1);
      let steps = 0;
      try { steps = Number(await state.loadstring('return __steps()', '=polsec-steps')()) || 0; } catch {}
      flush();
      await send({
        type: 'done', ok, error: detail.slice(0, 400), steps,
        instrumented: prepared.instrumented === true,
        loops: Number(prepared.loops) || 0,
        skipped: Number(prepared.skipped) || 0,
        guardReason: prepared.reason || null,
        truncated,
        dispatchSites: traced.sites,
      });
    } catch (error) {
      flush();
      const code = error?.code === 'POLSEC_UNAVAILABLE' ? 'POLSEC_UNAVAILABLE' : 'POLSEC_RUN_FAILED';
      const message = String(error?.message || error || 'worker failed');
      await send({ type: 'done', ok: false, code, error: message.slice(0, 400), steps: 0, truncated });
    } finally {
      try { if (state && !state.destroyed) state.destroy(); } catch {}
      // Disconnect instead of exiting: process.exit() can drop an IPC message
      // that is still in flight, which would turn a finished run into a lost one.
      try { process.disconnect(); } catch {}
    }
  });
}

// The send is awaited, so the reply is on the wire before the process lets go of
// the channel: an exit that races the message would report a finished run as lost.
if (process.send) {
  start(payload => new Promise(resolve => {
    try { process.send(payload, () => resolve()); }
    catch { resolve(); }
  }));
}
