'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const luaparse = require('luaparse');

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_MAX_INPUT_BYTES = 4 * 1024 * 1024;
const DEFAULT_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

function styluaExecutable(options = {}) {
  if (options.styluaExecutable || process.env.STYLUA_EXECUTABLE) {
    return options.styluaExecutable || process.env.STYLUA_EXECUTABLE;
  }
  const local = path.resolve(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'stylua.cmd' : 'stylua');
  return fs.existsSync(local) ? local : 'stylua';
}

function assertSource(source, maxInputBytes) {
  if (typeof source !== 'string' || !source.trim()) {
    throw Object.assign(new Error('The source is empty or is not Lua/Luau text.'), { code: 'INVALID_SOURCE' });
  }
  if (Buffer.byteLength(source, 'utf8') > maxInputBytes) {
    throw Object.assign(new Error('The source exceeds the processing size limit.'), { code: 'INPUT_LIMIT' });
  }
}

async function runStyLua(source, options = {}, verify = true, syntax = 'Luau') {
  const maxInputBytes = options.maxInputBytes || DEFAULT_MAX_INPUT_BYTES;
  assertSource(source, maxInputBytes);
  const command = styluaExecutable(options);
  const args = [
    ...(verify ? ['--verify'] : []),
    '--syntax', syntax,
    '--indent-type', 'Spaces',
    '--indent-width', '2',
    '--line-endings', 'Unix',
    '--call-parentheses', 'Input',
    '--collapse-simple-statement', 'Never',
    '-',
  ];
  const result = await (options.runFormatterProcess || runProcess)(command, args, {
    cwd: options.cwd,
    timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS,
    maxOutputBytes: options.maxOutputBytes || DEFAULT_MAX_OUTPUT_BYTES,
    input: source,
  });
  const formatted = String(result.stdout || '');
  if (!formatted.trim()) {
    throw Object.assign(new Error('The formatter did not produce valid source.'), { code: 'FORMAT_FAILED' });
  }
  return `${formatted.replace(/\r\n?/g, '\n').trimEnd()}\n`;
}

async function formatLuau(source, options = {}) {
  return runStyLua(source, options, true);
}

async function validateLuau(source, options = {}) {
  const maxInputBytes = options.maxInputBytes || DEFAULT_MAX_INPUT_BYTES;
  assertSource(source, maxInputBytes);
  const compiler = options.luauCompileExecutable || process.env.LUAU_COMPILE_EXECUTABLE;
  if (!compiler) {
    // StyLua parses Lua/Luau before formatting. Its output is discarded here;
    // this fallback establishes syntax only, not Luau type or runtime correctness.
    // Parse the original, discarding StyLua's formatted output. Verification
    // can reject harmless formatter changes; it is not a syntax check.
    await runStyLua(source, options, false);
    return { valid: true, validator: 'stylua-parser' };
  }

  const parent = options.tmpDir || os.tmpdir();
  const workDir = await fs.promises.mkdtemp(path.join(parent, 'deobfs-luau-'));
  const sourcePath = path.join(workDir, 'input.luau');
  try {
    await fs.promises.chmod(workDir, 0o700);
    await fs.promises.writeFile(sourcePath, source, { encoding: 'utf8', mode: 0o600 });
    // --null compiles without executing or emitting bytecode, and works on
    // older as well as current official Luau command-line compilers.
    await (options.runValidationProcess || runProcess)(compiler, ['--null', sourcePath], {
      cwd: workDir,
      timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS,
      maxOutputBytes: 1024 * 1024,
    });
    return { valid: true, validator: 'luau-compile' };
  } catch (error) {
    const detail = String(error?.stderr || error?.message || 'Luau parser rejected the source.')
      .replaceAll(sourcePath, '<input.luau>')
      .replaceAll(workDir, '<temporary-directory>')
      .replace(/[\r\n]+/g, ' ')
      .slice(0, 500);
    throw Object.assign(new Error(`Luau syntax validation failed: ${detail}`), {
      code: error?.code === 'ETIMEDOUT' ? 'ETIMEDOUT' : 'SYNTAX_INVALID',
      cause: error,
    });
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

// Syntax alone cannot distinguish the shared Lua 5.1/Luau subset. Prefer Lua
// 5.1 there unless an explicit Luau mode directive is present. A failed Lua
// parse is checked for actual Lua 5.2 goto/label nodes; otherwise it is a
// Luau *candidate*: the Luau parser/compiler must still accept it.
function detectSyntax(source, options = {}) {
  assertSource(source, options.maxInputBytes || DEFAULT_MAX_INPUT_BYTES);
  if (/^(?:\uFEFF)?[ \t]*--!(?:strict|nonstrict|nocheck|native|optimize\s+\d+)\b/.test(source)) {
    return 'luau';
  }
  try {
    luaparse.parse(source, { luaVersion: '5.1' });
    return 'lua51';
  } catch {
    if (require('./lua52-goto').parseLua52Goto(source)) return 'lua52';
    return 'luau';
  }
}

async function validateSource(source, options = {}, syntax = detectSyntax(source, options)) {
  assertSource(source, options.maxInputBytes || DEFAULT_MAX_INPUT_BYTES);
  if (syntax === 'luau') return { ...(await validateLuau(source, options)), syntax };
  if (!['lua51', 'lua52'].includes(syntax)) throw new Error('Unsupported source syntax');
  try {
    luaparse.parse(source, { luaVersion: syntax === 'lua52' ? '5.2' : '5.1', scope: syntax === 'lua52' });
    return { valid: true, validator: `luaparse-${syntax}`, syntax };
  } catch (error) {
    throw Object.assign(new Error(`${syntax === 'lua52' ? 'Lua 5.2' : 'Lua 5.1'} syntax validation failed.`), { code: 'SYNTAX_INVALID', cause: error });
  }
}

async function formatSource(source, options = {}) {
  const syntax = detectSyntax(source, options);
  const formatted = await runStyLua(source, options, true, syntax === 'lua51' ? 'Lua51' : syntax === 'lua52' ? 'Lua52' : 'Luau');
  // Never re-detect formatted output: it must remain valid in the selected dialect.
  const validation = await validateSource(formatted, options, syntax);
  return { source: formatted, ...validation };
}

module.exports = { detectSyntax, formatSource, validateSource, formatLuau, validateLuau };
