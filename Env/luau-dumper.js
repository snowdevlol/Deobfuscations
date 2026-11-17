'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { luaLongString } = require('./callback-sources');
const {loadProfile} = require('./profiles');

function findLuau() {
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..', 'DiscordBot'), '/app'];
  try { return require.resolve('luau-web', { paths: search }); }
  catch (cause) {
    throw Object.assign(new Error('Arena Env Luau runtime (luau-web) is not installed.'), { code: 'DUMPER_UNAVAILABLE', cause });
  }
}

function runWorker(source, runtimePath, timeout, scenario) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'luau-worker.js'), {
      workerData: { source, runtimePath, preludePath: path.join(__dirname, 'luau-runtime.luau'), ...scenario },
      resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 },
    });
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      worker.terminate();
      reject(Object.assign(new Error('Arena Env Luau worker timed out; no complete trace is available.'), {code: 'ETIMEDOUT'}));
    }, timeout);
    function done(error, value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(value);
    }
    worker.on('message', message => {
      if (!message.ok) return done(Object.assign(new Error(message.message), {code: message.code}));
      done(null, message);
    });
    worker.on('error', error => done(Object.assign(new Error(`Luau worker failed: ${error.message}`), {code: 'DUMPER_LUAU_FAILED', cause: error})));
    worker.on('exit', code => { if (!finished) done(Object.assign(new Error(`Luau worker exited before producing a trace (${code}).`), {code: 'DUMPER_LUAU_FAILED'})); });
  });
}

async function dumpLuau(source, options = {}) {
  const runtimePath = findLuau();
  const timeout = Math.max(1, Math.min(Number(options.timeoutMs) || 45000, 120000));
  const deadline = Date.now() + timeout;
  const selected = loadProfile(options.profile || 'default');
  const scheduler = options.scheduler || selected.scheduler;
  if (!['immediate', 'deterministic'].includes(scheduler)) throw Object.assign(new Error('Unknown Arena Env scheduler.'), {code: 'DUMPER_OPTION_INVALID'});
  const profile = {...selected, scheduler};
  const baseline = await runWorker(source, runtimePath, timeout, {profile, trace: options.trace === true});
  let output = baseline.output;
  let explored = 0;
  if (options.exploreEvents && output) {
    const candidates = baseline.fingerprints.slice(0, 4);
    for (let i = 0; i < candidates.length; i++) {
      const remaining = deadline - Date.now();
      if (remaining < 100) { output += '\n-- Arena Env: exploration stopped at time budget'; break; }
      let trace;
      try {
        const scenario = await runWorker(source, runtimePath, Math.min(remaining, 8000), {
          exploreIndex: i + 1, exploreFingerprint: candidates[i], profile, trace: options.trace === true,
        });
        trace = scenario.scenario || '-- Arena Env: no synthetic trace available';
      } catch (error) {
        trace = error.code === 'ETIMEDOUT' ? '-- Arena Env: synthetic callback timed out' : '-- Arena Env: synthetic replay failed';
      }
      if (Buffer.byteLength(trace, 'utf8') > 65536) {
        trace = Buffer.from(trace, 'utf8').subarray(0, 65536).toString('utf8') + '\n-- Arena Env: synthetic trace truncated';
      }
      // Exploration is deliberately an inert comment, not part of the baseline
      // program. Untrusted text cannot escape its chosen long-comment delimiter.
      const comment = luaLongString(` Arena Env: synthetic exploration ${i + 1}; fresh worker; zero arguments; not an observed event\n${trace}\n`);
      output += `\n--${comment}`;
      explored++;
    }
    if (baseline.fingerprints.length > candidates.length) output += '\n-- Arena Env: additional callback candidates omitted (limit 4)';
  }
  const stats = {lines: baseline.lines, remotes: null, strings: null, callbackCandidates: baseline.fingerprints.length, explored};
  let resultSource = output;
  if (options.trace === true) {
    let trace;
    try { trace = JSON.parse(baseline.trace); }
    catch { throw Object.assign(new Error('Arena Env could not encode the structured trace.'), {code: 'DUMPER_LUAU_FAILED'}); }
    const coverage = {};
    for (const event of trace.events || []) coverage[event.type] = (coverage[event.type] || 0) + 1;
    resultSource = JSON.stringify({schemaVersion: 1, kind: 'arena-env-trace', partial: true, runtime: 'luau-web',
      profile, stats, coverage, trace, renderedTrace: output,
      eventEncoding: 'Arguments, returned values, and assigned values are rendered Luau expressions; they are not lossless typed snapshots.',
      disclaimer: 'Observed behavior in a simulated environment; not original source and not a replay-safe script.'}, null, 2);
  }
  return { source: resultSource, stats, log: [], recoveredFrom: 'luau-logger', layers: null, runtime: 'luau-web', profile, trace: baseline.trace };
}
module.exports = {dumpLuau};
