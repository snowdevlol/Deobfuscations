'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateLuau } = require('../src/lua-formatter');
const { runDump } = require('../src/tools');
const { parseCommand } = require('../src/commands');
const {
  HEADER, dumpSnowveil, banner, libraryBindings, blobSpecs, alphabetFor, decodeSpec,
  recoverSeed, parseCapture, capturePrelude, headerMagic,
} = require('../src/snowveil-dumper');

// The dumper recovers a per-file seed by replaying the sample's own xorshift
// shuffle, so the test builds a sample the same way: encode known bytes into a
// `{3, "…", n}` spec and embed the seed as an integer literal.
function encodeSlice(bytes, seed, radix = 88) {
  const digits = alphabetFor(seed, radix);
  const chars = [];
  for (const [charCode, digit] of digits) chars[digit] = String.fromCharCode(charCode);
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(padded);
  let text = '';
  for (let offset = 0; offset < padded.length; offset += 4) {
    let value = padded.readUInt32BE(offset);
    const group = new Array(5);
    for (let index = 4; index >= 0; index -= 1) {
      group[index] = chars[value % radix];
      value = Math.floor(value / radix);
    }
    text += group.join('');
  }
  return `{3, "${text}", ${bytes.length}}`;
}

function sampleSource(bytes, seed, radix = 88) {
  return [
    '-- This file was generated using SnowVeil v3.9 [ https://discord.gg/example ]',
    'local payload = {',
    `    ${encodeSlice(bytes, seed, radix)},`,
    '}',
    `local seed = ${seed}`,
    'local function bind(library, member) return getfenv()[library][member] end',
    'local char = bind("string", "char")',
    'local concat = bind("table", "concat")',
    'return payload, seed, char, concat',
  ].join('\n');
}

test('banner and bound-library surface are read from the wrapper', () => {
  const source = sampleSource(Buffer.from('hello snowveil payload'), 4082494838);
  assert.equal(banner(source), '3.9');
  assert.deepEqual(libraryBindings(source), ['string.char', 'table.concat']);
  assert.equal(banner('local x = 1\nreturn x'), null);
});

test('the alphabet seed is recovered and the slice round-trips byte for byte', () => {
  const payload = Buffer.from('SnowVeil payload bytes with a lil padding');
  const source = sampleSource(payload, 4082494838);
  const specs = blobSpecs(source);
  assert.equal(specs.length, 1);
  const recovered = recoverSeed(source, specs);
  assert.ok(recovered, 'seed was not recovered');
  assert.equal(recovered.seed, 4082494838);
  assert.equal(recovered.partial, false);
  const decoded = decodeSpec(specs[0], recovered.digits);
  assert.ok(decoded, 'spec did not decode');
  assert.deepEqual(Buffer.from(decoded.bytes), payload);
});

test('a spec that does not satisfy the decoder invariants is not decoded', () => {
  // Wrong seed: the padding invariant no longer holds, so nothing is claimed.
  const source = sampleSource(Buffer.from('another payload for the guard'), 2431403293)
    .replace('2431403293', '4082494838');
  const specs = blobSpecs(source);
  const recovered = recoverSeed(source, specs);
  assert.equal(recovered, null);
  const { source: dump } = { source: '' };
  assert.equal(dump, '');
  return dumpSnowveil(source, { capture: false }).then(outcome => {
    assert.match(outcome.source, /seed not recovered/);
    assert.match(outcome.source, /partial = true/);
  });
});

test('captured buffers are parsed from the sandbox markers', () => {
  const trace = [
    'print("##SNV-CAP kind=concat size=98120 ascii=100 head=49326a29213c3640 strings=I2j)!<6@PMT< | dc;i?1xS@pByY")',
    'print("##SNV-CAP kind=rep size=2048 ascii=17 head=ff535642471c0a01 strings=normal | LZiIwA")',
  ].join('\n');
  const captures = parseCapture(trace);
  assert.equal(captures.length, 2);
  assert.deepEqual(captures[0], {
    kind: 'concat', size: 98120, ascii: 100, head: '49326a29213c3640',
    strings: ['I2j)!<6@PMT<', 'dc;i?1xS@pByY'],
  });
  assert.equal(captures[1].kind, 'rep');
});

