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

// Match only simple Instance.new calls on an explicitly modeled Instance lookup.
// Name evidence is included only when the class occurs exactly once on both
// sides and each side has one Name write for that object. This is still a shape
// correlation, not a proof that the two object identities or VM paths coincide.
function correlateInstances(staticText, events) {
  const globals = new Set(), factories = new Set(), constructors = [], writes = [];
  const lines = staticText.split('\n');
  for (const line of lines) {
    let m = /^\s*local (resolved_global_\d+) = resolve_global\("Instance"\)$/.exec(line)
      || /^\s*local (environment_value_\d+) = environment\.Instance$/.exec(line);
    if (m) { globals.add(m[1]); continue; }
    m = /^\s*local ((?:global_field|field)_\d+) = ((?:resolved_global|environment_value)_\d+)\["new"\]$/.exec(line);
    if (m && globals.has(m[2])) { factories.add(m[1]); continue; }
    m = /^\s*local call_result_(\d+) = ((?:global_field|field)_\d+)\("([A-Za-z][A-Za-z0-9_]{0,63})"\)$/.exec(line);
    if (m && factories.has(m[2]) && Number.isSafeInteger(Number(m[1])) && Number(m[1]) > 0) {
      constructors.push({instruction:Number(m[1]), className:m[3]});
      if (constructors.length > 512) return {calls:[], names:[]};
      continue;
    }
    m = /^\s*;\(call_result_(\d+)\)\["Name"\] = "([A-Za-z][A-Za-z0-9_ ]{0,63})"$/.exec(line);
    if (m) {
      writes.push({instruction:Number(m[1]), value:m[2]});
      if (writes.length > 2048) return {calls:[], names:[]};
    }
  }
  const observed = [];
  for (const [index, e] of events.entries()) {
    if (e?.type !== 'call' || e.path !== 'Instance.new' || typeof e.args !== 'string' || !/^v\d+$/.test(e.name || '')) continue;
    const arg = /^"([A-Za-z][A-Za-z0-9_]{0,63})"$/.exec(e.args);
    if (arg) observed.push({className:arg[1], name:e.name, index});
  }
  const calls = [], names = [];
  for (const c of constructors) {
    if (calls.length >= 32 || !observed.some(o => o.className === c.className)) continue;
    calls.push({instruction:c.instruction, method:'Instance.new', argument:c.className});
    const staticSame = constructors.filter(x => x.className === c.className);
    const dynamicSame = observed.filter(x => x.className === c.className);
    const staticNames = writes.filter(w => w.instruction === c.instruction);
    if (staticSame.length !== 1 || dynamicSame.length !== 1 || staticNames.length !== 1) continue;
    const dynamicNames = events.slice(dynamicSame[0].index + 1).filter(e => e?.type === 'set' && e.path === dynamicSame[0].name + '.Name');
    if (dynamicNames.length !== 1 || dynamicNames[0].value !== JSON.stringify(staticNames[0].value)) continue;
    names.push({instruction:c.instruction, className:c.className, name:staticNames[0].value});
  }
  return {calls, names};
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
      const objects = correlateInstances(staticText, env.events);
      const matches = [...correlate(staticText, env.events), ...objects.calls].slice(0, 32);
      const d = env.diagnostic;
      const incomplete = ['outputLimit', 'snapshotLimit', 'callbackLimit', 'schedulerLimit', 'instanceLimit', 'taskYielded'].some(key => d[key] === true)
        || d.taskErrors > 0 || d.pendingTasks > 0;
      // Uniqueness cannot be asserted when an observation limit was hit.
      const names = incomplete ? [] : objects.names.slice(0, 32);
      // The header contains only bounded ASCII we extracted with strict regexes.
      // Do not add the trace itself, turn observations into executable code, or
      // remove the static barrier. A failure leaves the static result unchanged.
      const header = '-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.\n' +
        (matches.length ? matches.map(m => `-- model pc ${m.instruction}: ${m.method}(${JSON.stringify(m.argument)}) observed in simulation\n`).join('')
          : '-- No supported call shapes matched; no VM behavior inferred.\n') +
        names.map(n => `-- model object pc ${n.instruction}: ${n.className}.Name = ${JSON.stringify(n.name)} also observed in simulation; identity unverified\n`).join('');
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
        envEvidence:{status:'completed', matches:matches.length, names:names.length}};
    } catch { return {...result, envEvidence:{status:'unavailable'}}; }
  } finally { await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{}); }
}
module.exports = {runWithEnvEvidence, correlate, correlateInstances};
