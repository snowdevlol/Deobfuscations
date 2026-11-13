'use strict';

function detectEngine(source) {
  const head = String(source).slice(0, 300);
  if (head.includes('wearedevs.net/obfuscator')) return 'wearedevs';
  if (head.includes('protected by rbx.lol')) return 'rbxlol';
  if (/RBXE/.test(String(source).slice(0, 4000))) return 'rbxlol';
  return 'unknown';
}

module.exports = { detectEngine };
