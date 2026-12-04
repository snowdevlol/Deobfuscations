'use strict';

// MoonVeil-only sandbox layout: the engine and explicit dependencies are
// read-only, while the per-run job directory is the sole writable bind mount.
const path = require('node:path');
const { sandboxPlan, wrapInvocation } = require('./sandbox');
const { runProcess } = require('./process-runner');

async function runMoonveilProcess(command, args, options = {}) {
  const { jobDir, engineDir, readOnlyPaths = [], ...processOptions } = options;
  const plan = sandboxPlan();
  if (plan.mode !== 'bwrap') return runProcess(command, args, processOptions);
  const job = path.resolve(jobDir);
  const cwd = path.resolve(processOptions.cwd || job);
  const engine = engineDir ? path.resolve(engineDir) : null;
  if (engine && (job === engine || engine.startsWith(job + path.sep) || job.startsWith(engine + path.sep))) {
    throw new Error('MoonVeil job and engine paths overlap');
  }
  const wrapped = wrapInvocation({command, args, cwd:job, engineDir:engine}, plan);
  const tmp = wrapped.args.findIndex((arg, i) => arg === '--tmpfs' && wrapped.args[i + 1] === '/tmp');
  const firstMount = wrapped.args.findIndex((arg, i) =>
    (arg === '--ro-bind-try' && engine && wrapped.args[i + 1] === engine) ||
    (arg === '--bind' && wrapped.args[i + 1] === job));
  const chdir = wrapped.args.indexOf('--chdir');
  if (tmp < 0 || firstMount < 0 || tmp < firstMount || chdir < 0) throw new Error('Unexpected sandbox layout');
  wrapped.args[chdir + 1] = cwd;
  wrapped.args.splice(tmp, 2);
  const extra = [];
  for (const p of readOnlyPaths) {
    if (!path.isAbsolute(p) || path.resolve(p) === path.parse(p).root) throw new Error('Invalid MoonVeil dependency path');
    extra.push('--ro-bind-try', p, p);
  }
  wrapped.args.splice(firstMount, 0, '--tmpfs', '/tmp', ...extra);
  const result = await runProcess(wrapped.command, wrapped.args, {...processOptions, cwd:job, sandbox:false});
  return {...result, sandbox:'bwrap'};
}
module.exports = {runMoonveilProcess};
