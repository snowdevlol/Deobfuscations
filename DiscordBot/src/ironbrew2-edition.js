'use strict';

// The package's original CLI reads Lua as data and runs its bundled unluac.
// prlimit is a resource limit, not a filesystem or network sandbox.
const fs = require('node:fs');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const fail = (code, message) => Object.assign(new Error(message), {code});

async function runIronBrew2(inputPath, outputPath, options = {}) {
  const executable = options.paths?.ironbrewExecutable || process.env.IB2_EXECUTABLE || path.join(root, 'IronBrew2', 'bin', 'IronBrew2Deobfuscator');
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  const timeoutMs = Math.max(1, Math.min(options.timeoutMs || 150000, 180000));
  const maxBytes = Math.max(1, Math.min(options.maxOutputBytes || 8 * 1024 * 1024, 16 * 1024 * 1024));
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(executable))
    throw fail('IRONBREW2_UNAVAILABLE', 'IronBrew worker unavailable');
  if (path.resolve(outputPath) === path.resolve(inputPath) || fs.existsSync(outputPath))
    throw fail('IRONBREW2_FAILED', 'Output conflicts with existing file');
  let created = false, work;
  try {
    work = await fs.promises.mkdtemp(path.join(tmpDir, 'ib2-original-'));
    const input = path.join(work, 'input.lua');
    await fs.promises.copyFile(inputPath, input, fs.constants.COPYFILE_EXCL);
    const outDir = path.join(work, 'output');
    try {
      await (options.runProcess || runProcess)('/usr/bin/prlimit', [
        `--as=${6 * 1024 * 1024 * 1024}`, `--fsize=${32 * 1024 * 1024}`, `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`,
        '--', path.resolve(executable), input, outDir,
      ], {cwd: work, timeoutMs, maxOutputBytes: 1024 * 1024,
        env: {PATH: process.env.PATH || '/usr/bin:/bin', HOME: work, TMPDIR: work, LANG: 'C.UTF-8',
          // .NET 8's W^X JIT uses a large backing file and hits RLIMIT_FSIZE
          // before Main. Disable that JIT mapping mode for this worker only;
          // keep file, address-space, managed-heap, CPU and timeout limits.
          DOTNET_EnableWriteXorExecute:'0', DOTNET_GCHeapHardLimit:'0x20000000',
          JAVA_TOOL_OPTIONS:'-Xms16m -Xmx384m -XX:ReservedCodeCacheSize=64m -XX:CompressedClassSpaceSize=64m'}});
    } catch (error) {
      // The upstream CLI can write a source file before a later sidecar fails.
      // Return that source if it exists, but never on timeout/resource failure.
      if (error.code !== 'ENGINE_EXIT') throw error;
    }
    const candidate = path.join(outDir, 'input_deobfuscated.lua');
    const stat = await fs.promises.lstat(candidate).catch(() => null);
    if (!stat?.isFile() || !stat.size) throw fail('IRONBREW2_FAILED', 'Worker did not produce a file');
    if (stat.size > maxBytes) throw fail('OUTPUT_LIMIT', 'Output exceeds limit');
    const data = await fs.promises.readFile(candidate);
    if (data.length > maxBytes) throw fail('OUTPUT_LIMIT', 'Output exceeds limit');
    const handle = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await handle.writeFile(data); } finally { await handle.close(); }
    return {outputPath, size: data.length};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT', 'IRONBREW2_FAILED'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('IRONBREW2_UNAVAILABLE', 'IronBrew worker unavailable');
    throw fail('IRONBREW2_FAILED', 'IronBrew worker failed');
  } finally {
    if (work) await fs.promises.rm(work, {recursive:true, force:true}).catch(() => {});
  }
}
module.exports = {runIronBrew2};
