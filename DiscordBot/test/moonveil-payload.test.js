'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { extract } = require('../src/moonveil-v2/payload');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.12-beta-2b82cbb0937dffba.upload.lua');

test('2.0.12 payload is recovered from its literal without invoking Luau', () => {
  // An invalid interpreter path proves this route does not start a subprocess.
  const result = extract(sample, { LUAU_BIN: '/no-such-luau-binary' });
  assert.equal(result.blobs.length, 1);
  assert.equal(result.blobs[0].from, 'literal');
  assert.equal(result.blobs[0].length, 1817);
  assert.deepEqual([...result.blobs[0].bytes.subarray(0, 5)], [1, 3, 0, 0, 8]);
  assert.equal(
    crypto.createHash('sha256').update(result.blobs[0].bytes).digest('hex'),
    '4d720ff4a3724d87eea82f23b359d743b3193dd2181eb2253086dc1c998d1964',
  );
});
