'use strict';

// The envelope is the only part of a Luraph wrapper that can be read without
// running it, so these tests pin the reading rules: block order, base85 details,
// the one-or-two stream split, and every case where the honest answer is "still
// opaque" instead of a guess.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');

const {
  UnsupportedEnvelope, detectVersion, readLphBlocks, decodeBase85,
  decompressStream, looksLikeVmSource, printableShare, unpackEnvelope,
  formatEnvelopeReport, dumpLuraph, scanAntiTamper, formatAntiTamperReport,
  decodeLiteral, escapeShare,
} = require('../src/luraph-dumper');

const BANNER = '-- This file was protected using Luraph Obfuscator v14.7\n';

// The inverse of the reader: four little-endian bytes per five digits.
function encodeBase85(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    let value = 0;
    for (let j = 3; j >= 0; j--) value = value * 256 + (bytes[i + j] || 0);
    const digits = [];
    for (let j = 0; j < 5; j++) { digits.unshift(String.fromCharCode((value % 85) + 33)); value = Math.floor(value / 85); }
    out += digits.join('');
  }
  return out;
}

// Observed blocks are `LPH` + one marker character + the digits, e.g. `LPH$!!17#`.
// The marker is skipped by the reader, exactly as the reference decoder does.
function block(bytes) {
  return `[=[LPH$${encodeBase85(bytes)}]=]`;
}

const VM_TEXT = 'local function interpret(op) return op end return interpret\n';
const DATA = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 0xff, 0x00, 0x41]);

function zstd(bytes) {
  return zlib.zstdCompressSync(bytes);
}

test('the version banner is read from the wrapper header only', () => {
  assert.equal(detectVersion(BANNER), '14.7');
  assert.equal(detectVersion('-- This file was protected using Luraph Obfuscator v15.0.1'), '15.0.1');
  assert.equal(detectVersion(`--${'x'.repeat(9000)}\n-- This file was protected using Luraph Obfuscator v14.7`), null);
  assert.equal(detectVersion('local x = 1'), null);
});

test('blocks are read in order and a truncated block is refused', () => {
  const first = block(zstd(Buffer.from(VM_TEXT)));
  const second = block(zstd(DATA));
  const blocks = readLphBlocks(`${BANNER}local a = ${first}\nlocal b = ${second}\n`);
  assert.equal(blocks.length, 2);
  assert.ok(blocks[0].startsWith('LPH'));
  assert.throws(() => readLphBlocks(`${BANNER}local a = [=[LPHabcdef`), UnsupportedEnvelope);
  assert.throws(() => readLphBlocks(`${BANNER}local a = [=[LPHabcdef\n]=]`), /newline/);
  assert.throws(() => readLphBlocks(`${BANNER}${block(Buffer.alloc(4))}${block(Buffer.alloc(4))}${block(Buffer.alloc(4))}`), /more than two/);
  assert.deepEqual(readLphBlocks('local a = [=[not lph]=]'), []);
});

test('base85 decoding is little-endian, four bytes per five digits, and accepts z', () => {
  const bytes = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x28, 0xb5, 0x2f, 0xfd]);
  assert.deepEqual(decodeBase85(`LPH$${encodeBase85(bytes)}`), bytes);
  // The character after `LPH` is a marker, not a digit: a real block starts
  // `LPH$!!17#` and decodes from the `!` onwards.
  assert.deepEqual(decodeBase85('LPH$!!!!!'), Buffer.alloc(4));
  // A run of five zero digits may be written as a single `z`.
  assert.deepEqual(decodeBase85('LPH$!!!!!z'), decodeBase85('LPH$!!!!!!!!!!'));
  assert.throws(() => decodeBase85('NOPE'), /marker/);
  assert.throws(() => decodeBase85('LPH$abc'), /length/);
  assert.throws(() => decodeBase85('LPH$ab cd'), /digit/);
});

test('a zstd layer is decompressed and an unrecognised one stays opaque', () => {
  const plain = Buffer.from(VM_TEXT);
  assert.deepEqual(decompressStream(zstd(plain)), plain);
  // Up to three zero bytes of padding after the frame are tolerated.
  assert.deepEqual(decompressStream(Buffer.concat([zstd(plain), Buffer.alloc(2)])), plain);
  assert.equal(decompressStream(Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x01])), null);
  assert.equal(decompressStream(Buffer.alloc(0)), null);
});