test('the dump is valid Luau, states its limits, and reports a bounded sandbox run', async () => {
  const payload = Buffer.from('payload under test');
  const source = sampleSource(payload, 4082494838);
  const outcome = await dumpSnowveil(source, {
    runSandbox: async () => 'print("##SNV-CAP kind=concat size=4096 ascii=88 head=534e56 strings=abc | def")',
  });
  assert.ok(outcome.source.startsWith(HEADER));
  assert.match(outcome.source, /SnowVeil v3\.9/);
  assert.match(outcome.source, /alphabet seed: 4082494838/);
  assert.match(outcome.source, /concat 4096B ascii=88% head=534e56/);
  assert.match(outcome.source, /not recovered source, not a VM lift, and not a bypass claim/);
  assert.deepEqual(outcome.stats, {
    family: 'SnowVeil', version: '3.9', inputBytes: Buffer.byteLength(source), bindings: 2,
    slices: 1, slicesDecoded: 1, decodedBytes: payload.length, seed: 4082494838, radix: 88,
    captureChunks: 1, captureRan: true,
  });
  assert.deepEqual(outcome.warnings, []);
  await validateLuau(outcome.source, { timeoutMs: 20000 });
});

test('a sandbox failure downgrades to the static layer instead of failing the dump', async () => {
  const source = sampleSource(Buffer.from('static only'), 4082494838);
  const outcome = await dumpSnowveil(source, { runSandbox: async () => { throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); } });
  assert.equal(outcome.stats.captureRan, false);
  assert.match(outcome.source, /not run: ETIMEDOUT/);
  assert.match(outcome.warnings.join(' '), /static layer only/);
  assert.match(outcome.source, /partial = true/);
});

test('capturePrelude only shadows globals, because library tables are read-only', () => {
  const prelude = capturePrelude();
  assert.match(prelude, /string, table = __snv_string, __snv_table/);
  assert.doesNotMatch(prelude, /^string\.char = function/m);
  assert.match(prelude, /##SNV-CAP/);
});

test('.snv selects the dumper by default and --behavior keeps the trace path', () => {
  const plain = parseCommand('.snv sample.lua');
  assert.equal(plain.kind, 'tool');
  assert.equal(plain.snvBehavior, undefined);
  assert.equal(plain.snvClean, undefined);
  const behavior = parseCommand('.snv --behavior sample.lua');
  assert.equal(behavior.kind, 'tool');
  assert.equal(behavior.snvBehavior, true);
  assert.equal(parseCommand('.snv --behavior --trace sample.lua').kind, 'invalid');
  assert.equal(parseCommand('.dump --behavior sample.lua').kind, 'invalid');
});

test('runDump writes the SnowVeil dump for a matching sample', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snv-dump-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'sample.lua');
  const output = path.join(dir, 'sample.snowveil.dump.luau');
  fs.writeFileSync(input, sampleSource(Buffer.from('runDump payload'), 4082494838));
  const result = await runDump(input, output, { snowveilDump: true, snowveilCapture: false, timeoutMs: 30000 });
  assert.equal(result.provider, 'local');
  assert.equal(result.snowveilDump.slicesDecoded, 1);
  const written = fs.readFileSync(output, 'utf8');
  assert.ok(written.startsWith(HEADER));
  assert.match(written, /partial = true/, 'a dump without the sandbox run is partial');
  await validateLuau(written, { timeoutMs: 20000 });
});

test('a captured header tag is reported, but only when it is ASCII', () => {
  assert.equal(headerMagic('ff535642471c0a01'), 'SVBG');
  assert.equal(headerMagic('49326a29213c3640'), 'I2j)!<6@');
  assert.equal(headerMagic('00ff0102030405'), null);
  assert.equal(headerMagic(''), null);
});

test('a wider radix variant is recovered from the same invariants', () => {
  // Some SnowVeil builds map 92 characters and accumulate in base 92 instead of
  // 88; the wrapper states both numbers, and the decoder invariants pick it.
  const payload = Buffer.from('payload encoded with the wider radix');
  const source = sampleSource(payload, 2151648426, 92);
  const specs = blobSpecs(source);
  const recovered = recoverSeed(source, specs);
  assert.ok(recovered, 'seed/radix pair was not recovered');
  assert.equal(recovered.seed, 2151648426);
  assert.equal(recovered.radix, 92);
  const decoded = decodeSpec(specs[0], recovered.digits, recovered.radix);
  assert.deepEqual(Buffer.from(decoded.bytes), payload);
});
