'use strict';

// A disposable boundary for an engine that runs a stranger's file.
//
// The rule this file implements is the one that was asked for: **an engine sees the
// files it was given, and nothing else.** Not the repository, not the bot's source,
// not `/proc/1/environ` where the Discord token lives. When the engine exits, its
// directory is deleted, and whatever it produced is scanned before it is returned.
//
// Three pieces:
//
//   1. `wrapInvocation()` — runs the engine under bubblewrap when it is available.
//      `/usr`, `/bin`, `/lib*` are read-only, the engine's own directory is
//      read-only, the job directory is the only writable path, `/tmp` is a fresh
//      tmpfs, `/proc` is the child's own process table, and the network is off.
//      Without bubblewrap nothing is faked: the mode is `none`, the startup report
//      says so, and `SECURITY.md` explains what that means.
//   2. `createSandboxDir()` — the per-job directory, holding a copy of the input and
//      nothing from the repository. Deleting it is part of the job, not an
//      afterthought.
//   3. `scanSandboxResult()` — after the run, the output and the engine's console are
//      checked. A configured secret, a process-table dump, a passwd line or an
//      environment block means the run is refused rather than returned: the point of
//      the sandbox is that "it answered" is not the same as "the answer is safe".
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { containsConfiguredSecret } = require('./sensitive-output');

const DEFAULT_ENV = Object.freeze({
  PATH: '/usr/local/bin:/usr/bin:/bin',
  LANG: 'C.UTF-8',
  PYTHONDONTWRITEBYTECODE: '1',
});

function whichBinary(names, env = process.env) {
  const dirs = String(env.PATH || '/usr/local/bin:/usr/bin:/bin').split(path.delimiter).filter(Boolean);
  for (const name of names) {
    if (name.includes('/')) { if (fs.existsSync(name)) return name; continue; }
    for (const dir of dirs) {
      const candidate = path.join(dir, name);
      try { if (fs.statSync(candidate).isFile()) return candidate; } catch { /* keep looking */ }
    }
  }
  return null;
}

/**
 * `bwrap` when it exists, otherwise `none`. `unshare` is not used as a fallback on
 * purpose: it gives a new mount namespace but the same mounts, so the repository
 * would still be readable and calling that a sandbox would be a lie.
 */
function detectSandbox({ env = process.env, exists = fs.existsSync } = {}) {
  const requested = String(env.SANDBOX || 'auto').trim().toLowerCase();
  if (requested === 'none' || requested === 'off') return { mode: 'none', reason: 'disabled by SANDBOX' };
  const bwrap = requested === 'bwrap' ? (env.SANDBOX_BWRAP || whichBinary(['bwrap'], env)) : whichBinary(['bwrap', '/usr/bin/bwrap', '/usr/local/bin/bwrap'], env);
  if (bwrap && exists(bwrap)) {
    return { mode: 'bwrap', binary: bwrap, network: String(env.SANDBOX_NET || 'off').toLowerCase() === 'on' };
  }
  return { mode: 'none', reason: 'bubblewrap is not installed' };
}

let cached = null;
function sandboxPlan() {
  if (!cached) cached = detectSandbox();
  return cached;
}

/**
 * Wrap one invocation. Returns `{command, args, cwd, mode}` — unchanged when there is
 * no sandbox, so the caller does not branch.
 */
