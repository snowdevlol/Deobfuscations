'use strict';

// Static worker only: input is parsed as data, never evaluated. prlimit is a
// resource limiter, not a network/filesystem sandbox.
const fs = require('node:fs');
const path = require('node:path');
const luaparse = require('luaparse');
const {runProcess} = require('./process-runner');
const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const fail = (code, message) => Object.assign(new Error(message), {code});

async function runIronBrew2(inputPath, outputPath, options = {}) {
  const cli = options.paths?.ironbrewAdapter || path.join(root, 'IronBrew2', 'Original', 'adapter.py');
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  const timeoutMs = Math.max(1, Math.min(options.timeoutMs || 30000, 30000));
  const maxBytes = Math.min(options.maxOutputBytes || 4 * 1024 * 1024, 4 * 1024 * 1024);
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(cli))
    throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
  if (path.resolve(outputPath) === path.resolve(inputPath) || fs.existsSync(outputPath))
    throw fail('IRONBREW2_FAILED', 'Output conflicts with existing file');
  let created = false;
  try {
    const run = await (options.runProcess || runProcess)('/usr/bin/prlimit', [
      `--as=${512 * 1024 * 1024}`, `--fsize=${maxBytes}`, `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`,
      '--', process.env.PYTHON_BIN || 'python3', '-B', '-s', '-E', path.resolve(cli), path.resolve(inputPath),
    ], {cwd: tmpDir, timeoutMs, maxOutputBytes: maxBytes,
      env: {PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir, LANG: 'C.UTF-8'}});
    const source = run.stdout;
    if (typeof source !== 'string' || !source) throw fail('IRONBREW2_FAILED', 'Empty worker response');
    if (Buffer.byteLength(source) > maxBytes) throw fail('OUTPUT_LIMIT', 'Candidate exceeds output limit');
    try {
      const ast = luaparse.parse(source, {luaVersion: '5.1', scope: true});
      // Generated register, parameter and loop locals escaping their scope can
      // become globals. Conservatively reject these spellings even when the
      // original program genuinely used such global names.
      if (ast.globals.some(identifier => /^_*(?:v\d+|p\d+|[ikv]_\d+)$/.test(identifier.name)))
        throw new Error('unresolved generated register');
    } catch { throw fail('IRONBREW2_FAILED', 'Candidate failed Lua 5.1 syntax or scope validation'); }
    const handle = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await handle.writeFile(source, 'utf8'); } finally { await handle.close(); }
    return {outputPath, size: Buffer.byteLength(source), syntax: 'lua51'};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
    if (error.code === 'ENGINE_EXIT' && error.exitCode === 2) {
      // Map exact, known engine diagnostics to a public category. Never echo
      // worker stderr, which may contain input data or other private details.
      const lines = typeof error.stderr === 'string' ? error.stderr.split(/\r?\n/) : [];
      const diagnostic = lines.find(line => line === 'Unsupported or invalid IronBrew candidate: captured register crosses reconstructed branch scope');
      const failure = fail('IRONBREW2_UNSUPPORTED', 'Unsupported or invalid input');
      if (diagnostic) failure.reasonKey = 'captured_scope';
      throw failure;
    }
    throw fail('IRONBREW2_FAILED', 'Static analysis failed');
  }
}
module.exports = {runIronBrew2};
