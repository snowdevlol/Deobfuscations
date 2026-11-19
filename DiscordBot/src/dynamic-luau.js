'use strict';

// The supplied engine is left untouched. Each run receives a private copy.
// Prefer Linux namespaces + chroot; when unavailable, require both Landlock
// and seccomp. Neither mode receives credentials or network access. Fail closed.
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
  if (process.platform !== 'linux') throw Object.assign(new Error('isolated runtime unavailable'), { code: 'DYNAMIC_UNAVAILABLE' });
  if (!bin) throw Object.assign(new Error('runtime missing'), { code: 'DYNAMIC_RUNTIME_MISSING' });
  try {
    await Promise.all([fs.access(path.join(engine, 'deob.py')), fs.access(path.join(bin, 'luau'), constants.X_OK), fs.access(path.join(bin, 'luau-ast'), constants.X_OK)]);
  } catch { throw Object.assign(new Error('runtime missing'), { code: 'DYNAMIC_RUNTIME_MISSING' }); }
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
    const run = options.runProcess || runProcess;
    const started = Date.now(), timeoutMs = options.timeoutMs || 150000;
    const env = { PATH: '/usr/bin:/bin', HOME: '/work', TMPDIR: '/work/tmp', LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1' };
    try {
      await run('/usr/bin/unshare',
        ['--user', '--map-root-user', '--mount', '--net', '--pid', '--fork', '--kill-child=SIGKILL',
          '/bin/sh', path.join(__dirname, 'dynamic-luau-sandbox.sh'), root, plugin, options.traceOnly ? 'trace' : 'candidate'],
        { cwd: temp, timeoutMs, maxOutputBytes: 1024 * 1024, env });
    } catch (error) {
      if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(error.code)) throw error;
      // The marker is emitted only after chroot, capability drop and limits.
      // If execution started, never run the submitted script a second time.
      if (/^DYNAMIC_NAMESPACE_READY$/m.test(String(error.stderr || ''))) {
        throw Object.assign(new Error('dynamic engine failed'), { code: 'DYNAMIC_FAILED' });
      }
      const remaining = timeoutMs - (Date.now() - started);
      if (remaining <= 0) throw Object.assign(new Error('process timed out'), { code: 'ETIMEDOUT' });
      try {
        // This is not an unisolated fallback: the launcher itself refuses to
        // run the engine unless BOTH filesystem and syscall filters are active.
        await run('/usr/bin/python3.11', [path.join(__dirname, 'dynamic-luau-landlock.py'), work, plugin, options.traceOnly ? 'trace' : 'candidate'],
          { cwd: temp, timeoutMs: remaining, maxOutputBytes: 1024 * 1024, env });
      } catch (fallbackError) {
        if (['ETIMEDOUT', 'OUTPUT_LIMIT'].includes(fallbackError.code)) throw fallbackError;
        if (/^DYNAMIC_LANDLOCK_READY$/m.test(String(fallbackError.stderr || ''))) {
          throw Object.assign(new Error('dynamic engine failed'), { code: 'DYNAMIC_FAILED' });
        }
        const diagnostic = /^DYNAMIC_LANDLOCK_UNAVAILABLE stage=(arguments|privileges|limits|landlock|seccomp|exec) errno=(\d{1,3})$/m.exec(String(fallbackError.stderr || ''));
        throw Object.assign(new Error('isolation unavailable'), { code: 'DYNAMIC_UNAVAILABLE',
          isolationStage: diagnostic?.[1] || 'startup', isolationErrno: diagnostic ? Number(diagnostic[2]) : 0 });
      }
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
      // These conservative checks identify known engine failure artifacts, not
      // all incomplete outputs and not proof that other candidates are valid.
      const noCode = !trace && source.split(/\r?\n/).every(line => !line.trim() || line.trimStart().startsWith('--'));
      const partial = !trace && /^\s*error\s*\(\s*["']devirt:/m.test(source);
      await fs.writeFile(outputPath, contents, { mode: 0o600 });
      const result = { size: contents.length, dynamicMode: trace ? 'trace' : noCode ? 'empty' : partial ? 'partial' : 'candidate' };
      if ((noCode || partial) && !options.traceOnly) {
        const remaining = timeoutMs - (Date.now() - started);
        const tracePath = `${outputPath}.trace.luau`;
        if (remaining > 1000) {
          try {
            // A fresh job re-runs the original only inside the same fail-closed
            // sandbox. Never replace a partial candidate with an unlabelled trace.
            const fallback = await runDynamicLuau(toolKey, inputPath, tracePath,
              { ...options, timeoutMs: remaining, traceOnly: true });
            if (fallback.dynamicMode === 'trace') result.dynamicTrace = { outputPath: tracePath };
            else await fs.rm(tracePath, { force: true });
          } catch { await fs.rm(tracePath, { force: true }).catch(() => {}); }
        }
      }
      return result;
    } catch { throw Object.assign(new Error('invalid result'), { code: 'DYNAMIC_FAILED' }); }
    finally { if (file) await file.close(); }
  } finally { await fs.rm(temp, { recursive: true, force: true }).catch(() => {}); }
}

module.exports = { runDynamicLuau };
