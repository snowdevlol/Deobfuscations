'use strict';
const path = require('node:path');
const { fork } = require('node:child_process');
const { luaLongString } = require('./callback-sources');
const {loadProfile} = require('./profiles');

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

/**
 * Run the target, retrying without loop instrumentation when the instrumentation
 * is what broke it.
 *
 * The rewrite is a text transform of untrusted input. On Luraph wrappers it can
 * insert a call where Luau does not accept a statement, and the run then fails
 * with SYNTAX_INVALID even though the original file compiles. Answering that with
 * a syntax error blames the user's file for our edit, so the original text is
 * retried once and the instrumentation is reported as the reason.
 *
 * @param {string} instrumentedSource text after the rewrite
 * @param {{original:string, instrumentation:object, run:Function}} options
 */
async function runWithLoopGuardFallback(instrumentedSource, { original, instrumentation, run }) {
  try {
    return await run(instrumentedSource);
  } catch (error) {
    if (error?.code !== 'SYNTAX_INVALID' || instrumentation?.instrumented !== true) throw error;
    const note = {
      instrumented: false,
      loops: 0,
      skipped: instrumentation.skipped || 0,
      reason: 'instrumentation-changed-syntax',
    };
    const previous = {
      instrumented: instrumentation.instrumented,
      loops: instrumentation.loops,
      skipped: instrumentation.skipped,
      reason: instrumentation.reason ?? null,
    };
    // Record the fallback before the retry: the run's own report must describe
    // the text that is actually executing.
    Object.assign(instrumentation, note);
    try {
      return await run(original);
    } catch (retryError) {
      Object.assign(instrumentation, previous);
      // If the original text is also rejected as invalid, the file is the
      // problem and its own syntax error is the honest answer. Any other
      // outcome (a timeout, a runtime failure) is about the run, and reporting
      // it as a syntax error would hide what actually happened.
      if (retryError?.code === 'SYNTAX_INVALID') throw error;
      retryError.instrumentationRetried = true;
      throw retryError;
    }
  }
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

async function dumpLuau(source, options = {}) {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > 4 * 1024 * 1024) {
    throw Object.assign(new Error('Arena Env input must be text at most 4 MiB.'), {code: 'DUMPER_INPUT_LIMIT'});
  }
  // Best-effort loop budgets: a non-yielding guard is otherwise only stopped by
  // the wall clock, which discards the whole trace. Instrumentation can be
  // switched off, and its scope is reported so a partial rewrite is not hidden.
  const rawSource = source;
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
  const instrumentation = {instrumented: instrumented.instrumented, loops: instrumented.loops, skipped: instrumented.skipped, reason: instrumented.reason || null};
  const originalSource = rawSource;
  const callWorker = options.runWorker || runWorker;
  const payload = Array.isArray(options.payload) ? options.payload.slice(0, 2) : [];
  const baseline = await runWithLoopGuardFallback(source, {
    original: originalSource,
    instrumentation,
    run: (text) => callWorker(text, runtimePath, timeout, {profile, trace: options.trace === true, psuTrace: options.psuTrace === true, compat: options.compat === true, guardExports: true, instrumentation, payload, probeGlobals: options.probeGlobals === true}),
  });
  let output = baseline.output;
  let diagnostics;
  try { diagnostics = JSON.parse(baseline.diagnostics); }
  catch { throw Object.assign(new Error('Arena Env could not encode diagnostics.'), {code: 'DUMPER_LUAU_FAILED'}); }
  if (options.compat === true) diagnostics.compat = true;
  diagnostics.loopGuard = instrumentation;
  // Reported from the host side: what was offered to the simulated service,
  // not what the target chose to use.
  diagnostics.payloadInjected = payload.length
    ? {streams: payload.length, bytes: payload.reduce((sum, entry) => sum + (Number(entry && entry.length) || 0), 0)}
    : null;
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
          exploreIndex: i + 1, exploreFingerprint: candidates[i], profile, trace: options.trace === true, psuTrace: options.psuTrace === true, compat: options.compat === true, guardExports: true, instrumentation, payload,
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
module.exports = { runWithLoopGuardFallback, dumpLuau };

