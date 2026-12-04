'use strict';

const { spawn } = require('node:child_process');
const { StringDecoder } = require('node:string_decoder');

const sandbox = require('./sandbox');

function runOnce(command, args, options = {}) {
  const timeoutMs = options.timeoutMs ?? 90000;
  const maxOutputBytes = options.maxOutputBytes ?? 1024 * 1024;
  return new Promise((resolve, reject) => {
    let child;
    let stdout = '';
    let stderr = '';
    const stdoutDecoder = new StringDecoder('utf8');
    const stderrDecoder = new StringDecoder('utf8');
    let capturedBytes = 0;
    let failure = null;
    let settled = false;
    let timer;
    // After the engine exits, its text is scanned before anyone sees it. A run that
    // reached outside the sandbox is refused — not scrubbed — because masking the
    // evidence would still deliver a file the boundary failed to contain.
    const screen = (result) => {
      const scan = sandbox.scanSandboxResult({ stdout: result?.stdout, stderr: result?.stderr });
      if (scan.verdict !== 'refused') return null;
      return Object.assign(new Error('engine output refused by the sandbox scan'), {
        code: 'SANDBOX_REFUSED', reasons: scan.reasons,
      });
    };
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) { reject(error); return; }
      const refused = screen(result);
      if (refused) { reject(refused); return; }
      resolve(result);
    };
    const stop = (error) => {
      if (failure) return;
      failure = error;
      if (child?.pid) {
        try {
          if (process.platform !== 'win32' && child.detached) process.kill(-child.pid, 'SIGKILL');
          else child.kill('SIGKILL');
        } catch {}
      }
    };
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env || process.env,
        shell: false,
        windowsHide: true,
        detached: process.platform !== 'win32',
        stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      return finish(error);
    }
    const capture = (target) => (chunk) => {
      if (failure) return;
      capturedBytes += chunk.length;
      if (capturedBytes > maxOutputBytes) {
        stop(Object.assign(new Error('process output exceeded limit'), { code: 'OUTPUT_LIMIT' }));
        return;
      }
      if (target === 'stdout') stdout += stdoutDecoder.write(chunk);
      else stderr += stderrDecoder.write(chunk);
    };
    child.stdout.on('data', capture('stdout'));
    child.stderr.on('data', capture('stderr'));
    if (options.input !== undefined) {
      child.stdin.on('error', (error) => {
        if (error.code !== 'EPIPE' && !settled) stop(error);
      });
      child.stdin.end(options.input);
    }
    child.on('error', (error) => finish(error));
    // Reap the worker's remaining process group even on normal parent exit.
    // Opt-in: other tools may intentionally outlive their direct child.
    if (options.cleanupProcessGroup && process.platform !== 'win32') {
      child.on('exit', () => {
        if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }
      });
    }
    child.on('close', (code, signal) => {
      stdout += stdoutDecoder.end();
      stderr += stderrDecoder.end();
      if (failure) {
        failure.stderr = stderr;
        return finish(failure);
      }
      if (code !== 0) {
        const error = Object.assign(new Error(`process exited with code ${code}`), { code: 'ENGINE_EXIT', exitCode: code, signal, stdout, stderr });
        return finish(error);
      }
      finish(null, { stdout, stderr, code });
    });
    timer = setTimeout(() => stop(Object.assign(new Error('process timed out'), { code: 'ETIMEDOUT' })), timeoutMs);
    timer.unref?.();
  });
}

// Two things happen here and nowhere else: the engine is put inside the boundary,
// and its text is scanned after it exits.
//
// A kernel that refuses the boundary (unprivileged user namespaces are disabled in
// some containers) must not turn every command into an error, so that specific
// failure is retried once without it and marked `sandbox: 'unavailable'` — visible,
// not silent, and never confused with a clean sandboxed run.
async function runProcess(command, args, options = {}) {
  const plan = options.sandbox === false ? { mode: 'none' } : sandbox.sandboxPlan();
  if (plan.mode !== 'bwrap') {
    const result = await runOnce(command, args, options);
    return { ...result, sandbox: plan.mode };
  }
  const wrapped = sandbox.wrapInvocation({
    command, args, cwd: options.cwd, jobDir: options.jobDir, engineDir: options.engineDir || options.cwd, readOnlyPaths: options.readOnlyPaths,
  }, plan);
  try {
    const result = await runOnce(wrapped.command, wrapped.args, options);
    return { ...result, sandbox: 'bwrap' };
  } catch (error) {
    const refused = /namespace|Operation not permitted|bwrap/i.test(String(error?.stderr || ''));
    if (error?.code !== 'ENGINE_EXIT' || !refused) throw error;
    const result = await runOnce(command, args, options);
    return { ...result, sandbox: 'unavailable' };
  }
}

module.exports = { runProcess };
