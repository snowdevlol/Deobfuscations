'use strict';
const path = require('node:path');
const { fork } = require('node:child_process');
const { luaLongString } = require('./callback-sources');
const {loadProfile} = require('./profiles');
const {resolveExecutorCandidates, wantsClientIdentity, MAX_AUTO_ATTEMPTS} = require('./executor-profile');
const {diagnoseRuntimeError} = require('./error-diagnosis');

// Optional: a stripped image without the guard module still dumps, but a
// non-yielding target is then only stopped by the wall clock.
function loadLoopGuard() {
  try { return require('./loop-guard'); }
  catch { return {instrumentLoops: (source) => ({source, instrumented: false, loops: 0, skipped: 0, reason: 'unavailable'})}; }
}

function findLuau() {
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..', 'DiscordBot'), '/app'];
  try { return require.resolve('luau-web', { paths: search }); }
  catch (cause) {
    throw Object.assign(new Error('Arena Env Luau runtime (luau-web) is not installed.'), { code: 'DUMPER_UNAVAILABLE', cause });
  }
}

// How many times a run handed source to a loader, and how the run ended. Both come from
// the diagnostics the worker already returns, so nothing is inferred from the text.
function capturesOf(run) {
  try { return Number(JSON.parse(run.diagnostics).captures) || 0; } catch { return 0; }
}
function statusOf(run) {
  try { return String(JSON.parse(run.diagnostics).status || ''); } catch { return ''; }
}

