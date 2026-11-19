'use strict';

// The supplied engine is left untouched. Each run receives a private copy,
// and requires Linux namespaces + a chroot with no network, credentials, host
// home or application tree. If isolation cannot be established, fail closed.
const fs = require('node:fs/promises');
const constants = require('node:fs').constants;
const path = require('node:path');
const { runProcess } = require('./process-runner');

async function runDynamicLuau(toolKey, inputPath, outputPath, options = {}) {
  const plugins = { luraph15: 'luraph_v15', ironbrew1: 'ironbrew1' };
  const plugin = plugins[toolKey];
  if (!plugin || path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('invalid engine'), { code: 'DYNAMIC_FAILED' });
  await fs.rm(outputPath, { force: true });
  const engine = path.join(options.toolsRoot || process.env.TOOLS_ROOT || path.resolve(__dirname, '../..'), 'Luraph', 'v15', 'deobf');
  const bin = options.runtimeDir || process.env.LURAPH_LUAU_DIR || '';
  if (process.platform !== 'linux' || !bin) throw Object.assign(new Error('isolated runtime unavailable'), { code: 'DYNAMIC_UNAVAILABLE' });
  try {
    await Promise.all([fs.access(path.join(engine, 'deob.py')), fs.access(path.join(bin, 'luau'), constants.X_OK), fs.access(path.join(bin, 'luau-ast'), constants.X_OK)]);
  } catch { throw Object.assign(new Error('isolated runtime unavailable'), { code: 'DYNAMIC_UNAVAILABLE' }); }
  const temp = await fs.mkdtemp(path.join(options.tmpDir || path.dirname(outputPath), 'dynamic-'));
  try {
    const root = path.join(temp, 'root'), work = path.join(root, 'work');
    await fs.mkdir(path.join(work, 'tmp'), { recursive: true, mode: 0o700 });
    await fs.cp(engine, path.join(work, 'engine'), {
      recursive: true,
      filter: async source => {
        if (path.basename(source) === '__pycache__' || path.basename(source) === 'bin') return false;
        const info = await fs.lstat(source);
        return info.isDirectory() || info.isFile();
      },
    });
    await fs.mkdir(path.join(work, 'engine', 'bin'));
    await fs.copyFile(path.join(bin, 'luau'), path.join(work, 'engine', 'bin', 'luau'));
    await fs.copyFile(path.join(bin, 'luau-ast'), path.join(work, 'engine', 'bin', 'luau-ast'));
    await fs.chmod(path.join(work, 'engine', 'bin', 'luau'), 0o755);
    await fs.chmod(path.join(work, 'engine', 'bin', 'luau-ast'), 0o755);
    await fs.copyFile(inputPath, path.join(work, 'input.lua'));
    try {
      await (options.runProcess || runProcess)('/usr/bin/unshare',
        ['--user', '--map-root-user', '--mount', '--net', '--pid', '--fork', '--kill-child=SIGKILL',
          '/bin/sh', path.join(__dirname, 'dynamic-luau-sandbox.sh'), root, plugin], {
          cwd: temp, timeoutMs: options.timeoutMs || 150000, maxOutputBytes: 1024 * 1024,
          env: { PATH: '/usr/bin:/bin', HOME: '/work', TMPDIR: '/work/tmp', LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1' },
        });
    } catch (error) {
      if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
      const marker = String(error.stderr || '');
      // No engine execution is attempted without successfully entering all
      // namespaces, mounting the jail and dropping capabilities.
      if (['ENOENT', 'EACCES'].includes(error.code) || /unshare:|mount:|chroot:|setpriv:|prlimit:/.test(marker)) {
        throw Object.assign(new Error('isolation unavailable'), { code: 'DYNAMIC_UNAVAILABLE' });
      }
      throw Object.assign(new Error('dynamic engine failed'), { code: 'DYNAMIC_FAILED' });
    }
    const resultPath = path.join(work, 'result.luau');
    let file;
    try {
      file = await fs.open(resultPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const info = await file.stat();
      if (!info.isFile() || !info.size || info.size > (options.maxOutputBytes || 8 * 1024 * 1024)) throw new Error('invalid output');
      const contents = await file.readFile();
      const source = new TextDecoder('utf-8', { fatal: true }).decode(contents);
      const trace = /^-- Deobfuscated by deobf \(dynamic trace\)\s*$/m.test(source.slice(0, 1024));
      await fs.writeFile(outputPath, contents, { mode: 0o600 });
      return { size: contents.length, dynamicMode: trace ? 'trace' : 'candidate' };
    } catch { throw Object.assign(new Error('invalid result'), { code: 'DYNAMIC_FAILED' }); }
    finally { if (file) await file.close(); }
  } finally { await fs.rm(temp, { recursive: true, force: true }).catch(() => {}); }
}

module.exports = { runDynamicLuau };
