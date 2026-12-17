'use strict';

// Runtime devirtualization for 25ms. The vendored tracer (httplog2.lua) runs
// the uploaded program under the Luau CLI inside a stubbed environment and
// reconstructs the source it observed. The upload IS executed here, so this
// module must only be called behind the runtime opt-in (SAFE_MODE=0 plus the
// explicit ZIGZAG_25MS_RUNTIME=1 gate in twentyfive-ms.js). Every failure
// returns null so the caller falls back to the static macro reconstruction;
// nothing here reports success it did not verify.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const { runProcess } = require('../DiscordBot/src/process-runner');

const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
const MAX_CAPTURED_OUTPUT = 64 * 1024 * 1024;
const RUNTIME_TIMEOUT_CAP_MS = 60000;
const HEADER =
  '-- 25ms runtime reconstruction: recovered by executing the program under the Luau runtime.\n' +
  '-- This is a traced dump, not proven-equivalent source; verify behavior before use.\n';

// Native Prometheus output references the operator macros without defining
// them — the ecosystem's loader provides those definitions at run time. The
// tracer executes the upload in a bare sandbox, so it is handed exactly the
// standard definitions first, with the semantics normalize-macros.js rewrites
// them to (identity conditions, thunked and/or, plain operator functions).
// This is the loader's runtime, not a change to the upload's own code.
const MACRO_RUNTIME = [
  'local _25msLE=function(a,b)return a<b end',
  'local _25msGR=function(a,b)return a>b end',
  'local _25msLEEQ=function(a,b)return a<=b end',
  'local _25msGREQ=function(a,b)return a>=b end',
  'local _25msUNEQ=function(a,b)return a~=b end',
  'local _25msEQ=function(a,b)return a==b end',
  'local _25msNOT=function(a)return not a end',
  'local _25msLEN=function(a)return #a end',
  'local _25msAND=function(a,b)if a then return b()end return a end',
  'local _25msOR=function(a,b)if a then return a end return b()end',
  'local _25msIF=function(c)return c end',
  'local _25msELSEIF=function(c)return c end',
  'local _25msWHILE=function(c)return c end',
  'local _25msREPEAT=function(c)return c end',
  'local _25msINDEX=function(t)return t end',
  '',
].join('\n');

function luaString(value) {
  return '"' + String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\0/g, '\\0')
    .replace(/[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/g, (c) => '\\' + String(c.charCodeAt(0)).padStart(3, '0')) + '"';
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Prometheus's AntiTamper step writes its watermark as
// `pcall(function() getgenv()[...] = function() end end)`. The tracer logs
// statements as they execute and loses that guard, so the flattened
// `local genv = getgenv()` line dies on any interpreter without executor
// APIs — even though the original program ran fine. Re-wrap exactly that
// flattened block in the pcall the source already had; touch nothing else.
function restoreAntitamperGuard(text) {
  const match = /local\s+(\w+)\s*=\s*getgenv\(\)\s*\n\1\[[^\]\n]+\]\s*=\s*function[^\n]*\n(?:[^\n]*\n)*?end\n/.exec(text);
  if (!match) return text;
  return text.slice(0, match.index) + 'pcall(function()\n' + match[0] + 'end)\n' + text.slice(match.index + match[0].length);
}

// The prelude replaces print with a token filter so the tracer's line-by-line
// chatter never reaches the captured output, stubs every module the tracer
// requires, and feeds the upload through an in-memory filesystem: the Luau CLI
// has no io or socket libraries, so the executed program cannot reach disk or
// the network from inside the sandbox we hand it.
function buildPrelude(source, token) {
  return [
    `local __zzToken = ${luaString(token)}`,
    'local __zzRealPrint = print',
    'print = function(...)',
    '    local parts = {}',
    '    for i = 1, select("#", ...) do parts[i] = tostring((select(i, ...))) end',
    '    local line = table.concat(parts, "\\t")',
    '    if line:find(__zzToken, 1, true) then __zzRealPrint(line) end',
    'end',
    `local __zzInput = ${luaString(source)}`,
    // Lua eats unknown backslash escapes, so the key needs doubled backslashes
    // in the generated source to hold the single-backslash path httplog2 builds.
    'local __zzVfs = { ["dumps\\\\original\\\\input.lua"] = __zzInput }',
    'local __zzWrites = {}',
    'fs = {}',
    'function fs.readFile(p)',
    '    local v = __zzVfs[p]',
    '    if v == nil then error("zigzag25ms: read of missing file " .. tostring(p), 2) end',
    '    return v',
    'end',
    'function fs.writeFile(p, content)',
    '    __zzVfs[p] = content',
    '    __zzWrites[#__zzWrites + 1] = { path = p, content = content }',
    'end',
    'function fs.isFile(p) return __zzVfs[p] ~= nil end',
    'luau = { load = loadstring }',
    'process = {',
    '    args = { "input.lua" },',
    '    exec = function() return { ok = false, stdout = "", stderr = "process.exec is disabled" } end,',
    '}',
    'task = {}',
    'local __zzNet = {',
    '    request = function() error("zigzag25ms: network access is disabled", 2) end,',
    '    jsonDecode = function() error("zigzag25ms: json decoding is unavailable", 2) end,',
    '}',
    'local __zzSerde = { decompress = function() error("zigzag25ms: serde is unavailable", 2) end }',
    'require = function(name)',
    '    name = tostring(name)',
    '    if name == "@25msrequireluvsu/fs" then return fs end',
    '    if name == "@25msrequireluvsu/luau" then return luau end',
    '    if name == "@25msrequireluvsu/process" then return process end',
    '    if name == "@25msrequireluvsu/task" then return task end',
    '    if name == "@25msrequireluvsu/net" then return __zzNet end',
    '    if name == "exec_env" then return {} end',
    '    if name == "@lune/serde" then return __zzSerde end',
    '    error("zigzag25ms: module unavailable: " .. name, 2)',
    'end',
    '',
  ].join('\n');
}

