'use strict';

function detectEngine(src) {
  if (typeof src !== 'string') src = String(src);
  if (src.includes('--This File Obfuscated at Rbx.lol') || /RBX[EO]/.test(src.slice(0, 2048))) return 'rbxlol';
  if (/local [A-Za-z_][A-Za-z0-9_]*\s*=\s*\{[^}]*\}\s*;?\s*local [A-Za-z_][A-Za-z0-9_]*\s*=\s*\{/.test(src.slice(0, 4096)) && /([\'\"])(?:\\?.)*?\1\s*,\s*\1/.test(src.slice(0, 4096))) return 'wearedevs';
  return 'unknown';
}

module.exports = { detectEngine };
