'use strict';
// MoonVeil runtime engine (TOOLS_ROOT/MoonVeil, MIT).
//
// This engine is different in kind from every other one in this bot: it dumps
// the VM program by *executing the input* under a standalone `luau` interpreter
// with a hook on the VM entry. That is how it reaches the bytecode, and it is
// also why it is opt-in: the static engine in luauvmp.js never runs the input,
// and an operator should decide for themselves whether a machine runs submitted
// scripts. With MOONVEIL_CS_ENABLED unset this module refuses before touching
// the file.
//
// Requirements, checked rather than assumed: a built binary (`MOONVEIL_EXECUTABLE`)
// or the .NET 10 SDK plus a built MoonVeil.dll, and `luau` on PATH (or LUAU_BIN).

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { runProcess } = require('./process-runner');

const TOOLS_ROOT = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
const ENGINE_DIR = path.join(TOOLS_ROOT, 'MoonVeil');

const fail = (code, message) => Object.assign(new Error(message || code), { code });

/** One bounded line of whatever the CLI said, with run paths removed. */
function sanitizeCli(text) {
  return String(text)
    .replace(/\/(?:tmp|app|home)\/\S*/g, '<path>')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/**
 * What the CLI printed. A `FAILED: …` / `Unhandled …` line is the answer when
 * there is one; otherwise the last line still beats "no reason was printed",
 * because a CoreCLR or luau complaint is worth seeing even unlabelled.
 */
function cliFailure(error) {
  // stderr is where the CLI talks, but a `luau` or host complaint may land on
  // stdout, so fall back when stderr is only whitespace.
  const pick = text => String(text ?? '').split(/\r\n|\r|\n/).map(part => part.trim()).filter(Boolean);
  const lines = pick(error?.stderr);
  const said = lines.length ? lines : pick(error?.stdout);
  if (!said.length) return null;
  const named = said.find(part => /^(?:FAILED|Unhandled|Error)\b/i.test(part));
  return sanitizeCli(named || said[said.length - 1]) || null;
}

/** How the process ended, when it had nothing to say. */
function exitSummary(error) {
  const parts = [];
  if (Number.isInteger(error?.exitCode)) parts.push(`exit code ${error.exitCode}`);
  if (error?.signal) parts.push(`signal ${error.signal}`);
  return parts.join(', ');
}

function enabled(env = process.env) {
  return String(env.MOONVEIL_CS_ENABLED || '').trim() === '1';
}

/** The built CLI, as a command prefix: a published binary, or `dotnet <dll>`. */
function commandPrefix(env = process.env) {
  const published = String(env.MOONVEIL_EXECUTABLE || '').trim();
  if (published && fs.existsSync(published)) return [published];
  const explicit = String(env.MOONVEIL_DLL || '').trim();
  const candidates = [explicit].filter(Boolean);
  // The ships-with-source build output, wherever the project was placed.
  for (const base of [path.join(ENGINE_DIR, 'bin'), path.join(ENGINE_DIR, 'MoonVeil', 'bin')]) {
    for (const configuration of ['Release', 'Debug']) {
      const root = path.join(base, configuration);
      if (!fs.existsSync(root)) continue;
      for (const framework of fs.readdirSync(root).sort().reverse()) {
        candidates.push(path.join(root, framework, 'MoonVeil.dll'));
      }
    }
  }
  for (const dll of candidates) {
    if (dll && fs.existsSync(dll)) return [env.DOTNET_BIN || 'dotnet', dll];
  }
  return null;
}

/** The interpreter the engine shells out to; it must be a real executable. */
function luauBinary(env = process.env) {
  const explicit = String(env.LUAU_BIN || '').trim();
  if (explicit && fs.existsSync(explicit)) return explicit;
  for (const dir of String(env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(dir, 'luau');
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const dir of ['/usr/local/bin', '/usr/bin', '/opt/homebrew/bin']) {
    const candidate = path.join(dir, 'luau');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Whether this host could run the engine at all, without running it. */
function availability(env = process.env) {
  if (!enabled(env)) return { available: false, reason: 'disabled' };
  if (!commandPrefix(env)) return { available: false, reason: 'not-built' };
  if (!luauBinary(env)) return { available: false, reason: 'no-luau' };
  return { available: true, reason: null };
}

// Each run gets its own scratch directory (MOONVEIL_WORKDIR), but two runs at
// once would still compete for the same CPU and interpreter, and the CLI is a
// short-lived process: queueing keeps one submission from starving another.
let runQueue = Promise.resolve();
function exclusive(task) {
  const next = runQueue.then(task, task);
  runQueue = next.then(() => {}, () => {});
  return next;
}

function runMoonVeilRuntime(inputPath, outputPath, options = {}) {
  return exclusive(() => runMoonVeilRuntimeLocked(inputPath, outputPath, options));
}

async function runMoonVeilRuntimeLocked(inputPath, outputPath, options = {}) {
  if (!enabled(options.env || process.env)) {
    throw fail('MNV_RUNTIME_DISABLED', 'The MoonVeil runtime engine is not enabled on this host.');
  }
  const prefix = commandPrefix(options.env || process.env);
  if (!prefix) {
    throw fail('MNV_RUNTIME_UNAVAILABLE', 'The MoonVeil CLI is not built on this host.');
  }
  const luau = luauBinary(options.env || process.env);
  if (!luau) {
    throw fail('MNV_RUNTIME_UNAVAILABLE', 'The MoonVeil runtime engine needs a `luau` interpreter on PATH.');
  }
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath)) {
    throw fail('MNV_RUNTIME_FAILED', 'Input and output paths must differ and the output must not exist.');
  }
  const maxInput = Math.min(Number(options.maxInputBytes) || 4 * 1024 * 1024, 4 * 1024 * 1024);
  const maxOutput = Math.min(Number(options.maxOutputBytes) || 8 * 1024 * 1024, 8 * 1024 * 1024);
  const data = await fs.promises.readFile(inputPath);
  if (!data.length || data.length > maxInput || data.includes(0)) throw fail('INPUT_LIMIT');
  // MoonVeil 2.x is a different machine: it compiles the script into a table
  // of generated handler functions instead of a VM table this dumper can
  // capture, so the 1.4.x CLI has nothing to hook. Say so before spending a
  // process on a run that can only end in "no entry".
  const banner = data.subarray(0, 4096).toString('latin1');
  const v2 = /MoonVeil\s+(2\.[0-9][0-9a-z.\-]*)/i.exec(banner);
  if (v2) throw Object.assign(fail('MNV_V2_UNSUPPORTED', `MoonVeil ${v2[1]}`), { detail: v2[1] });

  const dir = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'moonveil-runtime-'));
  let created = false;
  try {
    await fs.promises.chmod(dir, 0o700);
    // The CLI's dump scratch space is redirected into this run's directory, so
    // one submission can never read the next one's dump or the install tree.
    const work = path.join(dir, 'work');
    await fs.promises.mkdir(work, { mode: 0o700 });
    const src = path.join(dir, 'input.lua');
    await fs.promises.writeFile(src, data, { mode: 0o600 });
    const target = path.join(dir, 'result.lua');
    // The CLI dumps up to six nested layers with a 60 s budget each, so a heavy
    // artifact can legitimately take minutes; the caller's budget still wins.
    const timeoutMs = Math.max(1000, Math.min(Number(options.timeoutMs) || 300000, 300000));
    const argv = [...prefix, src, '-o', target];
    // RLIMIT_AS is a poor fit for CoreCLR, which reserves address space eagerly,
    // and a 32 MiB RLIMIT_FSIZE kills the dump writer's process with SIGXFSZ
    // without a word on stderr — the empty failure this used to report. The
    // container's own cgroup limits are the real memory boundary.
    const sandbox = ['--as=8589934592', '--fsize=268435456', `--cpu=${Math.ceil(timeoutMs / 1000) + 1}`, '--nofile=1024', '--'];
    const prlimit = ['/usr/bin/prlimit', '/bin/prlimit'].find(candidate => fs.existsSync(candidate));
    const command = prlimit || argv[0];
    const args = prlimit ? [...sandbox, ...argv] : argv.slice(1);
    const env = {
      PATH: [path.dirname(luau), '/usr/bin', '/bin'].join(path.delimiter),
      HOME: dir,
      TMPDIR: dir,
      DOTNET_CLI_HOME: dir,
      DOTNET_NOLOGO: '1',
      DOTNET_CLI_TELEMETRY_OPTOUT: '1',
      LANG: 'C.UTF-8',
      MOONVEIL_WORKDIR: work,
    };
    try {
      await (options.runProcess || runProcess)(command, args, {
        cwd: work, cleanupProcessGroup: true, timeoutMs, maxOutputBytes: 256 * 1024, env,
      });
    } catch (error) {
      // The CLI prints `FAILED: <reason>` on stderr. That line is the difference
      // between "this build is broken" and "this input is not a MoonVeil VM",
      // so it travels with the failure instead of disappearing into a log.
      if (error.code === 'ETIMEDOUT') throw error;
      const said = cliFailure(error);
      const status = exitSummary(error);
      // "no reason was printed" is only acceptable when the process really
      // printed nothing *and* we can say how it died.
      const detail = [status, said].filter(Boolean).join(': ') || 'the CLI exited without a status or a message';
      throw Object.assign(fail('MNV_RUNTIME_FAILED', said || `The deobfuscator failed (${detail}).`),
        { detail, cliExit: error.exitCode, cliSignal: error.signal });
    }
    const stat = await fs.promises.lstat(target).catch(() => null);
    if (!stat?.isFile() || !stat.size) {
      throw Object.assign(fail('MNV_RUNTIME_FAILED', 'The engine exited 0 but wrote no source.'),
        { detail: 'exit code 0 with no output file' });
    }
    if (stat.size > maxOutput) throw fail('OUTPUT_LIMIT');
    const source = await fs.promises.readFile(target);
    if (source.length > maxOutput) throw fail('OUTPUT_LIMIT');
    if (source.equals(data)) throw fail('MNV_RUNTIME_FAILED', 'The engine returned its input unchanged.');
    const handle = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await handle.writeFile(source); } finally { await handle.close(); }
    return {
      outputPath, size: source.length, provider: 'local', engine: 'moonveil-runtime',
      // The input was executed to get here; the result must not be presented as
      // a static reconstruction.
      runtimeEngine: true, reviewWarning: true,
    };
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, { force: true }).catch(() => {});
    if (['INPUT_LIMIT', 'OUTPUT_LIMIT', 'ETIMEDOUT', 'MNV_RUNTIME_UNAVAILABLE', 'MNV_RUNTIME_DISABLED', 'MNV_RUNTIME_FAILED'].includes(error.code)) throw error;
    if (['ENOENT', 'EACCES'].includes(error.code)) throw fail('MNV_RUNTIME_UNAVAILABLE');
    throw fail('MNV_RUNTIME_FAILED', 'The MoonVeil runtime engine failed.');
  } finally {
    // The run directory holds the copy of the input, the recovered source and
    // the dump scratch space; all of it goes.
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { runMoonVeilRuntime, availability, commandPrefix, luauBinary, enabled, cliFailure, exitSummary, ENGINE_DIR };
