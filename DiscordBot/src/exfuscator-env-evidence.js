'use strict';
// Optional cross-check: the sandbox observes a snapshot; it never changes the
// static decoder, handler mapping, reconstruction status or safety barrier.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runExfuscator} = require('./exfuscator');
const toolsRoot = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const {runExfuscatorEnv} = require(path.join(toolsRoot, 'ExFuscatorEnv'));

// Recognize only the reconstructor's adjacent fixed-arity method/constant form
// and the logger's canonical method call. Exact ASCII method and first-argument
// agreement is evidence of a matching call shape, not receiver/VM equivalence.
function correlate(staticText, events) {
  const methods = new Map(), matches = [], seen = new Set();
  const calls = new Set();
  for (const event of events) {
    if (event?.type !== 'call' || typeof event.path !== 'string' || typeof event.args !== 'string') continue;
    const method = /^[A-Za-z0-9_.]+:([A-Za-z][A-Za-z0-9_]*)$/.exec(event.path);
    const arg = /^"([A-Za-z][A-Za-z0-9_ ]{0,63})"$/.exec(event.args);
    if (method && arg) calls.add(method[1] + '\0' + arg[1]);
  }
  const lines = staticText.split('\n');
  for (let i = 0; i < lines.length && matches.length < 32; i++) {
    const method = /^\s*local method_(\d+) = ([A-Za-z][A-Za-z0-9_]*)\["([A-Za-z][A-Za-z0-9_]*)"\]$/.exec(lines[i]);
    if (method) { methods.set(method[1], {receiver:method[2], name:method[3], line:i}); continue; }
    const call = /^\s*local call_result_(\d+) = method_(\d+)\(([A-Za-z][A-Za-z0-9_]*), "([A-Za-z][A-Za-z0-9_ ]{0,63})"\)$/.exec(lines[i]);
    if (!call || call[1] !== call[2] || !Number.isSafeInteger(Number(call[1])) || Number(call[1]) < 1) continue;
    const entry = methods.get(call[1]);
    if (!entry || entry.receiver !== call[3] || entry.line !== i - 1) continue;
    const key = entry.name + '\0' + call[4];
    if (!calls.has(key) || seen.has(call[1] + '\0' + key)) continue;
    seen.add(call[1] + '\0' + key);
    matches.push({instruction:Number(call[1]), method:entry.name, argument:call[4]});
  }
  return matches;
}

async function runWithEnvEvidence(inputPath, outputPath, options = {}) {
  const stat = await fs.promises.lstat(inputPath);
  if (!stat.isFile() || !stat.size || stat.size > 1024 * 1024) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'exf-evidence-'));
  const started = Date.now();
  try {
    const snapshot = path.join(work, 'input.lua');
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > 1024 * 1024 || input.includes(0)) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
    await fs.promises.writeFile(snapshot, input, {mode:0o600, flag:'wx'});
    const result = await runExfuscator(snapshot, outputPath, options);
    const remaining = Math.min(15000, (options.timeoutMs || 150000) - (Date.now() - started));
    if (remaining < 1000) return {...result, envEvidence:{status:'limited'}};
    try {
      const env = await runExfuscatorEnv(snapshot, path.join(work, 'trace.luau'), {timeoutMs:remaining, maxOutputBytes:options.maxOutputBytes, includeEvents:true});
      if (env.diagnostic.status !== 'completed') return {...result, envEvidence:{status:'incomplete'}};
      const target = result.exfSourceCandidate?.status === 'partial_model_reconstructed'
        ? result.exfSourceCandidate.outputPath : result.outputPath;
      const staticText = await fs.promises.readFile(target, 'utf8');
      const matches = correlate(staticText, env.events);
      // The header contains only bounded ASCII we extracted with strict regexes.
      // Do not add the trace itself, turn observations into executable code, or
      // remove the static barrier. A failure leaves the static result unchanged.
      const header = '-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.\n' +
        (matches.length ? matches.map(m => `-- model pc ${m.instruction}: ${m.method}(${JSON.stringify(m.argument)}) observed in simulation\n`).join('')
          : '-- No supported call shapes matched; no VM behavior inferred.\n');
      const annotated = Buffer.from(header + staticText);
      if (annotated.length > Math.min(options.maxOutputBytes || 8 * 1024 * 1024, 8 * 1024 * 1024)) return {...result, envEvidence:{status:'limited'}};
      // Write adjacent for an atomic rename on the output filesystem.
      const adjacent = `${target}.env-evidence.tmp`;
      let created = false;
      try {
        await fs.promises.writeFile(adjacent, annotated, {mode:0o600, flag:'wx'}); created = true;
        await fs.promises.rename(adjacent, target); created = false;
      } finally { if (created) await fs.promises.unlink(adjacent).catch(()=>{}); }
      return {...result, size:target === result.outputPath ? annotated.length : result.size,
        envEvidence:{status:'completed', matches:matches.length}};
    } catch { return {...result, envEvidence:{status:'unavailable'}}; }
  } finally { await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{}); }
}
module.exports = {runWithEnvEvidence, correlate};