function runWorker(source, runtimePath, timeout, scenario) {
  return new Promise((resolve, reject) => {
    // V8's WASM page cap bounds luau-web's linear memory; a disposable process
    // isolates fatal OOM and is killed at the wall-clock deadline. These caps
    // are defense in depth, not an OS filesystem/network security sandbox.
    const child = fork(path.join(__dirname, 'luau-child.js'), [], {
      execArgv: ['--max-old-space-size=192', '--wasm-max-mem-pages=4096'],
      env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    let finished = false;
    const timer = setTimeout(() => done(Object.assign(new Error('Arena Env Luau worker timed out; no complete trace is available.'), {code: 'ETIMEDOUT'})), timeout);
    function done(error, value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (child.connected) child.disconnect();
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (error) reject(error); else resolve(value);
    }
    child.on('message', message => {
      if (!message || message.ok !== true) return done(Object.assign(new Error('Arena Env Luau worker failed.'), {code: message?.code || 'DUMPER_LUAU_FAILED'}));
      done(null, message);
    });
    child.on('error', error => done(Object.assign(new Error('Luau worker could not start.'), {code: 'DUMPER_LUAU_FAILED', cause: error})));
    child.on('exit', () => { if (!finished) done(Object.assign(new Error('Luau worker exited before producing a trace (possibly a resource limit).'), {code: 'DUMPER_LUAU_FAILED'})); });
    child.send({ source, runtimePath, preludePath: path.join(__dirname, 'luau-runtime.luau'), ...scenario }, error => {
      if (error) done(Object.assign(new Error('Unable to send input to Luau worker.'), {code: 'DUMPER_LUAU_FAILED'}));
    });
  });
}

function positionAt(text, at) {
  let line = 1;
  let column = 1;
  for (let index = 0; index < at && index < text.length; index++) {
    if (text.charCodeAt(index) === 10) { line += 1; column = 1; } else column += 1;
  }
  return {line, column};
}

function excerptAt(text, at) {
  const slice = text.slice(Math.max(0, at - 60), at + 60).replace(/_g[0-9a-f]+\(\d+\);\s*/g, ' ');
  const flat = slice.replace(/\s+/g, ' ').trim();
  const trimmed = flat.length > 110 ? flat.slice(0, 110) + '…' : flat;
  return (at > 60 ? '…' : '') + trimmed + (at + 60 < text.length ? '…' : '');
}

async function dumpLuau(source, options = {}) {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > 4 * 1024 * 1024) {
    throw Object.assign(new Error('Arena Env input must be text at most 4 MiB.'), {code: 'DUMPER_INPUT_LIMIT'});
  }
  // Best-effort loop budgets: a non-yielding guard is otherwise only stopped by
  // the wall clock, which discards the whole trace. Instrumentation can be
  // switched off, and its scope is reported so a partial rewrite is not hidden.
  const originalSource = source;
  const instrumented = options.loopGuard === false
    ? {source, instrumented: false, loops: 0, skipped: 0, reason: 'disabled'}
    : loadLoopGuard().instrumentLoops(source);
  if (instrumented.instrumented) source = instrumented.source;
  const runtimePath = findLuau();
  const timeout = Math.max(1, Math.min(Number(options.timeoutMs) || 45000, 120000));
  const deadline = Date.now() + timeout;
  const selected = loadProfile(options.profile || 'default');
  const scheduler = options.scheduler || selected.scheduler;
  if (!['immediate', 'deterministic'].includes(scheduler)) throw Object.assign(new Error('Unknown Arena Env scheduler.'), {code: 'DUMPER_OPTION_INVALID'});
  const profile = {...selected, scheduler};
  // Asking for an executor name is a separate axis from the world profile: it
  // decides what `identifyexecutor()` answers, not how many players exist.
  const plan = resolveExecutorCandidates({executor: options.executor, version: options.executorVersion, source});
  const scaled = Math.max(2000000, Math.min(32 * Buffer.byteLength(source, 'utf8'), 32000000));
  const budget = Math.max(100000, Math.min(Math.floor(Number(options.loopBudget)) || scaled, 50000000));
  const instrumentation = {instrumented: instrumented.instrumented, loops: instrumented.loops, skipped: instrumented.skipped, reason: instrumented.reason || null, budget,
    sites: Array.isArray(instrumented.sites) ? instrumented.sites : [], alreadyInstrumented: instrumented.alreadyInstrumented === true};
  const timeBudgetMs = Math.max(200, Math.floor(timeout * 0.7) - 100);
  const runOptions = {profile, trace: options.trace === true, psuTrace: options.psuTrace === true, compat: options.compat === true, guardExports: true, instrumentation, timeBudgetMs};
  // One run per candidate identity, stopping at the first that captured source. The file
  // is retried only when it mentions a client check at all, so an ordinary file pays
  // nothing for this. The run kept is the one with evidence, and every attempt is
  // recorded, because an answer that changed along the way has to be visible.
  const attempts = [];
  // Retrying only makes sense for a file that gates on its client; anything else is run
  // once, with the first shipped name answering if it asks later.
  const retryable = wantsClientIdentity(source);
  // `off` asks for no surface at all: one run, no identity.
  const list = plan.list.length ? plan.list : [null];
  let baseline;
  for (let index = 0; index < list.length; index++) {
    if (plan.mode === 'auto' && index > 0) {
      if (!retryable) break;
      const left = deadline - Date.now();
      if (left < 6000 || attempts.length >= MAX_AUTO_ATTEMPTS) break;
    }
    const candidate = list[index];
    const budget = plan.mode === 'auto' && index > 0
      ? Math.max(4000, Math.min(timeout, deadline - Date.now()))
      : timeout;
    const run = await runWorker(source, runtimePath, budget, {...runOptions, executor: candidate});
    attempts.push({name: candidate ? candidate.name : null, captures: capturesOf(run), status: statusOf(run)});
    // The first run is the one kept unless a later attempt captured source: an identity
    // that changed nothing must not replace the trace the caller would have had.
    if (!baseline || capturesOf(run) > 0) baseline = run;
    if (capturesOf(run) > 0) break;
  }
  let executor = list[attempts.length - 1] || null;
  let output = baseline.output;
  let diagnostics;
  try { diagnostics = JSON.parse(baseline.diagnostics); }
  catch { throw Object.assign(new Error('Arena Env could not encode diagnostics.'), {code: 'DUMPER_LUAU_FAILED'}); }
  if (diagnostics.error) {
    diagnostics.diagnosis = diagnoseRuntimeError({message: diagnostics.error, runtime: 'luau', status: diagnostics.status});
  }
  if (options.compat === true) diagnostics.compat = true;
  // The diagnostics carry the simulated identity as well, so a consumer that only
  // reads diagnostics still learns the environment impersonated a client.
  if (executor) diagnostics.executor = { name: executor.name, version: executor.version, simulated: true };
  diagnostics.executorMode = plan.mode;
  if (plan.mode === 'auto') diagnostics.executorAttempts = attempts;
  diagnostics.loopGuard = instrumentation;
  const sites = Array.isArray(diagnostics.loopSites) ? diagnostics.loopSites : [];
  const siteSource = instrumentation.alreadyInstrumented ? source : originalSource;
  diagnostics.loopSites = sites.map((site) => {
    const entry = (instrumentation.sites || []).find((candidate) => candidate.id === site.id);
    const place = entry ? positionAt(siteSource, entry.at) : null;
    return {id: site.id, calls: site.calls, line: place ? place.line : null,
      column: place ? place.column : null, around: entry ? excerptAt(siteSource, entry.at) : ''};
  });
  if (diagnostics.loopCut && diagnostics.loopSites.length) {
    output += '\n-- Arena Env: guarded loop iterations by site; the budget was spent here';
    for (const site of diagnostics.loopSites.slice(0, 5)) {
      const where = site.line ? `line ${site.line}:${site.column}` : `site ${site.id}`;
      output += `\n--   ${site.calls} at ${where} ${site.around}`;
    }
  }
  let explored = 0;
  const scenarios = [];
  if (options.exploreEvents && output) {
    const candidates = baseline.fingerprints.slice(0, 4);
    for (let i = 0; i < candidates.length; i++) {
      const remaining = deadline - Date.now();
      if (remaining < 100) { diagnostics.explorationLimit = true; output += '\n-- Arena Env: exploration stopped at time budget'; break; }
      let trace, status = 'completed';
      try {
        const scenario = await runWorker(source, runtimePath, Math.min(remaining, 8000), {
          exploreIndex: i + 1, exploreFingerprint: candidates[i], profile, executor, trace: options.trace === true, psuTrace: options.psuTrace === true, compat: options.compat === true, guardExports: true, instrumentation,
        });
        trace = scenario.scenario || '-- Arena Env: no synthetic trace available';
        if (trace.includes('-- Arena Env: synthetic callback skipped: replay registration changed')) status = 'skipped';
        else if (trace.includes('-- Arena Env: synthetic callback error:')) status = 'callback_error';
      } catch (error) {
        status = error.code === 'ETIMEDOUT' ? 'timeout' : 'failed';
        if (status === 'timeout') diagnostics.explorationLimit = true;
        trace = status === 'timeout' ? '-- Arena Env: synthetic callback timed out' : '-- Arena Env: synthetic replay failed';
      }
      if (Buffer.byteLength(trace, 'utf8') > 65536) {
        trace = Buffer.from(trace, 'utf8').subarray(0, 65536).toString('utf8') + '\n-- Arena Env: synthetic trace truncated';
      }
      // Exploration is deliberately an inert comment, not part of the baseline
      // program. Untrusted text cannot escape its chosen long-comment delimiter.
      const comment = luaLongString(` Arena Env: synthetic exploration ${i + 1}; fresh isolated process; synthetic arguments where known; not an observed event\n${trace}\n`);
      output += `\n--${comment}`;
      scenarios.push({index: i + 1, status, synthetic: true, trace});
      explored++;
    }
    if (baseline.fingerprints.length > candidates.length) {
      diagnostics.explorationLimit = true;
      output += '\n-- Arena Env: additional callback candidates omitted (limit 4)';
    }
  }
  if (diagnostics.returnsFunction === true && options.entryCall !== false) {
    const remaining = deadline - Date.now();
    if (remaining > 500) {
      let trace = '';
      let status = 'completed';
      try {
        const run = await runWorker(source, runtimePath, Math.min(remaining, 15000), {
          ...runOptions, executor, entryCall: true,
        });
        trace = run.scenario || '';
        if (trace.includes('-- Arena Env: synthetic entry error:')) status = 'error';
      } catch (error) {
        status = error.code === 'ETIMEDOUT' ? 'timeout' : 'failed';
        trace = status === 'timeout'
          ? '-- Arena Env: synthetic entry call timed out'
          : '-- Arena Env: synthetic entry call failed';
      }
      if (Buffer.byteLength(trace, 'utf8') > 65536) {
        trace = Buffer.from(trace, 'utf8').subarray(0, 65536).toString('utf8') + '\n-- Arena Env: synthetic entry trace truncated';
      }
      const comment = luaLongString(` Arena Env: synthetic entry call of the function this file returned; fresh isolated process; no arguments; not an observed event\n${trace}\n`);
      output += `\n--${comment}`;
      diagnostics.entryCall = { status, synthetic: true };
      scenarios.push({ index: 0, kind: 'entry', status, synthetic: true, trace });
    } else {
      diagnostics.entryCall = { status: 'skipped', synthetic: true, reason: 'time-budget' };
    }
  }
  // Same top-level shape as the legacy backend: callers should not need to know
  // which runtime produced the trace to check whether loops were bounded.
  const stats = {lines: baseline.lines, remotes: null, strings: null, callbackCandidates: baseline.fingerprints.length, explored, diagnostics,
    loopGuard: {instrumented: instrumentation.instrumented === true, loops: instrumentation.loops || 0,
      skipped: instrumentation.skipped || 0, reason: instrumentation.reason || null,
      sourceRewritten: instrumentation.instrumented === true}};
  let resultSource = output;
  if (options.trace === true) {
    let trace;
    try { trace = JSON.parse(baseline.trace); }
    catch { throw Object.assign(new Error('Arena Env could not encode the structured trace.'), {code: 'DUMPER_LUAU_FAILED'}); }
    const coverage = {};
    for (const event of trace.events || []) coverage[event.type] = (coverage[event.type] || 0) + 1;
    // `partial` is a permanent statement about what this artifact is: an
    // observation, never the full original program. `observationComplete` is the
    // separate, per-run answer to "did the run end on its own or get cut off?" so
    // a consumer can distinguish a finished trace from a bounded one.
    resultSource = JSON.stringify({schemaVersion: 1, kind: 'arena-env-trace', partial: true,
      observationComplete: trace.complete === true, cutoffReason: diagnostics.cutoffReason || '',
      runtime: 'luau-web', profile, stats, diagnostics, coverage, trace, scenarios, renderedTrace: output,
      eventEncoding: 'Arguments, returned values, and assigned values are rendered Luau expressions; they are not lossless typed snapshots.',
      disclaimer: 'Observed behavior in a simulated environment; not original source and not a replay-safe script.'}, null, 2);
  }
  return { source: resultSource, stats, log: [], recoveredFrom: 'luau-logger', layers: null, runtime: 'luau-web', profile, trace: baseline.trace };
}
module.exports = {dumpLuau};
