'use strict';
// The Goofy command is an environment observation, not a deobfuscator.
// Reuse the existing fail-closed OS-isolated Env runner; never run input on host.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runPsuLogger} = require('./psu-logger');

async function runGoofyEnv(input, output, options = {}, locations = {}) {
  if (path.resolve(input) === path.resolve(output)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_ENV_FAILED'});
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'goofy-env-'));
  try {
    const raw = path.join(work, 'observation.json');
    const result = await runPsuLogger(input, raw, options, locations);
    const report = JSON.parse(await fs.readFile(raw, 'utf8'));
    report.kind = 'goofy-environment-observation';
    report.disclaimer = 'Partial observations from the submitted program in a simulated Luau environment. This is not deobfuscated source and does not prove full behavior. Errors, limits and missing events are reported; simulated calls do not contact real services.';
    const data = Buffer.from(JSON.stringify(report));
    if (data.length > Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024)) throw Object.assign(new Error('Output limit.'), {code:'OUTPUT_LIMIT'});
    await fs.writeFile(output, data, {mode:0o600, flag:'wx'});
    return {outputPath:output, size:data.length, provider:'local', logger:'goofy-env', syntax:'json', observationStatus: ['completed','runtime_error','timeout'].includes(report.trace?.diagnostics?.status) ? report.trace.diagnostics.status : 'unknown', stats:result.stats, summaryLimit:result.summaryLimit};
  } finally { await fs.rm(work,{recursive:true,force:true}); }
}
module.exports = {runGoofyEnv};
