'use strict';

// Advisory match only: same byte-exact public generator wrapper, with the
// payload and checksum fields masked. These fields remain attacker-controlled.
const crypto = require('node:crypto');
const PROFILE = '024e441b0505cc1ae8d41dbc9c5098aea8001b8a044f04bc3c453535aaebec60';
const MAX_INPUT = 1024 * 1024;
function matchesAztProfile(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > MAX_INPUT) return false;
  const marker = 'N3=[==[';
  const startAt = source.indexOf(marker);
  if (startAt < 0 || source.indexOf(marker, startAt + marker.length) !== -1) return false;
  const start = startAt + marker.length;
  const end = source.indexOf(']==]', start);
  if (end < 0 || !source.startsWith('LPH&', start)) return false;
  const pattern = /(?<![A-Za-z0-9_])t=\{([0-9,]{1,180})\}/g;
  const match = pattern.exec(source);
  if (!match || pattern.exec(source) || match.index <= end) return false;
  const words = match[1].split(',');
  if (words.length !== 16 || words.some(x => !x || x.length > 10 || Number(x) > 0xffffffff)) return false;
  const wordStart = match.index + 3;
  const masked = source.slice(0, start) + '<PAYLOAD>' + source.slice(end, wordStart) + '<WORDS>' + source.slice(wordStart + match[1].length);
  return crypto.createHash('sha256').update(masked, 'utf8').digest('hex') === PROFILE;
}
module.exports = { matchesAztProfile };
