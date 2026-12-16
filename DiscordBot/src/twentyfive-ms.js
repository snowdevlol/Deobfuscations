'use strict';

// Static 25ms macro reconstruction as a reading aid. The input and the output
// are parsed, never executed. The result is still a VM: this only repairs the
// operator macros the emitter's unparser writes, so the file becomes parseable
// Lua again. It is not devirtualization and not recovered source.
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');

const MAX_INPUT = 2 * 1024 * 1024;
const HEADER = '-- 25ms macro reconstruction only: the operator macros were rewritten, the program is still a VM.\n' +
  '-- This is not devirtualization or original source; behavior is unverified.\n';

function reportProgress(options, stage) {
  if (typeof options.onProgress !== 'function') return;
  try { options.onProgress(stage); } catch { /* progress must not affect reconstruction */ }
}

async function reconstruct25ms(input, destination, options = {}) {
  input = path.resolve(input);
  destination = path.resolve(destination);
  if (input === destination) return null;
  const toolsRoot = process.env.TOOLS_ROOT || path.resolve(__dirname, '../..');
  const tool = path.join(toolsRoot, '25ms', 'normalize-macros.js');
  const deadline = Date.now() + Math.min(options.timeoutMs || 20000, 20000);
  const remaining = () => Math.max(1, deadline - Date.now());
  let workDir;
  try {
    reportProgress(options, '25ms-inspecting');
    const original = await fs.lstat(input);
    if (!original.isFile() || original.size <= 0 || original.size > MAX_INPUT) return null;
    const source = await fs.readFile(input, 'utf8');
    // The tool itself checks the banner, but rejecting early keeps the refusal
    // cost at zero for inputs of other families.
    if (!/^\s*--\[\[\s*discord\.gg\/25ms\s*--\]\]/.test(source)) return null;
    // Runtime opt-in: only with SAFE_MODE off and ZIGZAG_25MS_RUNTIME=1 does the
    // vendored tracer execute the upload (under a Luau CLI with no io or network
    // libraries) to recover the program. A dump that did not pass its compile
    // check never leaves devirtualize, and any failure falls through to the
    // static macro reconstruction below — the honest fallback, never a claim.
    const env = options.env || process.env;
    if (String(env.ZIGZAG_25MS_RUNTIME || '').trim() === '1' && String(env.SAFE_MODE || '').trim() === '0') {
      try {
        reportProgress(options, '25ms-devirtualizing');
        const { devirtualize } = require(path.join(toolsRoot, '25ms', 'devirtualize.js'));
        const runtimeResult = await devirtualize(input, destination, {
          env,
          timeoutMs: options.timeoutMs,
          luauBin: env.ZIGZAG_25MS_LUAU_BIN || env.LUAU_BIN || '',
          onProgress: options.onProgress,
        });
        if (runtimeResult) return runtimeResult;
      } catch { /* a failed trace never blocks the static reconstruction */ }
    }
    workDir = await fs.mkdtemp(path.join(path.dirname(destination), '25ms-'));
    const candidate = path.join(workDir, 'candidate.lua');
    reportProgress(options, '25ms-normalizing');
    await runProcess(process.execPath, [tool, input, candidate], {
      cwd: workDir,
      timeoutMs: remaining(),
      maxOutputBytes: 16384,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        HOME: workDir,
        TMPDIR: workDir,
        LANG: 'C.UTF-8',
        NODE_PATH: path.join(toolsRoot, 'DiscordBot', 'node_modules'),
      },
    });
    if (Date.now() >= deadline) return null;
    const produced = await fs.lstat(candidate);
    if (!produced.isFile() || !produced.size || produced.size > MAX_INPUT) return null;
    const text = await fs.readFile(candidate, 'utf8');
    reportProgress(options, '25ms-validating');
    if (!text.trim() || text.includes('\0')) return null;
    // Every consumed macro call must be gone; a surviving call means the tool
    // accepted a form it did not actually rewrite.
    if (/_25ms(?:LE|GR|LEEQ|GREQ|UNEQ|EQ|NOT|LEN|OR|AND|WHILE|REPEAT|IF)\s*\(/.test(text)) return null;
    await fs.writeFile(destination, HEADER + text, { encoding: 'utf8', mode: 0o600 });
    return { outputPath: destination, size: Buffer.byteLength(HEADER + text), method: 'macro-reconstruction' };
  } catch {
    await fs.rm(destination, { force: true }).catch(() => {});
    return null;
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { reconstruct25ms };
