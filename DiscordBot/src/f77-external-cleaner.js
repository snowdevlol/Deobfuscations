'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { validateLuau } = require('./lua-formatter');

// This is a readability heuristic, not a test of correctness or completeness.
// The separate cleaner is only useful when typical generated artifacts remain.
function needsF77Cleanup(source, result = {}) {
  if (result.syntax === 'lua52') return true;
  if (/\b(?:StringTransform|__f77_shared_string\d*)\b|Possible XOR plaintext/.test(source)) return true;
  return new Set(source.match(/\b(?:Register\d+|L\d+_\d+)\b/g) || []).size >= 4;
}

// Run the user's original CLI unchanged on a private copy, never execute Lua.
// Return only independently syntax-checked Luau. On any optional-tool failure,
// callers retain the original reconstruction (or their original error).
async function tryF77Cleanup(source, options = {}) {
  const maxOutputBytes = options.maxOutputBytes || 8 * 1024 * 1024;
  if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source) > 1024 * 1024
    || /\b_UPVALUE\d+_\b/.test(source)) return null;
  const parent = options.tmpDir;
  if (!parent || options.timeoutMs <= 0) return null;
  let dir;
  try {
    dir = await fs.promises.mkdtemp(path.join(parent, 'f77-cleaner-'));
    await fs.promises.chmod(dir, 0o700);
    const input = path.join(dir, 'input.lua');
    const output = path.join(dir, 'output.lua');
    await fs.promises.writeFile(input, source, { encoding: 'utf8', mode: 0o600 });
    const script = path.join(__dirname, '..', 'vendor', 'f77-decompiler', 'f77-decompiler.js');
    const timeoutMs = Math.min(options.timeoutMs || 12000, 12000);
    const deadline = Date.now() + timeoutMs;
    await (options.f77CleanupRunProcess || runProcess)(process.execPath,
      ['--max-old-space-size=256', script, input, '-o', output], {
        cwd: dir, timeoutMs, maxOutputBytes: 1024 * 1024,
        env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: dir, TMPDIR: dir, LANG: 'C.UTF-8',
          ...(process.platform === 'win32' && process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}) },
      });
    const stat = await fs.promises.stat(output);
    if (!stat.isFile() || !stat.size || stat.size > maxOutputBytes) return null;
    const bytes = await fs.promises.readFile(output);
    const cleaned = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!cleaned.trim() || /\b_UPVALUE\d+_\b/.test(cleaned)) return null;
    const left = deadline - Date.now();
    if (left <= 0) return null;
    const validation = await validateLuau(cleaned, { ...options, timeoutMs: left });
    return { source: cleaned, size: bytes.length, validator: validation.validator };
  } catch {
    return null;
  } finally {
    if (dir) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { needsF77Cleanup, tryF77Cleanup };
