'use strict';

// Static workers only: input is parsed as data, never evaluated. prlimit is a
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
  const altTimeoutMs = Math.max(1, Math.min(options.timeoutMs || 90000, 90000));
  const maxBytes = Math.min(options.maxOutputBytes || 4 * 1024 * 1024, 4 * 1024 * 1024);
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(cli))
    throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
  if (path.resolve(outputPath) === path.resolve(inputPath) || fs.existsSync(outputPath))
    throw fail('IRONBREW2_FAILED', 'Output conflicts with existing file');
  let created = false;
  try {
    let data, alternativeUsed = false, syntax;
    const alt = options.paths?.ironbrewAlternative || process.env.IB2_ALTERNATIVE_EXECUTABLE;
    const jar = options.paths?.unluacJar || process.env.UNLUAC_JAR;
    if (alt && jar && fs.existsSync(alt) && fs.existsSync(jar)) {
      const work = await fs.promises.mkdtemp(path.join(tmpDir, 'ib2-alt-'));
      try {
        // The upstream program names its output from the input's basename.
        // A private fixed filename avoids input/output name collisions.
        const input = path.join(work, 'input.lua');
        const size = (await fs.promises.stat(inputPath)).size;
        if (size > 4 * 1024 * 1024) throw fail('INPUT_LIMIT', 'Input exceeds limit');
        const bytes = await fs.promises.readFile(inputPath);
        if (bytes.length > 4 * 1024 * 1024) throw fail('INPUT_LIMIT', 'Input exceeds limit');
        await fs.promises.writeFile(input, bytes, {mode:0o600, flag:'wx'});
        const outputDir = path.join(work, 'output');
        await (options.runProcess || runProcess)('/usr/bin/prlimit', [
          `--as=${6 * 1024 * 1024 * 1024}`, `--fsize=${maxBytes}`, `--cpu=${Math.ceil(altTimeoutMs / 1000) + 1}`,
          '--', path.resolve(alt), '--arena-upstream', input, outputDir,
        ], {cwd: work, timeoutMs:altTimeoutMs, maxOutputBytes:maxBytes,
          env: {PATH:process.env.PATH || '/usr/bin:/bin', HOME:work, TMPDIR:work,
            LANG:'C.UTF-8', UNLUAC_JAR:path.resolve(jar), DOTNET_GCHeapHardLimit:'0x10000000'}});
        const candidate = path.join(outputDir, 'input_deobfuscated.lua');
        const stat = await fs.promises.lstat(candidate);
        if (!stat.isFile() || !stat.size) throw new Error('Invalid alternative output');
        if (stat.size > maxBytes) throw fail('OUTPUT_LIMIT', 'Candidate exceeds output limit');
        data = await fs.promises.readFile(candidate);
        // Upstream writes Lua source using Latin-1. Preserve its bytes, and
        // only report a syntax when parsing succeeds. Partial/IR candidates
        // are explicitly unverified and may not be syntactically valid Lua.
        try { luaparse.parse(data.toString('latin1'), {luaVersion:'5.1'}); syntax = 'lua51'; } catch {}
        alternativeUsed = true;
      } catch (error) {
        if (['ETIMEDOUT', 'OUTPUT_LIMIT', 'INPUT_LIMIT'].includes(error.code)) throw error;
        // Log only a fixed category: upstream diagnostics may contain input.
        console.warn(`[ironbrew2] alternative worker ${error.code === 'ENGINE_EXIT' ? 'exited unsuccessfully' : 'did not produce a readable file'}; trying AXOM`);
        // Try the established engine if upstream could not produce a file.
      } finally {
        await fs.promises.rm(work, {recursive:true, force:true}).catch(() => {});
      }
    }
    if (!alternativeUsed) {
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
        if (ast.globals.some(identifier => /^_*(?:v\d+|p\d+|[ikv]_\d+)$/.test(identifier.name)))
          throw new Error('unresolved generated register');
      } catch { throw fail('IRONBREW2_FAILED', 'Candidate failed Lua 5.1 syntax or scope validation'); }
      syntax = 'lua51';
      data = Buffer.from(source, 'utf8');
    }
    const handle = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await handle.writeFile(data); } finally { await handle.close(); }
    return {outputPath, size:data.length, syntax, unverifiedAlternative:alternativeUsed};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT', 'INPUT_LIMIT'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('IRONBREW2_UNAVAILABLE', 'Static worker unavailable');
    if (error.code === 'ENGINE_EXIT' && error.exitCode === 2) {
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
