'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;
const BANNER = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n';
const STOP = 'error("UNRESOLVED: runtime guards and environment have not been recovered")\n';

async function runExfuscator(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'EXF_FAILED'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const engine = path.join(root, 'ExFuscator');
  const deps = process.env.EXFUSCATOR_DEPS || process.env.GOOFY_DEPS || path.join(root, 'GoofyScrator', '.bot-deps');
  const sandbox = path.join(__dirname, 'exfuscator-sandbox.py');
  const files = ['cleanup.py', 'exfuscator.py', 'transport.py'];
  const flags = options.exfFlags || [];
  if (!Array.isArray(flags) || flags.length > 20 || flags.some(flag => typeof flag !== 'string' || flag.length > 256)) {
    throw Object.assign(new Error('Invalid ExFuscator cleanup options.'), {code:'EXF_FAILED'});
  }
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11') || !fs.existsSync(sandbox)
      || !fs.existsSync(path.join(__dirname, 'goofy-sandbox.py'))
      || files.some(name => !fs.existsSync(path.join(engine, name)))
      || ['luaparser', 'antlr4', 'multimethod'].some(name => !fs.existsSync(path.join(deps, name)))
      || !fs.existsSync(path.join(root, 'GoofyScrator', 'lua_parse.py'))) {
    throw Object.assign(new Error('ExFuscator analyzer or sandbox dependencies unavailable.'), {code:'EXF_UNAVAILABLE'});
  }
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'exfuscator-job-'));
  try {
    const inputStat = await fs.promises.lstat(inputPath);
    if (!inputStat.isFile() || !inputStat.size || inputStat.size > MAX_INPUT) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > MAX_INPUT || input.includes(0)) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
    await fs.promises.mkdir(path.join(work, 'ExFuscator'));
    await fs.promises.mkdir(path.join(work, 'GoofyScrator'));
    await fs.promises.mkdir(path.join(work, 'deps'));
    await fs.promises.mkdir(path.join(work, 'tmp'));
    for (const name of files) await fs.promises.copyFile(path.join(engine, name), path.join(work, 'ExFuscator', name));
    await fs.promises.copyFile(path.join(root, 'GoofyScrator', 'lua_parse.py'), path.join(work, 'GoofyScrator', 'lua_parse.py'));
    for (const name of ['luaparser', 'antlr4', 'multimethod']) {
      await fs.promises.cp(path.join(deps, name), path.join(work, 'deps', name), {recursive:true, filter: src => !src.includes('__pycache__')});
    }
    await fs.promises.writeFile(path.join(work, 'input.lua'), input, {mode:0o600, flag:'wx'});
    let result;
    try {
      result = await runProcess('/usr/bin/python3.11', [sandbox, work, ...flags], {
        cwd:work, env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8', PYTHONNOUSERSITE:'1', PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 90000, 90000), maxOutputBytes:65536,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const code = /EXF_SANDBOX_UNAVAILABLE/.test(cause.stderr || '') || ['ENOENT', 'EACCES'].includes(cause.code)
        ? 'EXF_UNAVAILABLE' : /Cleanup failed: unsupported format:/.test(cause.stderr || '') ? 'EXF_UNSUPPORTED' : 'EXF_FAILED';
      throw Object.assign(new Error(code === 'EXF_UNSUPPORTED' ? 'unsupported format: expected a partial lift' : 'ExFuscator cleanup failed.'), {code, cause});
    }
    if (!/EXF_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Sandbox did not initialize.'), {code:'EXF_UNAVAILABLE'});
    const produced = path.join(work, 'result.lua');
    const stat = await fs.promises.lstat(produced);
    const maxOutput = Math.min(options.maxOutputBytes || MAX_OUTPUT, MAX_OUTPUT);
    if (!stat.isFile() || !stat.size || stat.size > maxOutput) throw Object.assign(new Error('Invalid output.'), {code:'EXF_FAILED'});
    const raw = await fs.promises.readFile(produced);
    const text = new TextDecoder('utf-8', {fatal:true}).decode(raw);
    const body = text.startsWith(BANNER) ? text.slice(BANNER.length) : text;
    // Protect the reading candidate without changing the enabled cleanup passes.
    let candidate = BANNER + '-- Cleanup may change behavior. Do not execute this candidate.\n' + STOP + body;
    if (flags.includes('--report')) {
      const report = result.stderr.split('\n').filter(line => line && line !== 'EXF_SANDBOX_READY');
      candidate += '\n-- Cleanup report (verification not run):\n' + report.map(line => '-- ' + line).join('\n') + '\n';
    }
    const data = Buffer.from(candidate, 'utf8');
    if (data.length > maxOutput) throw Object.assign(new Error('Output exceeds limit.'), {code:'OUTPUT_LIMIT'});
    await fs.promises.writeFile(outputPath, data, {mode:0o600, flag:'wx'});
    return {stdout:'', stderr:'', size:data.length, provider:'local', syntax:'lua52',
            partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath};
  } catch (error) {
    if (!error.code || error.code === 'ENOENT' || error.code === 'EEXIST') {
      throw Object.assign(new Error('ExFuscator analysis failed or produced no valid output.'), {code:'EXF_FAILED', cause:error});
    }
    throw error;
  } finally {
    await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{});
  }
}

module.exports = {runExfuscator};
