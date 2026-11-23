'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');

// The engine executes the input. Never provide an unsandboxed fallback.
async function runLuraph15(input, output, options = {}, locations) {
  if (process.platform !== 'linux') throw Object.assign(new Error('Linux namespace isolation is required.'), { code: 'LPH_UNAVAILABLE' });
  if (path.resolve(input) === path.resolve(output)) throw Object.assign(new Error('Input and output must differ.'), { code: 'LPH_FAILED' });
  const inputStat = await fs.stat(input);
  if (!inputStat.isFile() || inputStat.size > 550 * 1024) throw Object.assign(new Error('Luraph v15 input exceeds 550 KiB.'), { code: 'LPH_INPUT_LIMIT' });
  await fs.rm(output, { force: true });
  const runner = path.join(locations.toolsRoot, 'Luraph v15', 'run-isolated.sh');
  let result;
  try {
    const timeoutMs = options.timeoutMs || 150000;
    // Reserve delivery time even when the operator configures a shorter timeout.
    const wallSeconds = Math.max(0.1, Math.min(125, timeoutMs / 1000 - Math.min(15, timeoutMs / 2000)));
    result = await (options.runProcess || runProcess)(runner, [path.resolve(input), path.resolve(output), wallSeconds.toFixed(2)], {
      cwd: options.tmpDir || path.dirname(input), timeoutMs,
      maxOutputBytes: 256 * 1024,
      env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'C.UTF-8', TMPDIR: path.resolve(options.tmpDir || path.dirname(input)) },
    });
    const modes = String(result.stdout || '').match(/^LPH_V1:MODE=(lift|trace)$/gm) || [];
    const syntaxes = String(result.stdout || '').match(/^LPH_V1:SYNTAX=(valid|unverified)$/gm) || [];
    const runtimes = String(result.stdout || '').match(/^LPH_V1:RUNTIME=(finished|incomplete)$/gm) || [];
    const lifts = String(result.stdout || '').match(/^LPH_V1:LIFT=\d+,\d+,\d+,\d+$/gm) || [];
    const reasons = String(result.stdout || '').match(/^LPH_V1:REASON=(lift_timeout|lift_unavailable|lift_failed|lift_unlifted)$/gm) || [];
    const http = String(result.stdout || '').match(/^LPH_V1:HTTP=observed$/gm) || [];
    const stat = await fs.lstat(output).catch(error => {
      if (error.code === 'ENOENT') throw Object.assign(new Error('Luraph produced no output.'), { code: 'LPH_FAILED', cause: error });
      throw error;
    });
    if (modes.length !== 1 || syntaxes.length !== 1 || runtimes.length !== 1 || lifts.length > 1 || reasons.length > 1 || http.length > 1 || (modes[0].endsWith('=lift') && (lifts.length !== 1 || reasons.length)) || !stat.isFile() || stat.size === 0 || stat.size > (options.maxOutputBytes || 8 * 1024 * 1024)) {
      throw Object.assign(new Error('Invalid or oversized Luraph output.'), { code: 'LPH_FAILED' });
    }
    const counts = lifts.length ? lifts[0].split('=')[1].split(',').map(Number) : [];
    return { size: stat.size, luraphMode: modes[0].split('=')[1], syntax: syntaxes[0].endsWith('=valid') ? 'luau' : undefined,
      luraphSyntaxValid: syntaxes[0].endsWith('=valid'), luraphRuntimeIncomplete: runtimes[0].endsWith('=incomplete'),
      luraphHttpObserved: http.length === 1, luraphFallbackReason: reasons.length ? reasons[0].split('=')[1] : undefined,
      luraphLiftIssues: counts.length ? { functions: counts[0], unlifted: counts[1], jumps: counts[2], unresolved: counts[3] } : null };
  } catch (error) {
    await fs.rm(output, { force: true }).catch(() => {});
    if (['ENOENT', 'EACCES'].includes(error.code) || /^LPH_ERROR=(?:DEPENDENCY|ISOLATION_UNAVAILABLE|SETUP_FAILED)$/m.test(error.stderr || '') || /unshare failed|mount.*(permitted|denied)/i.test(error.stderr || '')) {
      throw Object.assign(new Error('Luraph engine or required isolation unavailable.'), { code: 'LPH_UNAVAILABLE', cause: error });
    }
    if (error.code === 'ENGINE_EXIT') {
      // The launcher also wraps failures from the engine: do not claim that a
      // file is unsupported when setup or the engine may have failed instead.
      throw Object.assign(new Error('Luraph processing failed.'), { code: 'LPH_FAILED', cause: error });
    }
    throw error;
  }
}
module.exports = { runLuraph15 };