function wrapInvocation({ command, args = [], cwd, jobDir = null, engineDir = null, readOnlyPaths = [], env = DEFAULT_ENV } = {}, plan = sandboxPlan()) {
  if (plan.mode !== 'bwrap') return { command, args, cwd, mode: plan.mode };
  const workdir = cwd || process.cwd();
  const writableDir = jobDir || workdir;
  const wrapped = [
    '--unshare-all',
    ...(plan.network ? ['--share-net'] : []),
    '--die-with-parent',
    '--new-session',
    // The interpreter and the engine's own files: readable, never writable.
    '--ro-bind-try', '/usr', '/usr',
    '--ro-bind-try', '/bin', '/bin',
    '--ro-bind-try', '/sbin', '/sbin',
    '--ro-bind-try', '/lib', '/lib',
    '--ro-bind-try', '/lib64', '/lib64',
    '--ro-bind-try', '/etc/ld.so.cache', '/etc/ld.so.cache',
    '--ro-bind-try', '/etc/alternatives', '/etc/alternatives',
    '--ro-bind-try', '/etc/ssl/certs', '/etc/ssl/certs',
  ];
  // Set up the private /tmp before any binds that may themselves live under it.
  wrapped.push('--tmpfs', '/tmp');
  // The engine's directory is mounted, not copied: read-only, so a run cannot edit
  // the tool it was given.
  if (engineDir) wrapped.push('--ro-bind-try', engineDir, engineDir);
  for (const entry of readOnlyPaths) {
    if (typeof entry !== 'string' || !path.isAbsolute(entry) || path.resolve(entry) === path.parse(entry).root) throw new Error('invalid sandbox read-only path');
    const resolved = path.resolve(entry);
    if (['/usr', '/bin', '/sbin', '/lib', '/lib64'].some(root => resolved === root || resolved.startsWith(root + path.sep))) continue;
    wrapped.push('--ro-bind-try', entry, entry);
  }
  wrapped.push(
    // The job directory is the only writable place, and /tmp belongs to this job.
    '--bind', writableDir, writableDir,
    '--proc', '/proc',
    '--dev', '/dev',
    '--chdir', workdir,
  );
  for (const [name, value] of Object.entries(env)) wrapped.push('--setenv', name, String(value));
  wrapped.push('--', command, ...args);
  return { command: plan.binary, args: wrapped, cwd: workdir, mode: 'bwrap' };
}

/**
 * The per-job directory: the input, copied in, and nothing else. The caller deletes
 * it; `destroySandbox()` is exported so the deletion is a named step rather than a
 * stray `rm` in a `finally`.
 */
function createSandboxDir({ inputPath, inputBuffer = null, prefix = 'sandbox-' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  if (inputPath) fs.copyFileSync(inputPath, path.join(dir, path.basename(inputPath)));
  if (inputBuffer) fs.writeFileSync(path.join(dir, 'input.lua'), inputBuffer, { mode: 0o600 });
  return dir;
}

function destroySandbox(dir) {
  if (!dir) return false;
  try { fs.rmSync(dir, { recursive: true, force: true }); return true; } catch { return false; }
}

/**
 * Evidence that a run reached outside its directory. These are shapes a successful
 * escape leaves behind, not things a normal deobfuscation prints.
 */
const HOST_EVIDENCE = [
  { id: 'passwd', re: /root:[x*]?:0:0:/ },
  { id: 'proc-environ', re: /(?:DISCORD_TOKEN|PASTEFY_TOKEN|GEMINI_API_KEY|GITHUB_TOKEN)\s*=/ },
  { id: 'proc-maps', re: /\/proc\/\d+\/(?:maps|environ|cmdline)/ },
  { id: 'host-env', re: /(?:^|\n)(?:PWD|HOME|USER|PATH)=[^\n]*\n(?:HOME|USER|PATH)=/ },
  { id: 'repo-source', re: /DiscordBot\/(?:src|package\.json)|Deobfuscations\/|node_modules\/(?:discord\.js|ws)\// },
];

/**
 * @returns {{verdict:'clean'|'refused', reasons:string[]}}
 *   `refused` means the run's text is not returned at all — not scrubbed, refused,
 *   because a scrub would still ship a file the sandbox failed to contain.
 */
function scanSandboxResult({ stdout = '', stderr = '', output = '', env = process.env } = {}) {
  const text = [String(stdout), String(stderr), String(output)].join('\n');
  if (!text.trim()) return { verdict: 'clean', reasons: [] };
  const reasons = [];
  if (containsConfiguredSecret(text, env)) reasons.push('configured-secret');
  for (const { id, re } of HOST_EVIDENCE) if (re.test(text)) reasons.push(id);
  return reasons.length ? { verdict: 'refused', reasons } : { verdict: 'clean', reasons: [] };
}

/** One line for the startup report: what the boundary actually is right now. */
function describeSandbox(plan = sandboxPlan()) {
  if (plan.mode === 'bwrap') {
    return `bwrap (own /proc, /tmp and the job dir only, engine and /usr read-only, network ${plan.network ? 'on' : 'off'})`;
  }
  return `none (${plan.reason || 'unavailable'}) — engines share the bot's filesystem; see SECURITY.md`;
}

module.exports = {
  detectSandbox, sandboxPlan, wrapInvocation, createSandboxDir, destroySandbox,
  scanSandboxResult, describeSandbox, HOST_EVIDENCE, DEFAULT_ENV,
};
