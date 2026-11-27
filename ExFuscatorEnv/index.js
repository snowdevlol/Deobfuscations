'use strict';
// Independent runtime logger. The original Env and `.dump` are not modified.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {TextDecoder} = require('node:util');
const runPath = [path.resolve(__dirname, '../DiscordBot/src/process-runner.js'), path.resolve(__dirname, '../../src/process-runner.js')].find(p => fs.existsSync(p));
if (!runPath) throw Error('process runner unavailable');
const {runProcess} = require(runPath);
const MAX_INPUT = 4 * 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;
const error = code => Object.assign(new Error(code), {code});

async function runExfuscatorEnv(input, output, options = {}) {
  if (path.resolve(input) === path.resolve(output)) throw error('INVALID_SOURCE');
  const stat = await fs.promises.lstat(input);
  if (!stat.isFile() || !stat.size || stat.size > MAX_INPUT) throw error('INPUT_LIMIT');
  const data = await fs.promises.readFile(input);
  if (!data.length || data.length > MAX_INPUT || data.includes(0)) throw error('INVALID_SOURCE');
  try { new TextDecoder('utf-8', {fatal:true}).decode(data); } catch { throw error('INVALID_UTF8'); }
  let packageRoot;
  try { packageRoot = path.dirname(require.resolve('luau-web/package.json', {paths:[__dirname, path.resolve(__dirname, '../DiscordBot'), '/app']})); }
  catch { throw error('DUMPER_UNAVAILABLE'); }
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'exf-env-'));
  try {
    await fs.promises.chmod(work, 0o700);
    await fs.promises.mkdir(path.join(work, 'node_modules'));
    await fs.promises.cp(packageRoot, path.join(work, 'node_modules', 'luau-web'), {recursive:true, dereference:true, errorOnExist:true});
    await Promise.all(['runner.mjs', 'runtime.luau'].map(name => fs.promises.copyFile(path.join(__dirname, name), path.join(work, name))));
    await fs.promises.writeFile(path.join(work, 'input.lua'), data, {mode:0o600, flag:'wx'});
    const maxOutput = Math.min(options.maxOutputBytes || MAX_OUTPUT, MAX_OUTPUT);
    let result;
    try {
      result = await (options.runProcess || runProcess)('/usr/bin/python3', [path.join(__dirname, 'sandbox.py'), work, process.execPath], {
        timeoutMs: Math.min(options.timeoutMs || 60000, 60000), maxOutputBytes: maxOutput,
        env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8'}, cleanupProcessGroup:true,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      throw error('EXF_ENV_UNAVAILABLE');
    }
    if (!result.stderr.includes('EXF_ENV_SANDBOX_READY')) throw error('EXF_ENV_UNAVAILABLE');
    let doc, diagnostic;
    try {
      doc = JSON.parse(result.stdout);
      diagnostic = JSON.parse(doc.diagnostics);
      if (typeof doc.output !== 'string' || !doc.output.trim() || !diagnostic || typeof diagnostic.status !== 'string') throw Error('invalid result');
    } catch { throw error('EXF_ENV_FAILED'); }
    const warning = '-- ExFuscator Env: simulated partial behavioral trace; not recovered source or guaranteed replay-safe.\n' +
      '-- Callbacks are not executed or recovered; task scheduling and Roblox objects are simulated.\n';
    const body = warning + doc.output + '\n';
    if (Buffer.byteLength(body) > maxOutput) throw error('OUTPUT_LIMIT');
    await fs.promises.writeFile(output, body, {encoding:'utf8', mode:0o600, flag:'wx'});
    return {outputPath:output, size:Buffer.byteLength(body), syntax:'luau', diagnostic,
      partialAnalysis:true, partialKind:'exf-env-trace', provider:'local'};
  } finally {
    await fs.promises.rm(work, {recursive:true, force:true}).catch(() => {});
  }
}
module.exports = {runExfuscatorEnv};
