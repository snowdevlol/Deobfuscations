'use strict';
// User-supplied version-specific engines. The capture engine executes uploaded
// Luau without an OS sandbox. The 14.3 static engine never
// runs Lua; its optional capture fallback is a trace, NOT recovered source.
const fs = require('node:fs');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const sandbox = path.join(__dirname, 'luraph-sandbox.py');

async function tryArchive(source, work, version, options = {}) {
  if (!['14.3','14.3-trace','14.7'].includes(version)) return null;
  const traceMode = version === '14.3-trace';
  const boundedLift = version === '14.7' && options.archiveBoundedLift === true;
  const staticMode = version === '14.3';
  const archive = path.join(root, 'Luraph', staticMode ? 'archive143' : 'archive147');
  const entry = staticMode ? 'bot_adapter.py' : 'deob.py';
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11') ||
      !fs.existsSync(sandbox) || !fs.existsSync(path.join(archive, 'engine', entry)) ||
      (!staticMode && (!fs.existsSync(path.join(archive, 'runtime', 'luau')) ||
      !fs.existsSync(path.join(archive, 'runtime', 'luau-ast'))))) return null;
  const job = path.join(work, traceMode ? 'archive-trace-job' : boundedLift ? 'archive-bounded-job' : 'archive-job');
  await fs.promises.mkdir(job, {mode:0o700});
  await fs.promises.cp(path.join(archive, 'engine'), path.join(job, 'engine'), {recursive:true});
  if (!staticMode) {
    await fs.promises.mkdir(path.join(job, 'engine', 'bin'), {recursive:true});
    for (const name of ['luau', 'luau-ast']) {
      const target = path.join(job, 'engine', 'bin', name);
      await fs.promises.copyFile(path.join(archive, 'runtime', name), target);
      await fs.promises.chmod(target, 0o755);
    }
  }
  await fs.promises.mkdir(path.join(job, 'tmp'));
  await fs.promises.writeFile(path.join(job, 'input.lua'), source, {mode:0o600, flag:'wx'});
  const timeoutMs = Math.max(1000, Math.min(options.archiveTimeoutMs || 90000, options.timeoutMs || 100000, 100000));
  let result;
  try {
    result = await (options.archiveRunProcess || runProcess)('/usr/bin/python3.11', [sandbox, job, version, '--unconfined', ...(boundedLift ? ['--bounded-lift'] : [])], {
      cwd:job, timeoutMs, maxOutputBytes:2*1024*1024, cleanupProcessGroup:true,
      env:{PATH:'/usr/bin:/bin', HOME:job, TMPDIR:path.join(job,'tmp'), LANG:'C.UTF-8'}
    });
  } catch (error) {
    if (error?.code === 'ETIMEDOUT') { try { options.onArchiveTimeout?.(); } catch {} }
    return null;
  }
  if (!result.stderr?.includes('LURAPH_ENGINE_READY\n')) return null;
  if (traceMode) {
    if (!result.stderr.includes('LURAPH_RESULT_KIND=trace\n') ||
        !result.stderr.includes('[*] run status: finished')) return null;
  } else if (!result.stderr.includes('LURAPH_RESULT_KIND=devirt\n')) return null;
  // Never follow a symlink created by a worker; cap and validate before return.
  let file;
  try {
    file = await fs.promises.open(path.join(job, 'result.luau'), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > 4*1024*1024) return null;
    const bytes = await file.readFile();
    if (bytes.length !== stat.size || bytes.includes(0)) return null;
    let text;
    try { text = new TextDecoder('utf-8', {fatal:true}).decode(bytes); } catch { return null; }
    if (!text.trim()) return null;
    if (traceMode && !/^-- [1-9]\d* statements? recorded\b/m.test(text)) return null;
    // Always syntax-check the returned candidate independently, never execute it.
    const check = await (options.archiveRunProcess || runProcess)('/usr/bin/prlimit', [
      '--as=4294967296', '--fsize=8388608', '--nofile=64', '--cpu=6',
      '--', process.execPath, '--max-old-space-size=256', path.join(__dirname, 'luraph-layout-check.js')
    ], {cwd:work, timeoutMs:5000, maxOutputBytes:4096, cleanupProcessGroup:true, input:text,
      env:{PATH:'/usr/bin:/bin', HOME:work, TMPDIR:work, LANG:'C.UTF-8'}});
    if (check.stdout !== 'OK\n') return null;
    const partial = boundedLift || staticMode || /\berror\s*\(\s*["']devirt:|\b[1-9]\d* unlifted blocks?\b/i.test(text + '\n' + result.stderr);
    const warning = traceMode
      ? '-- Behavior trace from a simulated run; NOT recovered source. Unseen branches are missing.\n'
      : boundedLift ? '-- Bounded experimental VM analysis, NOT recovered application source. Incomplete and unverified; do not execute.\n'
      : partial ? '-- Partial, unverified recovery; unresolved blocks or devirtualization errors remain.\n'
      : '-- Experimental recovery; completeness and behavior are not verified.\n';
    const body = boundedLift ? text.replace(/^-- deobfuscated by kfc\r?\n/i, '') : text;
    return {bytes:Buffer.from(warning + body, 'utf8'), partial, trace:traceMode, vmAnalysis:boundedLift};
  } catch { return null; }
  finally { if (file) await file.close(); }
}
const tryArchive147 = (source, work, options) => tryArchive(source, work, '14.7', options);
const tryArchive143 = (source, work, options) => tryArchive(source, work, '14.3', options);
const tryArchive143Trace = (source, work, options) => tryArchive(source, work, '14.3-trace', options);
module.exports = {tryArchive143, tryArchive143Trace, tryArchive147};
