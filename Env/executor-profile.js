'use strict';

// Which executor name the simulated environment answers with.
//
// A protected wrapper frequently decides whether to decode at all by asking the
// client it is in (`identifyexecutor`, `getexecutorname`). When the name is
// missing, the run ends before anything is captured, which looks like "the file
// came back encoded". This module turns a requested name into the pair the
// environment reports. The name is used exactly as given — nothing here guesses
// a version or maps a short name onto somebody's product.
const MAX_NAME = 24;
const DEFAULT_VERSION = '1.0.0';

function invalid(message) {
  return Object.assign(new Error(message), { code: 'DUMPER_OPTION_INVALID' });
}

/**
 * Validate a requested executor name.
 *
 * @param {unknown} name the value the user asked for, e.g. `Delta`
 * @param {unknown} [version] optional version string
 * @returns {{name: string, version: string} | null} null when nothing was asked for
 */
function normalizeExecutor(name, version) {
  if (name == null) return null;
  const text = String(name).trim();
  if (!text) return null;
  if (text.length > MAX_NAME) throw invalid(`An executor name is at most ${MAX_NAME} characters.`);
  // Letters, digits, spaces and the three separators a product name uses. No
  // quotes, brackets or newlines: the value is echoed into a trace comment.
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(text)) {
    throw invalid('An executor name may contain letters, digits, spaces, dot, dash and underscore.');
  }
  if (/^arena env$/i.test(text)) throw invalid('Arena Env is the simulator itself; ask for the client the file expects.');
  let answer = DEFAULT_VERSION;
  if (version != null && String(version).trim()) {
    answer = String(version).trim();
    if (!/^[0-9][0-9A-Za-z.+-]{0,15}$/.test(answer)) throw invalid('An executor version starts with a digit and stays under 16 characters.');
  }
  return { name: text, version: answer };
}

// Names a protected file commonly checks for, in the order they are tried when the
// file itself names nobody. This is a list of product names seen in client checks, not
// a preference between them and not a claim about any of their internals.
const AUTO_NAMES = ['Delta', 'Solara', 'Hydrogen', 'Opiumware', 'Xeno'];

const GATE = /identifyexecutor|getexecutorname|isexecutorclosure|getexecutor/i;
const MAX_AUTO_ATTEMPTS = 6;

/**
 * Names the file itself asks for.
 *
 * A client check reads the identity and compares it, so the literal it compares
 * against is the answer that keeps the run alive. Only a comparison near an identity
 * call counts (`==`, `~=`, `:find`, `:match`), so an unrelated `print("ok")` two lines
 * later is not mistaken for a client name.
 *
 * A hint written in lower case is capitalised: a script that lowercases the answer
 * before comparing (`identifyexecutor():lower() == "solara"`) still matches, while an
 * exact comparison against a product name is the common case.
 *
 * @param {string} source
 * @returns {string[]}
 */
function executorHints(source) {
  const text = String(source || '');
  if (!GATE.test(text)) return [];
  const lines = text.split(/\r?\n/);
  const hints = [];
  const comparison = /(?:==|~=|:find\s*\(|:match\s*\(|string\.find\s*\(|string\.match\s*\()\s*["']([A-Za-z][A-Za-z0-9 ._-]{1,23})["']/g;
  for (let index = 0; index < lines.length; index++) {
    if (!/identifyexecutor|getexecutorname|isexecutorclosure|getexecutor/i.test(lines[index])) continue;
    // The comparison can sit on the call's line or on the next two, when the answer is
    // stored first.
    const segment = lines.slice(index, index + 3).join('\n');
    for (const match of segment.matchAll(comparison)) {
      let name = match[1].trim();
      if (/^arena env$/i.test(name)) continue;
      if (name === name.toLowerCase()) name = name[0].toUpperCase() + name.slice(1);
      if (!hints.some(existing => existing.toLowerCase() === name.toLowerCase())) hints.push(name);
      if (hints.length >= 2) return hints;
    }
  }
  return hints;
}

/**
 * Decide which identities to try.
 *
 * - `pinned`: the caller named one (`--executor Delta`) — one run, no guessing.
 * - `off`: nothing was requested, or `--executor off` — no surface at all.
 * - `auto`: the file's own hints first, then the shipped names, then the simulator
 *   itself. Automatic mode is the default so a run does not need a flag to be rescued.
 *
 * @param {{executor?: unknown, version?: unknown, source?: string}} options
 */
function resolveExecutorCandidates({ executor, version, source } = {}) {
  // Nothing requested is nothing impersonated: `auto` is passed explicitly by the layer
  // that has read the file and decided a client check is what stopped it, so a direct
  // call to the backend never starts pretending on its own.
  if (executor === undefined || executor === null) return { mode: 'off', list: [] };
  if (typeof executor === 'string' && /^off$/i.test(executor.trim())) return { mode: 'off', list: [] };
  if (!/^auto$/i.test(String(executor).trim())) {
    return { mode: 'pinned', list: [normalizeExecutor(executor, version)] };
  }
  const list = [];
  const push = entry => {
    if (!entry) return;
    if (list.some(existing => existing && existing.name.toLowerCase() === entry.name.toLowerCase())) return;
    list.push(entry);
  };
  for (const hint of executorHints(source)) {
    try { push(normalizeExecutor(hint, version)); } catch { /* a hint that is not a name is skipped */ }
  }
  // Every shipped name is tried; the attempt cap lives in the dumper, where the
  // remaining time budget is known. Nothing answers as the simulator at the end: a run
  // with no surface at all is what `--executor off` is for, and it is not an answer a
  // file that asked about its client would accept.
  for (const name of AUTO_NAMES) push(normalizeExecutor(name, version));
  return { mode: 'auto', list };
}

// Reading the identity is not the same as gating on it: a probe that prints
// `tostring(identifyexecutor)` must be answered exactly as before, or the environment
// starts advertising an executor to a file that was only looking around. A gate is the
// identity compared on its own line, or compared through the local it was stored in.
const COMPARISON = /(?:==|~=|:find\s*\(|:match\s*\(|:lower\s*\(|:upper\s*\(|string\.find|string\.match)/;
const IDENTITY = /identifyexecutor|getexecutorname|isexecutorclosure|getexecutor/i;

function wantsClientIdentity(source) {
  const text = String(source || '');
  if (!IDENTITY.test(text)) return false;
  if (executorHints(text).length > 0) return true;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!IDENTITY.test(line)) continue;
    // The call itself compared on its line, e.g. `if identifyexecutor() ~= "" then`.
    const tail = line.slice(line.search(IDENTITY));
    if (COMPARISON.test(tail)) return true;
    // The answer stored first, then compared: `local who = identifyexecutor()` … `who ==`.
    const stored = /(?:local\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*[^=]*$/.exec(line.slice(0, line.search(IDENTITY)));
    if (stored) {
      const name = stored[1];
      const following = lines.slice(index + 1, index + 4).join('\n');
      if (new RegExp(`(?:^|[^A-Za-z0-9_.])${name}\\s*(?:==|~=|:find|:match|:lower|:upper)|(?:==|~=)\\s*${name}(?:[^A-Za-z0-9_]|$)`).test(following)) return true;
    }
  }
  return false;
}

module.exports = {
  normalizeExecutor, resolveExecutorCandidates, executorHints, wantsClientIdentity,
  AUTO_NAMES, DEFAULT_VERSION, MAX_NAME, MAX_AUTO_ATTEMPTS,
};
