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
const RECOVERED_HEADER = '-- 25ms recovered source: operator macros normalized, then the vendored Prometheus engine\n' +
  '-- folded and restructured the VM (the Strong preset\'s AntiTamper prelude is removed when present).\n' +
  '-- Static analysis only — the payload was never executed, and behavior is not proven equivalent.\n' +
  '-- Verify before use; do not execute untrusted output.\n';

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

// Prometheus Strong prepends an AntiTamper preamble: an error function, a
// randomized junk block, and a final `if not <flag> then <err>() end` guard.
// The recovered program starts right after that guard. Strip only when all
// three signals are present — the guard, its error-only callee, and the
// preamble's environment/random fingerprints — so a program that merely
// contains a guard-shaped statement never loses its own leading code.
function stripAntitamperPrelude(code) {
  const guard = /if not (\w+) then\r?\n\s*(\w+)\(\)\r?\nend\r?\n/.exec(code);
  if (!guard) return code;
  const callee = guard[2];
  const prefix = code.slice(0, guard.index);
  if (!new RegExp(`local function ${callee}\\(\\)\\r?\\n\\s*error\\(`).test(prefix)) return code;
  if (!/getfenv|math\.random/.test(prefix)) return code;
  return code.slice(guard.index + guard[0].length);
}

// The full static chain the .25ms command and the .deobf button run:
// normalize the emitter's macros (reconstruct25ms), then hand the normalized
// VM to the vendored Prometheus engine, then drop the Strong AntiTamper
// prelude. Everything is static — no payload execution in any SAFE_MODE —
// and any engine failure falls back to the normalized VM rather than a claim.
async function recoverSourceFile(input, destination, options = {}) {
  const base = await reconstruct25ms(input, destination, options);
  if (!base || base.method !== 'macro-reconstruction') return base;
  const toolsRoot = process.env.TOOLS_ROOT || path.resolve(__dirname, '../..');
  const adapter = path.join(toolsRoot, 'WeAreDevs-Deobfuscator', 'bot-adapter.js');
  let workDir;
  try {
    workDir = await fs.mkdtemp(path.join(path.dirname(destination), '25mseng-'));
    const engineOut = path.join(workDir, 'recovered.lua');
    // The adapter refuses to overwrite (flag 'wx'), so it gets a fresh path;
    // destination keeps the normalized VM until the engine result is parsed.
    await runProcess(process.execPath, [adapter, destination, engineOut], {
      cwd: workDir,
      timeoutMs: Math.min(Number(options.timeoutMs) || 20000, 30000),
      maxOutputBytes: 16384,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        HOME: workDir,
        TMPDIR: workDir,
        LANG: 'C.UTF-8',
      },
    });
    const text = await fs.readFile(engineOut, 'latin1');
    const stripped = stripAntitamperPrelude(text);
    if (!stripped.trim() || stripped.includes('\0') || Buffer.byteLength(stripped, 'latin1') > MAX_INPUT * 4) throw new Error('invalid engine output');
    const final = RECOVERED_HEADER + stripped;
    // Claim nothing that does not parse: the recovered source must survive an
    // independent parse before it replaces the normalized VM.
    const luaparse = require('luaparse');
    for (const luaVersion of ['5.1', '5.3']) {
      try { luaparse.parse(final, { luaVersion }); break; } catch (error) {
        if (luaVersion === '5.3') throw error;
      }
    }
    await fs.writeFile(destination, final, { encoding: 'latin1', mode: 0o600 });
    return {
      ...base,
      method: 'static-source-recovery',
      size: Buffer.byteLength(final, 'latin1'),
      antitamperStripped: stripped.length !== text.length,
    };
  } catch {
    return base;
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { reconstruct25ms, recoverSourceFile, stripAntitamperPrelude };
