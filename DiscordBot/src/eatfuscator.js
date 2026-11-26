'use strict';
// Static analysis only. Never execute submitted Lua, loaders, or output.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { runProcess } = require('./process-runner');
const fail = code => Object.assign(new Error(code), { code });
// Exact official 0.50.0 tag sample hash and published generator seed. The
// layout is a candidate inferred from this exact loader, not authentication.
const OFFICIAL_ALIASING_SHA256 = '489fabb4978810407d67da03983692bc3fd393f384f5a24c96f8a14b39e6971b';

async function runEatfuscator(inputPath, outputPath, options = {}) {
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const script = path.join(root, 'Eatfuscator', 'inner_image.py');
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') ||
      !fs.existsSync('/usr/bin/python3.11') || !fs.existsSync(script)) throw fail('EAT_UNAVAILABLE');
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath)) throw fail('EAT_FAILED');
  const data = await fs.promises.readFile(inputPath);
  if (!data.length || data.length > Math.min(options.maxInputBytes || 4*1024*1024, 4*1024*1024) || data.includes(0)) throw fail('INPUT_LIMIT');
  let seed = options.eatSeed, layout = options.eatLayout, metadata = false;
  if (seed === undefined && layout === undefined && crypto.createHash('sha256').update(data).digest('hex') === OFFICIAL_ALIASING_SHA256) {
    seed = 3053701286; layout = '1,2,3,0'; metadata = true;
  }
  if ((seed === undefined) !== (layout === undefined) || (seed !== undefined &&
      (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff ||
       typeof layout !== 'string' || !/^[0-3],[0-3],[0-3],[0-3]$/.test(layout) || new Set(layout.split(',')).size !== 4))) throw fail('EAT_OPTIONS');
  const dir = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'eat-'));
  let created = false;
  const started = Date.now();
  try {
    await fs.promises.chmod(dir, 0o700);
    const src = path.join(dir, 'input.lua');
    await fs.promises.writeFile(src, data, {mode: 0o600});
    const timeout = Math.max(1000, Math.min(options.timeoutMs || 150000, 180000));
    const max = Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024);
    const exec = async args => {
      const remaining = timeout - (Date.now() - started);
      if (remaining <= 0) throw fail('ETIMEDOUT');
      return (options.runProcess || runProcess)('/usr/bin/prlimit', ['--as=3221225472', '--fsize=33554432',
        `--cpu=${Math.ceil(remaining/1000)+1}`, '--nofile=128', '--', '/usr/bin/python3.11', '-B', '-s', '-E', script, src, ...args], {
        cwd: dir, cleanupProcessGroup: true, timeoutMs: remaining, maxOutputBytes: max,
        env: {PATH:'/usr/bin:/bin', HOME:dir, TMPDIR:dir, LANG:'C.UTF-8', PYTHONNOUSERSITE:'1'}
      });
    };
    let output, mode;
    if (seed !== undefined) {
      const prefix = ['--seed', String(seed), '--layout', layout];
      try {
        const result = await exec([...prefix, '--source', '--readable']);
        output = result.stdout || '-- Empty source-like candidate. Behavior is unverified.\n';
        mode = 'candidate';
      } catch (error) {
        if (error.code !== 'ENGINE_EXIT') throw error;
        const result = await exec([...prefix, '--pseudo']);
        output = result.stdout;
        mode = 'pseudo';
      }
    } else {
      const result = await exec(['--structure', '--constants']);
      const report = JSON.parse(result.stdout);
      for (const proto of report.structure?.prototypes || []) {
        for (const constant of proto.constants || []) {
          if (typeof constant.candidate_base64 !== 'string') continue;
          try { constant.candidate_utf8 = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.from(constant.candidate_base64, 'base64')); }
          catch { /* Binary candidate remains in base64. */ }
        }
      }
      output = JSON.stringify(report, null, 2) + '\n';
      mode = 'analysis';
    }
    const bytes = Buffer.from(output || '', 'utf8');
    if (!bytes.length) throw fail('EAT_FAILED');
    if (bytes.length > max) throw fail('OUTPUT_LIMIT');
    const file = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await file.writeFile(bytes); } finally { await file.close(); }
    return {outputPath, size:bytes.length, provider:'local', inspectionOnly:true, reviewWarning:true, eatMode:mode, officialSampleMetadata:metadata};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','EAT_UNAVAILABLE','EAT_OPTIONS'].includes(error.code)) throw error;
    if (['ENOENT','EACCES'].includes(error.code)) throw fail('EAT_UNAVAILABLE');
    throw fail('EAT_FAILED');
  } finally { await fs.promises.rm(dir, {recursive:true, force:true}).catch(() => {}); }
}
module.exports = {runEatfuscator, OFFICIAL_ALIASING_SHA256};