test('text and printability checks do not call binary data source', () => {
  assert.equal(looksLikeVmSource(Buffer.from(VM_TEXT)), true);
  assert.equal(looksLikeVmSource(Buffer.from('local x = function() end')), false);
  assert.equal(looksLikeVmSource(Buffer.from([0x6c, 0x6f, 0x63, 0x00])), false);
  assert.equal(printableShare(Buffer.from('abcd')), 1);
  assert.equal(printableShare(Buffer.from([0, 1, 2, 3])), 0);
});

test('a single stream holding VM text is reported as a source blob, not the user source', () => {
  const result = unpackEnvelope(`${BANNER}local chunk = ${block(zstd(Buffer.from(VM_TEXT)))}`);
  assert.equal(result.version, '14.7');
  assert.equal(result.mode, 'partial_source_blob');
  assert.equal(result.streams.length, 1);
  assert.equal(result.data.toString(), VM_TEXT);
  assert.equal(result.vm, null);
  assert.match(result.notes.join(' '), /not proof/);
});

test('a single undecodable stream is reported as an opaque blob with its digest', () => {
  const opaque = Buffer.from('not a compressed frame at all');
  const result = unpackEnvelope(`${BANNER}local chunk = ${block(opaque)}`);
  assert.equal(result.mode, 'partial_encoded_blob');
  // Base85 encodes whole four-byte groups, so the decoded layer is padded and
  // the recovered text is the padded bytes, not the original length guessed.
  assert.equal(result.data.length % 4, 0);
  assert.ok(result.data.subarray(0, opaque.length).equals(opaque));
  assert.equal(result.data.subarray(opaque.length).every((byte) => byte === 0), true);
  assert.equal(result.streams[0].compression, 'unknown');
  assert.equal(result.streams[0].plain, null);
});

test('two streams are split into interpreter and data only when the roles are clear', () => {
  const vm = block(zstd(Buffer.from(VM_TEXT)));
  const data = block(zstd(DATA));
  const split = unpackEnvelope(`${BANNER}local a = ${vm}\nlocal b = ${data}`);
  assert.equal(split.mode, 'partial_vm');
  assert.equal(split.vm.toString(), VM_TEXT);
  assert.deepEqual(split.data, DATA);

  // Order does not decide the role: the text-like stream is the interpreter.
  const reversed = unpackEnvelope(`${BANNER}local a = ${data}\nlocal b = ${vm}`);
  assert.equal(reversed.vm.toString(), VM_TEXT);
  assert.deepEqual(reversed.data, DATA);

  // Two binary streams cannot be told apart, so they are not labelled.
  const ambiguous = unpackEnvelope(`${BANNER}${block(zstd(DATA))}${block(zstd(Buffer.from([9, 9, 9, 9])))}`);
  assert.equal(ambiguous.mode, 'partial_ambiguous_vm');
  assert.equal(ambiguous.vm, null);

  // One opaque stream in the pair means the pair is not split at all.
  const mixed = unpackEnvelope(`${BANNER}${block(zstd(Buffer.from(VM_TEXT)))}${block(Buffer.from([0, 1, 2]))}`);
  assert.equal(mixed.mode, 'partial_mixed_streams');
  assert.equal(mixed.vm, null);
});

test('inputs that are not an envelope are rejected with a reason', () => {
  assert.throws(() => unpackEnvelope(''), /empty/);
  assert.throws(() => unpackEnvelope('local x = 1'), /no LPH block/);
  assert.throws(() => unpackEnvelope(BANNER + '[=[LPHabc'), /unterminated/);
});

test('the report names the version, the mode, and that nothing ran', () => {
  const { source, stats } = dumpLuraph(`${BANNER}local a = ${block(zstd(Buffer.from(VM_TEXT)))}`);
  assert.equal(stats.runtime, 'static-envelope');
  assert.equal(stats.version, '14.7');
  assert.equal(stats.mode, 'partial_source_blob');
  assert.equal(stats.streams, 1);
  assert.match(source, /^Luraph v14\.7: partial_source_blob/);
  assert.match(source, /static only: nothing was executed/);
  assert.match(source, /\[1\] \d+ chars · \d+ byte\(s\) base85 · \d+ byte\(s\) zstd/);
  assert.equal(formatEnvelopeReport(null), '-- Luraph: nothing to report.');
});

