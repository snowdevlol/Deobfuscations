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

module.exports = { normalizeExecutor, DEFAULT_VERSION, MAX_NAME };
