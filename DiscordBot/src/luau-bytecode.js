'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { validateLuau } = require('./lua-formatter');
async function decompileLuauBytecode(inputPath, outputPath, options = {}) {
  const maxOutput = options.maxOutputBytes || 8 * 1024 * 1024;
  const started = Date.now(), timeout = Math.min(options.timeoutMs || 90000, 30000);
  const remaining = () => {
    const left = timeout - (Date.now() - started);
    if (left <= 0) throw new Error('timeout');
    return left;
  };
  try {
    if (path.resolve(inputPath) === path.resolve(outputPath)) throw new Error('input and output must differ');
    const stat = await fs.stat(inputPath);
    if (!stat.isFile() || !stat.size || stat.size > 4 * 1024 * 1024) throw new Error('input size');
    const bytes = await fs.readFile(inputPath);
    // Luau has no Lua magic header. Its first byte alone is not identification;
    // the bounded parser must validate the whole chunk and reject trailing data.
    if (bytes[0] < 3 || bytes[0] > 14) throw new Error('unsupported version');
    const dir = options.tmpDir || path.dirname(outputPath);
    const result = await (options.runProcess || runProcess)(process.execPath,
      ['--max-old-space-size=192', '--wasm-max-mem-pages=4096', path.join(__dirname, 'luau-bytecode-worker.js')],
      {cwd:dir, env:{PATH:process.env.PATH || '/usr/bin:/bin', HOME:dir, TMPDIR:dir, LANG:'C.UTF-8'},
        input:bytes, timeoutMs:remaining(), maxOutputBytes:Math.min(maxOutput * 6 + 65536, 48 * 1024 * 1024)});
    const parsed = JSON.parse(result.stdout);
    if (typeof parsed.source !== 'string' || !parsed.source.trim() || parsed.source.includes('\0') || Buffer.byteLength(parsed.source) > maxOutput ||
        !Number.isInteger(parsed.version) || parsed.version !== bytes[0] || typeof parsed.warnings !== 'string') throw new Error('invalid decompiler result');
    await validateLuau(parsed.source, {...options, tmpDir:dir, timeoutMs:remaining(), maxInputBytes:maxOutput, maxOutputBytes:maxOutput});
    await fs.writeFile(outputPath, parsed.source, {mode:0o600});
    return {size:Buffer.byteLength(parsed.source), syntax:'luau', provider:'luau-bytecode', bytecodeVersion:parsed.version,
      // Upstream warnings may contain attacker-controlled bytes. Show only a
      // generic indicator; never put untrusted parser diagnostics in Discord.
      hasWarnings:parsed.warnings.length > 0};
  } catch (cause) {
    throw Object.assign(new Error('Luau bytecode decompilation failed.'), {code:'LUAU_BYTECODE_FAILED', cause});
  }
}
module.exports={decompileLuauBytecode};
