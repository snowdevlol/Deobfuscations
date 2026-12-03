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
const { DISPATCH_FETCH_SOURCE, RANGE_FETCH_SOURCE, RANGE_SITE_BASE, dispatchProbes,
  parseFetch, parseRangeFetch } = require('./polsec-lift');

// The trace call for one fetch: the site index, the step's numbers, the five
// numbers that identify the loop, and the probe record read at the fetch. A loop
// with no state sends -1, because its branch is a range, not a number.
function traceCall(site, parsed, probe) {
  const { x, h } = parsed.names;
  const state = parsed.names.state || '-1';
  const record = probe || { flags: [], cells: [] };
  const hasProbe = record.flags.length || record.cells.length;
  const guard = hasProbe ? `local __pw${site}=__flc_want(${site},${state},${x},${h});` : '';
  const readFlags = record.flags.length
    ? `(__pw${site} and __flc_flags(${record.flags.join(',')}) or '')` : "''";
  const readCells = record.cells.length
    ? `(__pw${site} and __flc_cells(${record.cells.map(index => `W[${index}]`).join(',')}) or '')` : "''";
  return `${guard}__flc_trace(${site},${state},${x},${h},${parsed.wire.join(',')},${readFlags},${readCells});`;
}

function traceDispatch(source, probes) {
  // Per site, the memo flags and registers its own branch tests ask about. The
  // parent scans the file and sends the result, so the child parses nothing.
  const siteProbes = Array.isArray(probes) ? probes : dispatchProbes(source);
  const edits = [];
  const taken = new Set();
  let sites = 0;
  let ranges = 0;
  const state = new RegExp(DISPATCH_FETCH_SOURCE, 'g');
  let match;
  while ((match = state.exec(source))) {
    // `exec` hands back the capture groups alone, and `parseFetch` reads them
    // 1-based, so the match is put back in front.
    const groups = [match[0], ...match.slice(1, 14)];
    const parsed = parseFetch(groups);
    if (!parsed) continue;
    taken.add(match.index);
    edits.push({ at: match.index + match[0].length, text: traceCall(sites, parsed, siteProbes[sites]) });
    sites += 1;
  }
  const range = new RegExp(RANGE_FETCH_SOURCE, 'g');
  while ((match = range.exec(source))) {
    // A state fetch already owns this text: the range pattern only sees the part
    // before its state line, which is the same split.
    if (taken.has(match.index)) continue;
    const parsed = parseRangeFetch(match.slice(0, 9));
    if (!parsed) continue;
    const site = RANGE_SITE_BASE + ranges;
    edits.push({ at: match.index + match[0].length, text: traceCall(site, parsed, siteProbes[site]) });
    ranges += 1;
  }
  if (!edits.length) return { source, sites: 0 };
  // Applied back to front so an earlier offset stays valid.
  edits.sort((left, right) => right.at - left.at);
  let traced = source;
  for (const edit of edits) traced = traced.slice(0, edit.at) + edit.text + traced.slice(edit.at);
  return { source: traced, sites: sites + ranges };
}
// The wrapper builds the table it keeps its registers in once per loop, as
// `W = {}`. Marking that line hands the table to the prelude, which can then
// report what it held — the register image — instead of the lift guessing at it.
// Nothing else about the line changes, and a file without it is left alone.
const REGISTER_TABLE = /\bW = \{\s*\}/g;

function markRegisters(source) {
  let marks = 0;
  const marked = source.replace(REGISTER_TABLE, match => {
    marks += 1;
    return `${match}; __flc_register(W);`;
  });
  return { source: marked, marks };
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
    const { source, probes, budgetSteps, preludePath, hostAnswers } = message;
    let state;
    try {
      const runtimePath = await findRuntime();
      const { LuauState } = await import(require('node:url').pathToFileURL(runtimePath).href);
      state = await LuauState.createAsync();
      state.env.set('__emit', emit, true);
      // Recorded host answers, keyed `kind key` (`http https://…`). A key that is
      // not here is nil, and the prelude reports it as unanswered: this pass never
      // makes up a response to reach a body.
      if (hostAnswers && Object.keys(hostAnswers).length) {
        state.env.set('__host', (kind, key) => {
          const composite = `${String(kind)} ${String(key)}`;
          const value = Object.prototype.hasOwnProperty.call(hostAnswers, composite) ? hostAnswers[composite] : null;
          return value === null ? null : String(value);
        }, true);
      }
      state.env.set('__step_budget_limit', Math.max(1000, Math.min(Number(budgetSteps) || 200000, 2000000)), true);
      if (message.image === true) state.env.set('__image_wanted', true, true);
      // Only a run that was asked for an image touches the source; every other run
      // executes exactly what it executed before.
      const marked = message.image === true ? markRegisters(source) : { source, marks: 0 };
      const traced = traceDispatch(marked.source, probes);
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
        registerMarks: marked.marks,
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
