'use strict';

function isPrometheus(source) {
  const text = String(source || '');
  if (/wearedevs\.net\/obfuscator/i.test(text)) return true;

  const wrappedVararg = /\breturn\s*\(?\s*function\s*\(\s*\.\.\./i.test(text);
  const hasEnvironmentLookup = /\bgetfenv\s*\(/i.test(text);
  const hasVariadicRuntime = /\bselect\b/i.test(text) && /\bunpack\b/i.test(text);
  const hasEncodedStringTable = /\\\d{3}/.test(text) && /\blocal\s+[A-Za-z_]\w*\s*=\s*\{/i.test(text);
  const hasDispatcher = /\bwhile\b/i.test(text) && /\bif\b/i.test(text);
  return wrappedVararg && hasEnvironmentLookup && hasVariadicRuntime && hasEncodedStringTable && hasDispatcher;
}

module.exports = { isPrometheus };
