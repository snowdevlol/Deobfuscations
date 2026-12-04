'use strict';

// Scope the mount correction to Rbx.lol. Never expose the rest of the bot to
// the input; the engine is read-only and the job directory is writable.
const path = require('node:path');
const { sandboxPlan, wrapInvocation } = require('./sandbox');
const { runProcess } = require('./process-runner');

async function runRbxlol(command, args, options, jobDir) {
  const plan = sandboxPlan();
  if (plan.mode !== 'bwrap') return runProcess(command, args, options);
  const engine = path.resolve(options.cwd);
  const job = path.resolve(jobDir);
  if (job === engine || engine.startsWith(job + path.sep) || job.startsWith(engine + path.sep)) {
    throw Object.assign(new Error('Rbx.lol job and engine paths overlap'), { code: 'RBXLOL_SANDBOX_FAILED' });
  }
  const wrapped = wrapInvocation({ command, args, cwd: job, engineDir: engine }, plan);
  // The shared wrapper currently creates /tmp after the bind mounts, hiding
  // jobs under /tmp. Move its private tmpfs before the two mounts instead.
  const at = wrapped.args.findIndex((arg, i) => arg === '--tmpfs' && wrapped.args[i + 1] === '/tmp');
  // Locate the engine bind without assuming where system mounts end.
  const engineBind = wrapped.args.findIndex((arg, i) => arg === '--ro-bind-try' && wrapped.args[i + 1] === engine);
  if (at < 0 || engineBind < 0 || at < engineBind) throw new Error('Unexpected sandbox layout');
  wrapped.args.splice(at, 2);
  wrapped.args.splice(engineBind, 0, '--tmpfs', '/tmp');
  const result = await runProcess(wrapped.command, wrapped.args, { ...options, cwd: job, sandbox: false });
  return { ...result, sandbox: 'bwrap' };
}
module.exports = { runRbxlol };
