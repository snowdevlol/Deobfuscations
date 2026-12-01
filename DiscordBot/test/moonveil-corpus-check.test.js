'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { parseArgs, pickSamples, describe, summarise } = require('../scripts/moonveil-corpus-check');

test('parseArgs defaults to two smallest samples and a 120s timeout', () => {
  const options = parseArgs(['corpus']);
  assert.strictEqual(options.limit, 2);
  assert.strictEqual(options.timeoutMs, 120000);
  assert.ok(path.isAbsolute(options.root));
});

test('parseArgs accepts a sample count, --all and --timeout', () => {
  assert.strictEqual(parseArgs(['corpus', '5']).limit, 5);
  assert.strictEqual(parseArgs(['corpus', '--all']).limit, Infinity);
  assert.strictEqual(parseArgs(['corpus', '--timeout', '9000']).timeoutMs, 9000);
  assert.strictEqual(parseArgs(['--help']).help, true);
});

test('pickSamples orders by size and honours the limit', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-corpus-test-'));
  fs.writeFileSync(path.join(folder, 'big.lua'), 'x'.repeat(300));
  fs.writeFileSync(path.join(folder, 'small.lua'), 'x');
  fs.writeFileSync(path.join(folder, 'notes.txt'), 'ignore me');

  assert.deepStrictEqual(pickSamples(folder, 2).map(name => path.basename(name)), ['small.lua', 'big.lua']);
  assert.deepStrictEqual(pickSamples(folder, 1).map(name => path.basename(name)), ['small.lua']);
  assert.strictEqual(pickSamples(folder, Infinity).length, 2);
});

test('describe keeps analysis, candidate verdicts and machine output apart', () => {
  assert.deepStrictEqual(
    describe({ externalAnalysis: { source: 'axom', candidate: true, verification: { status: 'differs' } } }),
    { key: 'candidate:differs', source: 'axom' },
  );
  assert.deepStrictEqual(
    describe({ externalAnalysis: { source: 'moonveil21' } }),
    { key: 'analysis', source: 'moonveil21' },
  );
  assert.deepStrictEqual(describe({ moonveilV2: { lifted: true } }), { key: 'source', source: 'own' });
  assert.deepStrictEqual(describe({ moonveilV2: { lifted: false } }), { key: 'machine', source: 'own' });
});

test('summarise counts rows by key', () => {
  const rows = [{ key: 'candidate:same' }, { key: 'analysis' }, { key: 'candidate:same' }];
  assert.deepStrictEqual(summarise(rows), { 'candidate:same': 2, analysis: 1 });
});
