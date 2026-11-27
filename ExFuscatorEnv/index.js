'use strict';
// Independent runtime logger. The original Env and `.dump` are not modified.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {TextDecoder} = require('node:util');
const runPath = [path.resolve(__dirname, '../DiscordBot/src/process-runner.js'), path.resolve(__dirname, '../../src/process-runner.js')].find(p => fs.existsSync(p));
if (!runPath) throw Error('process runner unavailable');
const {runProcess} = require(runPath);
const MAX_INPUT = 4 * 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;
const MAX_CALLBACKS = 10;
const MAX_SCENARIOS = 20;
const error = code => Object.assign(new Error(code), {code});

// Prefix every line, including empty lines. Unlike long comments, untrusted
// callback output cannot inject a closing delimiter and become executable.
function inertScenario(text) {
  return String(text).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '?')
    .split(/\r\n|\r|\n/).map(line => '-- | ' + line).join('\n');
}

async function runExfuscatorEnv(input, output, options = {}) {
  if (path.resolve(input) === path.resolve(output)) throw error('INVALID_SOURCE');
  const stat = await fs.promises.lstat(input);
  if (!stat.isFile() || !stat.size || stat.size > MAX_INPUT) throw error('INPUT_LIMIT');
  const data = await fs.promises.readFile(input);
  if (!data.length || data.length > MAX_INPUT || data.includes(0)) throw error('INVALID_SOURCE');
  try { new TextDecoder('utf-8', {fatal:true}).decode(data); } catch { throw error('INVALID_UTF8'); }
  let packageRoot;
  try { packageRoot = path.dirname(require.resolve('luau-web/package.json', {paths:[__dirname, path.resolve(__dirname, '../DiscordBot'), '/app']})); }
  catch { throw error('DUMPER_UNAVAILABLE'); }
  const maxOutput = Math.min(options.maxOutputBytes || MAX_OUTPUT, MAX_OUTPUT);
  const deadline = Date.now() + Math.min(options.timeoutMs || 60000, 60000);

  async function runOne(scenario, timeLimit) {
    // Every scenario receives a new process AND new private filesystem; a
    // failed or mutated replay cannot contaminate the baseline or another run.
    const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'exf-env-'));
    try {
      await fs.promises.chmod(work, 0o700);
      await fs.promises.mkdir(path.join(work, 'node_modules'));
      await fs.promises.cp(packageRoot, path.join(work, 'node_modules', 'luau-web'), {recursive:true, dereference:true, errorOnExist:true});
      await Promise.all(['runner.mjs', 'runtime.luau'].map(name => fs.promises.copyFile(path.join(__dirname, name), path.join(work, name))));
      await fs.promises.writeFile(path.join(work, 'input.lua'), data, {mode:0o600, flag:'wx'});
      await fs.promises.writeFile(path.join(work, 'scenario.json'), JSON.stringify({...scenario, cleanTrace: options.cleanTrace !== false, includeEvents: options.includeEvents === true, compat: options.compat === true}), {mode:0o600, flag:'wx'});
      let result;
      try {
        result = await (options.runProcess || runProcess)('/usr/bin/python3', [path.join(__dirname, 'sandbox.py'), work, process.execPath], {
          timeoutMs: Math.max(1, Math.min(timeLimit, deadline - Date.now())), maxOutputBytes: maxOutput,
          env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8'}, cleanupProcessGroup:true,
        });
      } catch (cause) {
        if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
        throw error('EXF_ENV_UNAVAILABLE');
      }
      if (!result.stderr.includes('EXF_ENV_SANDBOX_READY')) throw error('EXF_ENV_UNAVAILABLE');
      try {
        const doc = JSON.parse(result.stdout);
        doc.diagnostic = JSON.parse(doc.diagnostics);
        if (typeof doc.output !== 'string' || !doc.output.trim() || !doc.diagnostic || typeof doc.diagnostic.status !== 'string' ||
            typeof doc.fingerprints !== 'string' || typeof doc.scenarioTrace !== 'string') throw Error('invalid result');
        return doc;
      } catch { throw error('EXF_ENV_FAILED'); }
    } finally {
      await fs.promises.rm(work, {recursive:true, force:true}).catch(() => {});
    }
  }

  const baseline = await runOne({}, Math.max(1, deadline - Date.now()));
  const warning = '-- ExFuscator Env: simulated partial behavioral trace; not recovered source or guaranteed replay-safe.\n' +
    '-- Baseline callbacks are not executed or recovered; task scheduling and Roblox objects are simulated.\n';
  let body = warning + baseline.output + '\n';
  const exploration = {requested: options.exploreEvents === true, candidates:0, attempted:0, completed:0, errors:0, skipped:0, timeouts:0, limited:false};
  if (exploration.requested) {
    const encoded = baseline.fingerprints ? baseline.fingerprints.split(',') : [];
    if (encoded.length > 32) throw error('EXF_ENV_FAILED');
    exploration.candidates = encoded.length;
    const callbacks = encoded.slice(0, MAX_CALLBACKS).map((hex, i) => {
      if (!/^(?:[0-9a-f]{2}){1,4096}$/.test(hex)) throw error('EXF_ENV_FAILED');
      let fingerprint;
      try { fingerprint = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.from(hex, 'hex')); }
      catch { throw error('EXF_ENV_FAILED'); }
      return {index:i + 1, fingerprint};
    });
    // One baseline synthetic replay per callback, then an additional mouse
    // variant for input signals. Every job still starts with fresh state.
    const jobs = callbacks.map(x => ({...x, inputVariant:'keyboard'}));
    for (const callback of callbacks) {
      if (/\.(?:InputBegan|InputEnded|InputChanged):(?:Connect|Once|ConnectParallel)\|/.test(callback.fingerprint)) {
        jobs.push({...callback, inputVariant:'mouse'});
      }
    }
    if (jobs.length > MAX_SCENARIOS) exploration.limited = true;
    for (const [i, job] of jobs.slice(0, MAX_SCENARIOS).entries()) {
      const remaining = deadline - Date.now();
      if (remaining < 500) { exploration.limited = true; break; }
      let text;
      try {
        const replay = await runOne(job, Math.min(remaining, 7000));
        text = replay.scenarioTrace || '-- No synthetic effects observed';
        if (text.includes('synthetic callback skipped: replay registration changed')) exploration.skipped++;
        else if (text.includes('synthetic callback error:')) exploration.errors++;
        else exploration.completed++;
      } catch (cause) {
        if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') {
          text = '-- Scenario timed out or exceeded output limit; behavior not recovered';
          exploration.timeouts++;
          exploration.limited = true;
        } else throw cause; // Never run an unisolated fallback.
      }
      exploration.attempted++;
      const bytes = Buffer.from(text, 'utf8');
      if (bytes.length > 65536) { text = bytes.subarray(0, 65536).toString('utf8') + '\n-- Scenario truncated'; exploration.limited = true; }
      const section = '\n-- ExFuscator Env: SYNTHETIC callback scenario ' + (i + 1) +
        ' (registration ' + job.index + ', ' + job.inputVariant + '); separate sandbox and simulated arguments; NOT original source or a real event.\n' + inertScenario(text) + '\n';
      if (Buffer.byteLength(body) + Buffer.byteLength(section) > maxOutput) { exploration.limited = true; break; }
      body += section;
    }
    if (encoded.length > MAX_CALLBACKS) exploration.limited = true;
    if (exploration.limited) body += '\n-- ExFuscator Env: some synthetic scenarios omitted or incomplete.\n';
  }
  if (Buffer.byteLength(body) > maxOutput) throw error('OUTPUT_LIMIT');
  await fs.promises.writeFile(output, body, {encoding:'utf8', mode:0o600, flag:'wx'});
  let events;
  if (options.includeEvents === true) {
    try {
      const data = JSON.parse(baseline.events);
      if (data.schemaVersion !== 1 || !Array.isArray(data.events) || data.events.length > 20001) throw Error('invalid events');
      events = data.events;
    } catch { await fs.promises.unlink(output).catch(()=>{}); throw error('EXF_ENV_FAILED'); }
  }
  return {outputPath:output, size:Buffer.byteLength(body), syntax:'luau', diagnostic:baseline.diagnostic, exploration,
    ...(options.compat === true ? {compat:true} : {}), ...(events ? {events} : {}), partialAnalysis:true, partialKind:'exf-env-trace', provider:'local'};
}
module.exports = {runExfuscatorEnv, inertScenario};
