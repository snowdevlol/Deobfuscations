'use strict';

// Static AST candidate only. Python never runs the submitted Luau. Resource
// limits reduce abuse but are not a filesystem/network security sandbox.
const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const ROOT = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const HEADER = '-- AZT UNVERIFIED AST CANDIDATE — NOT ORIGINAL SOURCE OR A VERIFIED PROGRAM\n' +
  '-- Inspection only. Runtime guards, injected effects and VM behavior are not reproduced.\n' +
  '-- Do not execute unknown output. Types/comments and original spelling are not preserved.\n\n';
const fail = (code, message) => Object.assign(new Error(message), { code });

async function runAzt(inputPath, outputPath, options = {}) {
  const cli = options.paths?.aztCandidate || path.join(ROOT, 'AZT', 'candidate.py');
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  const timeoutMs = Math.max(1000, Math.min(options.timeoutMs || 15000, 15000));
  const maxBytes = Math.min(options.maxOutputBytes || 4 * 1024 * 1024, 4 * 1024 * 1024);
  const python = process.env.PYTHON_BIN || 'python3';
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(cli))
    throw fail('AZT_UNAVAILABLE', 'Static worker unavailable');
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath))
    throw fail('AZT_FAILED', 'Output conflicts with existing file');
  let handle, created = false;
  try {
    const result = await (options.runProcess || runProcess)('/usr/bin/prlimit', [
      `--as=${256 * 1024 * 1024}`, `--fsize=${maxBytes}`, `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`,
      '--', python, '-B', '-s', '-E', path.resolve(cli), path.resolve(inputPath),
    ], { cwd: tmpDir, engineDir: path.dirname(path.resolve(cli)), timeoutMs, maxOutputBytes: maxBytes,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir, LANG: 'C.UTF-8' } });
    if (typeof result.stdout !== 'string' || !result.stdout.startsWith(HEADER))
      throw fail('AZT_FAILED', 'Invalid candidate output');
    const bytes = Buffer.from(result.stdout, 'utf8');
    if (bytes.length > maxBytes) throw fail('OUTPUT_LIMIT', 'Candidate exceeds output limit');
    handle = await fs.promises.open(outputPath, 'wx', 0o600); created = true;
    await handle.writeFile(bytes); await handle.close(); handle = undefined;
    return { outputPath, size: bytes.length, provider: 'local', partialAnalysis: true,
      inspectionOnly: true, partialKind: 'azt-candidate' };
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    if (created) await fs.promises.rm(outputPath, { force: true }).catch(() => {});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('AZT_UNAVAILABLE', 'Static worker unavailable');
    if (error.code === 'ENGINE_EXIT' && error.exitCode === 2) throw fail('AZT_UNSUPPORTED', 'Unsupported or malformed AZT input');
    throw fail('AZT_FAILED', 'Static analysis failed');
  }
}
module.exports = { runAzt, HEADER };
