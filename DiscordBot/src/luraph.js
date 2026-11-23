'use strict';

// Static, experimental Luraph candidate. The engine never executes input Lua.
// Output is inspection-only; inferred mappings are not equivalence proofs.
const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const HEADER = '-- LURAPH STATIC CANDIDATE: UNVERIFIED, INSPECTION ONLY\n';
const BARRIER = 'do error("Luraph candidate is unverified; do not execute") end\n';

async function runLuraph(inputPath, outputPath, options = {}) {
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const exe = options.executable || process.env.LURAPH_EXECUTABLE || path.join(root, 'luraph', 'LuraphDeobfuscator');
  const maxBytes = options.maxOutputBytes || 8 * 1024 * 1024;
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(exe))
    throw Object.assign(new Error('Luraph executable or resource limiter unavailable'), {code:'LURAPH_UNAVAILABLE'});
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('input and output must differ'), {code:'LURAPH_FAILED'});
  // Never accept an old artifact as the result of this run.
  if (fs.existsSync(outputPath)) throw Object.assign(new Error('output already exists'), {code:'LURAPH_FAILED'});
  const timeoutMs = Math.max(1000, Math.min(options.timeoutMs || 90000, 30000));
  const env = {PATH:process.env.PATH || '/usr/bin:/bin', HOME:tmpDir, TMPDIR:tmpDir,
    LANG:'C.UTF-8', DOTNET_CLI_TELEMETRY_OPTOUT:'1', DOTNET_GCHeapHardLimit:'0x20000000'};
  if (process.env.DOTNET_ROOT) env.DOTNET_ROOT = process.env.DOTNET_ROOT;
  try {
    await (options.runProcess || runProcess)('/usr/bin/prlimit', [
      `--fsize=${maxBytes}`, `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`, '--', exe,
      'decompile', path.resolve(inputPath), '--output', path.resolve(outputPath), '--no-cache',
    ], {cwd:tmpDir, env, timeoutMs, maxOutputBytes:256 * 1024});
    const stat = await fs.promises.lstat(outputPath);
    if (!stat.isFile() || !stat.size || stat.size > maxBytes) throw new Error('invalid output');
    const source = new TextDecoder('utf-8', {fatal:true}).decode(await fs.promises.readFile(outputPath));
    if (!source.startsWith(HEADER + BARRIER) || source.includes('\0')) throw new Error('missing inspection barrier');
    return {outputPath, size:stat.size, provider:'local', partialAnalysis:true,
      inspectionOnly:true, partialKind:'luraph-candidate'};
  } catch (error) {
    await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (error.code === 'ETIMEDOUT' || error.code === 'OUTPUT_LIMIT') throw error;
    if (['ENOENT','EACCES'].includes(error.code)) throw Object.assign(new Error('Luraph unavailable'), {code:'LURAPH_UNAVAILABLE'});
    // Expose only numeric, fixed-shape unresolved opcode markers, never raw
    // stdout/stderr or user-controlled strings.
    const unresolved = error.code === 'ENGINE_EXIT'
      ? /^LURAPH_ERROR: InvalidDataException: UNRESOLVED instruction (\d{1,7}): unmapped vOp=(-?\d{1,7})\s*$/m.exec(String(error.stderr || '')) : null;
    if (unresolved) throw Object.assign(new Error('Unresolved Luraph opcode'), {
      code:'LURAPH_UNRESOLVED', instruction:Number(unresolved[1]), opcode:Number(unresolved[2])
    });
    throw Object.assign(new Error('Luraph could not safely reconstruct this variant'), {code:'LURAPH_FAILED'});
  }
}
module.exports = {runLuraph, HEADER, BARRIER};