// The epilogue runs after the tracer: it compile-checks the captured dump with
// loadstring (no execution), then emits it between token markers for the Node
// side to extract. A dump that does not compile is never delivered.
function buildEpilogue(token) {
  return [
    'do',
    '    local function emit(write)',
    '        local ok, err = loadstring(write.content)',
    '        if ok then',
    '            __zzRealPrint(__zzToken .. "|PARSE|OK")',
    '        else',
    '            __zzRealPrint(__zzToken .. "|PARSE|FAIL|" .. tostring(err))',
    '        end',
    '        __zzRealPrint(__zzToken .. "|OUT|" .. write.path)',
    '        __zzRealPrint(write.content)',
    '        __zzRealPrint(__zzToken .. "|END|")',
    '    end',
    '    local chosen = nil',
    '    for _, write in ipairs(__zzWrites) do',
    '        if write.path:find("dumped", 1, true) then chosen = write break end',
    '    end',
    '    if not chosen and #__zzWrites > 0 then chosen = __zzWrites[#__zzWrites] end',
    '    if chosen then emit(chosen) end',
    '    __zzRealPrint(__zzToken .. "|DONE|" .. #__zzWrites)',
    'end',
    '',
  ].join('\n');
}

async function devirtualize(inputPath, destination, options = {}) {
  inputPath = path.resolve(inputPath);
  destination = path.resolve(destination);
  if (inputPath === destination) return null;
  const tracerPath = path.join(__dirname, 'httplog2.lua');
  const luauBin = String(options.luauBin || '').trim() || 'luau';
  const env = options.env || process.env;
  const timeoutMs = Math.min(Number(options.timeoutMs) || 30000, RUNTIME_TIMEOUT_CAP_MS);
  const report = typeof options.onProgress === 'function' ? options.onProgress : null;
  let workDir;
  try {
    const source = await fs.readFile(inputPath, 'utf8');
    if (!source || Buffer.byteLength(source, 'utf8') > MAX_SOURCE_BYTES) return null;
    const tracer = await fs.readFile(tracerPath, 'utf8');
    const token = 'ZZ25MS' + crypto.randomBytes(8).toString('hex');
    workDir = await fs.mkdtemp(path.join(path.dirname(destination), '25msrt-'));
    const runPath = path.join(workDir, 'run.lua');
    await fs.writeFile(runPath, [buildPrelude(MACRO_RUNTIME + source, token), tracer, buildEpilogue(token)].join('\n'), { mode: 0o600 });
    const result = await runProcess(luauBin, [runPath], {
      cwd: workDir,
      timeoutMs,
      maxOutputBytes: MAX_CAPTURED_OUTPUT,
      env: {
        PATH: env.PATH || '/usr/local/bin:/usr/bin:/bin',
        HOME: workDir,
        TMPDIR: workDir,
        LANG: 'C.UTF-8',
      },
    });
    const stdout = String(result?.stdout || '');
    const escaped = escapeRegExp(token);
    if (!new RegExp(`${escaped}\\|PARSE\\|OK`).test(stdout)) return null;
    const match = new RegExp(`${escaped}\\|OUT\\|[^\\n]*\\n([\\s\\S]*?)\\n${escaped}\\|END\\|`).exec(stdout);
    if (!match) return null;
    const text = restoreAntitamperGuard(match[1]);
    if (!text.trim() || text.includes('\0')) return null;
    if (Buffer.byteLength(text, 'utf8') > MAX_SOURCE_BYTES * 4) return null;
    if (report) { try { report('25ms-validating'); } catch { /* progress must not fail the dump */ } }
    const payload = HEADER + text + '\n';
    await fs.writeFile(destination, payload, { encoding: 'utf8', mode: 0o600 });
    return { outputPath: destination, size: Buffer.byteLength(payload, 'utf8'), method: 'runtime-devirtualization' };
  } catch {
    return null;
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { devirtualize, HEADER };
