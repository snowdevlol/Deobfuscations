'use strict';
// Goofy environment observation only: submitted Lua executes in the existing
// fail-closed OS-isolated Env runner, never on the host. This is not a lift.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runPsuLogger} = require('./psu-logger');
const {parseLuau} = require('./luau-syntax');
const {cleanGoofyObservation} = require('./goofy-env-cleaner');
const {summarizeProbes} = require('./goofy-env-probes');

const BARRIER = 'error("Environment observation only; do not execute this trace.")\n';
function comment(value) {
  return String(value ?? '').replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').slice(0, 400);
}
function renderObservation(trace) {
  if (!trace || typeof trace.renderedTrace !== 'string' || !Array.isArray(trace.trace?.events))
    throw Object.assign(new Error('Invalid environment trace.'), {code:'GOOFY_ENV_FAILED'});
  const status = ['completed','runtime_error','timeout','loop_budget','syntax_error','output_limit'].includes(trace.diagnostics?.status) ? trace.diagnostics.status : 'unknown';
  const diag = trace.diagnostics || {};
  const limits = ['outputLimit', 'snapshotLimit', 'callbackLimit', 'schedulerLimit', 'instanceLimit', 'explorationLimit', 'missingFontMetrics', 'curveLimited']
    .filter(key => diag[key] === true);
  const guard = diag.loopGuard;
  const probes = summarizeProbes(trace.trace.events);
  const header = [
    '-- Goofyscator environment observation (partial, simulated; NOT deobfuscated source).',
    '-- Observed paths only; unexecuted branches and unmodeled behavior are missing.',
    '-- Simulated returns and scheduling may differ from the original environment.',
    `-- Run status: ${status}`,
    `-- Observation complete: ${trace.observationComplete === true ? 'yes' : 'no'}`,
    `-- Runtime error: ${comment(trace.diagnostics?.error) || 'none reported'}`,
    `-- Cutoff reason: ${comment(trace.cutoffReason) || 'none reported'}`,
    `-- Recorded events: ${trace.trace.events.length} (may include simulated environment initialization).`,
    `-- Yielded simulated task not resumed: ${diag.taskYielded === true ? 'yes' : diag.taskYielded === false ? 'no' : 'unknown'}`,
    `-- Simulated task errors: ${Number.isSafeInteger(diag.taskErrors) && diag.taskErrors >= 0 ? diag.taskErrors : 'unknown'}`,
    `-- Pending simulated tasks: ${Number.isSafeInteger(diag.pendingTasks) && diag.pendingTasks >= 0 ? diag.pendingTasks : 'unknown'}`,
    `-- Reported limits: ${limits.length ? limits.join(', ') : 'none reported'}`,
    `-- Loop instrumentation: ${guard?.instrumented === true ? 'enabled' : guard?.instrumented === false ? 'not enabled' : 'unknown'}${guard?.reason ? ` (${comment(guard.reason)})` : ''}`,
    '-- Potential environment-check evidence (not proof of anti-tamper; observed path only):',
    ...(probes.length ? probes.map(p => `--   ${p.label} | count ${p.count} | first event ${p.sequence ?? 'unknown'}`) : ['--   none recorded']),
    '-- Evidence list is capped; simulated or synthetic behavior is not a verified client result.',
    '-- A timeout stops execution; no complete trace is guaranteed.',
    '-- This is a reading aid, not an executable replacement for the input.',
    '', BARRIER,
  ].join('\n');
  const rendered = trace.renderedTrace.replace(/^-- PSU logger:/gm, '-- Environment logger:');
  const candidate = header + '\n' + rendered + '\n';
  if (parseLuau(candidate).ok) return {source:candidate, status};
  // Traces can include incomplete statements. Never attach syntactically broken
  // Lua: retain every rendered line as an inert comment rather than guessing.
  const lines = rendered.replace(/\r\n?/g,'\n').split('\n')
    .map(line => '-- ' + line.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '?'));
  return {source:header + '\n-- Trace rendered as comments because the observed statements are not valid Luau.\n' + lines.join('\n') + '\n', status};
}
async function runGoofyEnv(input, output, options = {}, locations = {}) {
  if (path.resolve(input) === path.resolve(output)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_ENV_FAILED'});
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'goofy-env-'));
  try {
    const raw = path.join(work, 'observation.json');
    let result, trace;
    try {
      result = await runPsuLogger(input, raw, {
        ...options,
        instrumentLoops: options.instrumentLoops !== false,
        exploreEvents: options.exploreEvents !== false,
      }, locations);
      trace = JSON.parse(await fs.readFile(raw, 'utf8')).trace;
    } catch (error) {
      const cutoff = {
        ETIMEDOUT: ['timeout', 'Execution timed out'],
        OUTPUT_LIMIT: ['output_limit', 'Worker output exceeded the configured limit'],
        PSU_LOGGER_SYNTAX: ['syntax_error', 'The input could not be compiled as Luau'],
      }[error.code];
      if (!cutoff) throw error;
      // The isolated worker returned no usable trace; never invent observations.
      result = {};
      trace = {diagnostics:{status:cutoff[0]}, observationComplete:false, cutoffReason:cutoff[0],
        trace:{events:[]}, renderedTrace:`-- ${cutoff[1]}; no trace was returned by the isolated worker.`};
    }
    const rendered = renderObservation(trace);
    if (typeof options.onStage === 'function') { try { options.onStage('Clean Result'); } catch {} }
    const cleaned = options.rawGoofyEnv === true
      ? {source:rendered.source, status:'raw', removed:0}
      : cleanGoofyObservation(rendered.source);
    const cleanNote = cleaned.status === 'raw'
      ? '-- Clean Result: disabled by --raw; proxy-read comments retained when present.\n'
      : cleaned.status === 'completed'
        ? `-- Clean Result: omitted ${cleaned.removed} simulated proxy-read comments; other observations remain.\n`
        : '-- Clean Result: skipped; original observation retained.\n';
    const data = Buffer.from(cleanNote + cleaned.source);
    if (data.length > Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024)) throw Object.assign(new Error('Output limit.'), {code:'OUTPUT_LIMIT'});
    await fs.writeFile(output, data, {mode:0o600, flag:'wx'});
    // The recorder sets this flag even when target code catches the error.
    // Never infer a simulator limitation from an attacker-controlled error.
    const limitation = trace.diagnostics?.missingFontMetrics === true ? 'font_metrics' : null;
    return {outputPath:output, size:data.length, provider:'local', logger:'goofy-env', syntax:'luau', observationStatus:rendered.status, limitation, curveLimited:trace.diagnostics?.curveLimited === true, stats:result.stats, summaryLimit:result.summaryLimit};
  } finally { await fs.rm(work,{recursive:true,force:true}); }
}
module.exports = {runGoofyEnv, renderObservation};
