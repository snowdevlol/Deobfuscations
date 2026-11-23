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
  const cli = options.paths?.ironbrewAdapter || path.join(root, 'IronBrew2', 'bot_adapter.py');
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  const timeoutMs = Math.max(1, Math.min(options.timeoutMs || 30000, 30000));
  const maxBytes = Math.min(options.maxOutputBytes || 4 * 1024 * 1024, 4 * 1024 * 1024);
  const rawPath = `${outputPath}.raw.lua`;
  const reportPath = `${outputPath}.recovery.json`;
  const paths = [outputPath, rawPath, reportPath];
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(cli))
    throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
  if (paths.some(p => path.resolve(p) === path.resolve(inputPath) || fs.existsSync(p)))
    throw fail('IRONBREW2_FAILED', 'Output conflicts with existing file');
  const created = [];
  try {
    const run = await (options.runProcess || runProcess)('/usr/bin/prlimit', [
      `--as=${512 * 1024 * 1024}`, `--fsize=${maxBytes}`, `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`,
      '--', process.env.PYTHON_BIN || 'python3', '-B', '-s', '-E', path.resolve(cli), path.resolve(inputPath),
    ], {cwd: tmpDir, timeoutMs, maxOutputBytes: 32 * 1024 * 1024,
      env: {PATH: process.env.PATH || '/usr/bin:/bin', HOME: tmpDir, TMPDIR: tmpDir, LANG: 'C.UTF-8'}});
    const data = JSON.parse(run.stdout);
    if (!data || typeof data.raw !== 'string' || typeof data.optimized !== 'string' ||
        !data.report || data.report.status !== 'candidate' || data.report.semantic_equivalence_status !== 'not verified')
      throw fail('IRONBREW2_FAILED', 'Invalid worker response');
    const report = JSON.stringify(data.report, null, 2) + '\n';
    const contents = [data.optimized, data.raw, report];
    if (contents.some(s => !s || Buffer.byteLength(s) > maxBytes))
      throw fail('OUTPUT_LIMIT', 'Candidate exceeds output limit');
    try {
      for (const source of [data.optimized, data.raw]) luaparse.parse(source, {luaVersion: '5.1'});
    } catch { throw fail('IRONBREW2_FAILED', 'Candidate failed Lua 5.1 syntax validation'); }
    for (let i = 0; i < paths.length; i++) {
      const handle = await fs.promises.open(paths[i], 'wx', 0o600);
      created.push(paths[i]);
      try { await handle.writeFile(contents[i], 'utf8'); } finally { await handle.close(); }
    }
    return {outputPath, size: Buffer.byteLength(data.optimized), syntax: 'lua51',
      ironbrewRaw: {outputPath: rawPath}, ironbrewReport: {outputPath: reportPath}};
  } catch (error) {
    for (const p of created) await fs.promises.rm(p, {force:true}).catch(() => {});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
    if (error.code === 'ENGINE_EXIT' && error.exitCode === 2) throw fail('IRONBREW2_UNSUPPORTED', 'Unsupported or invalid input');
    throw fail('IRONBREW2_FAILED', 'Static analysis failed');
  }
}
module.exports = {runIronBrew2};