test('a pinned real sample keeps its recovered digest', { skip: !fs.existsSync('/tmp/lph-corpus/0014079c227766b6.lua') }, () => {
  const source = fs.readFileSync('/tmp/lph-corpus/0014079c227766b6.lua', 'utf8');
  const { stats } = dumpLuraph(source);
  assert.equal(stats.mode, 'partial_encoded_blob');
  assert.equal(stats.payloadBytes, 190464);
  assert.equal(stats.payloadSha256, 'b832d8d672992140e6926be4f623ad7798eac48cab77874993ef0e5fa8fdb5ac');
});

test('escape-encoded strings decode to the API name they hide', () => {
  assert.equal(decodeLiteral('"\\x73\\x74\\x72\\x69\\x6e\\x67"'), 'string');
  assert.equal(decodeLiteral('"\\114\\101a\\100"'), 'read');
  assert.equal(decodeLiteral('"\\u{72}ead"'), 'read');
  // \z swallows the whitespace after it, so a name can be split across padding.
  assert.equal(decodeLiteral('"re\\z   a"'), 'rea');
  assert.ok(escapeShare('"\\x73\\x74"') >= 0.5);
  assert.ok(escapeShare('"readu8"') < 0.5);
});

test('the guard inventory names what a wrapper does to protect itself', () => {
  const wrapper = `${BANNER}local a=getfenv()["\\x73\\x74\\x72\\x69\\x6e\\x67"]["\\x62\\x75\\x66\\x66\\x65\\x72"];`
    + 'local b=(-3+((0x8*8)%(4*4)));'
    + 'if not game.Players then error("no") end;'
    + 'for K=0.0,255.0,1 do m[K]=f(K) end;'
    + `local p=${block(zstd(Buffer.from('x')))}`;
  const inventory = scanAntiTamper(wrapper);
  const ids = inventory.signals.map((signal) => signal.id);
  // The `error("no")` inside the assertion is itself a signal: forcing an
  // error is how a failed check is made fatal.
  assert.deepEqual(ids.sort(), ['builtin-laundering', 'environment-assertion', 'forced-error', 'opaque-arithmetic']);
  assert.equal(inventory.escapedLiterals, 2);
  assert.deepEqual(inventory.escapedExamples.sort(), ['buffer', 'string']);
  assert.equal(inventory.opcodeMapLoops, 1);
  assert.ok(inventory.blockBytes > 0);

  const report = formatAntiTamperReport(inventory);
  assert.match(report, /builtin-laundering x1/);
  assert.match(report, /decoded: buffer, string/);
  assert.match(report, /256-entry handler table built at run time/);
  assert.match(report, /no signal is bypassed/);
});

test('a truncated payload is reported, not treated as a scan failure', () => {
  const inventory = scanAntiTamper(`${BANNER}if not game then error(1) end [=[LPHabc`);
  assert.equal(inventory.blockBytes, null);
  assert.match(formatAntiTamperReport(inventory), /truncated or unreadable/);
  assert.equal(formatAntiTamperReport(null), '-- Luraph guards: nothing to report.');
});

test('the pinned heavy sample keeps its measured guard counts', { skip: !fs.existsSync('/tmp/lph-corpus/04edb2ab693a9f85.lua') }, () => {
  const source = fs.readFileSync('/tmp/lph-corpus/04edb2ab693a9f85.lua', 'utf8');
  const inventory = scanAntiTamper(source);
  const byId = Object.fromEntries(inventory.signals.map((signal) => [signal.id, signal.count]));
  assert.equal(byId['builtin-laundering'], 1728);
  assert.equal(byId['environment-assertion'], 1);
  assert.equal(inventory.escapedLiterals, 2978);
  assert.deepEqual(inventory.escapedExamples.slice(0, 3), ['string', 'buffer', 'sub']);
});
