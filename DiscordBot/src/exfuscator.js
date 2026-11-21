'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;
const BANNER = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n';
const STOP = 'error("UNRESOLVED: runtime guards and environment have not been recovered")\n';

function hasLifterPrototype(text) {
  return /\bprototype_\d+\s*=\s*function\b/.test(text);
}

function hasRequiredPartialLiftNotices(text) {
  return typeof text === 'string' && text.startsWith(BANNER) && text.includes(STOP);
}

async function runExfuscator(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'EXF_FAILED'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const engine = path.join(root, 'ExFuscator');
  const deps = process.env.EXFUSCATOR_DEPS || process.env.GOOFY_DEPS || path.join(root, 'GoofyScrator', '.bot-deps');
  const sandbox = path.join(__dirname, 'exfuscator-sandbox.py');
  const files = ['decompile.py', 'cleanup.py', 'exfuscator.py', 'discover.py', 'exvm_transport.py', 'transport.py', 'vm_decode.py', 'vm_constants.py', 'vm_instructions.py'];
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
      result = await runProcess('/usr/bin/python3.11', [sandbox, work], {
        cwd:work, env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8', PYTHONNOUSERSITE:'1', PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 90000, 90000), maxOutputBytes:16384,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const code = /EXF_SANDBOX_UNAVAILABLE/.test(cause.stderr || '') || ['ENOENT', 'EACCES'].includes(cause.code)
        ? 'EXF_UNAVAILABLE' : 'EXF_FAILED';
      throw Object.assign(new Error('ExFuscator analysis failed or this variant is unsupported.'), {code, cause});
    }
    if (!/EXF_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Sandbox did not initialize.'), {code:'EXF_UNAVAILABLE'});
    const produced = path.join(work, 'result.lua');
    const stat = await fs.promises.lstat(produced);
    const maxOutput = Math.min(options.maxOutputBytes || MAX_OUTPUT, MAX_OUTPUT);
    if (!stat.isFile() || !stat.size || stat.size > maxOutput) throw Object.assign(new Error('Invalid output.'), {code:'EXF_FAILED'});
    const data = await fs.promises.readFile(produced);
    const text = data.toString('utf8');
    if (!hasRequiredPartialLiftNotices(text)) {
      throw Object.assign(new Error('Missing partial-output safety notices.'), {code:'EXF_FAILED'});
    }
    if (!hasLifterPrototype(text)) {
      throw Object.assign(new Error('unsupported format: not a lifter partial lift'), {code:'EXF_UNSUPPORTED'});
    }
    await fs.promises.writeFile(outputPath, data, {mode:0o600, flag:'wx'});
    const cleanupStatus = /^CLEANUP_STATUS=(applied|failed)(?:;REASON=([^\r\n]*))?$/m.exec(String(result.stdout || ''));
    return {stdout:'', stderr:'', size:data.length, provider:'local', syntax:'lua52',
            partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath,
            cleanupApplied: cleanupStatus?.[1] === 'applied',
            ...(cleanupStatus?.[1] === 'failed' ? {cleanupFailed:true, cleanupError: cleanupStatus[2] || 'unknown'} : {})};
  } catch (error) {
    if (!error.code || error.code === 'ENOENT' || error.code === 'EEXIST') {
      throw Object.assign(new Error('ExFuscator analysis failed or produced no valid output.'), {code:'EXF_FAILED', cause:error});
    }
    throw error;
  } finally {
    await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{});
  }
}

module.exports = {runExfuscator, hasLifterPrototype, hasRequiredPartialLiftNotices};
