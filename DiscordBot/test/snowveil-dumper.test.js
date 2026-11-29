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
  recoverSeed, parseCapture, parseTextBlocks, capturePrelude, headerMagic,
  embeddedAlphabet, decodeWithAlphabet, unwrapHexText, assembleDecodedStream, sourceScore,
  isSourceText,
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
    'print("##SNV-CAP idx=1 kind=concat size=98120 ascii=100 head=49326a29213c3640 strings=I2j)!<6@PMT< | dc;i?1xS@pByY")',
    'print("##SNV-CAP idx=2 kind=rep size=2048 ascii=17 head=ff535642471c0a01 strings=normal | LZiIwA")',
  ].join('\n');
  const captures = parseCapture(trace);
  assert.equal(captures.length, 2);
  assert.deepEqual(captures[0], {
    index: 1, kind: 'concat', size: 98120, ascii: 100, head: '49326a29213c3640',
    strings: ['I2j)!<6@PMT<', 'dc;i?1xS@pByY'],
  });
  assert.equal(captures[1].kind, 'rep');
});

test('the dump is valid Luau, states its limits, and reports a bounded sandbox run', async () => {
  const payload = Buffer.from('payload under test');
  const source = sampleSource(payload, 4082494838);
  const outcome = await dumpSnowveil(source, {
    runSandbox: async () => 'print("##SNV-CAP idx=1 kind=concat size=4096 ascii=88 head=534e56 strings=abc | def")',
  });
  assert.ok(outcome.source.startsWith(HEADER));
  assert.match(outcome.source, /SnowVeil v3\.9/);
  assert.match(outcome.source, /alphabet seed: 4082494838/);
  assert.match(outcome.source, /concat 4096B ascii=88% head=534e56/);
  assert.match(outcome.source, /not recovered source, not a VM lift, and not a bypass claim/);
  assert.deepEqual(outcome.stats, {
    family: 'SnowVeil', version: '3.9', inputBytes: Buffer.byteLength(source), bindings: 2,
    slices: 1, slicesDecoded: 1, decodedBytes: payload.length, seed: 4082494838, radix: 88,
    alphabet: null, alphabetLiteralsDecoded: 0, decodedTextBytes: 0, decodedTextSyntax: null,
    decodedTextLiterals: 0, decodedTextFormatted: false,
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

test('the reporter cannot capture its own output', () => {
  const prelude = capturePrelude();
  // Building the hex with the shadowed concat called back into the reporter, so
  // every reported buffer was captured again at twice the size: the budget was
  // spent on the report instead of the decoder's real output.
  assert.match(prelude, /if __snv\.busy then return end/, 're-entrancy guard is installed');
  assert.match(prelude, /__snv\.busy = true/, 'the guard is raised before reporting');
  assert.match(prelude, /__snv\.busy = false/, 'and lowered afterwards');
  assert.ok(prelude.match(/__snv_table_orig\.concat/g).length >= 2, 'helpers use the original concat');
  assert.doesNotMatch(prelude, /return table\.concat\(out/, 'no helper calls the shadowed concat');
});

test('a captured buffer that is encoded payload is not reported as text', () => {
  // Printable, word-like, and almost keyword-free: this is what a base85 payload
  // looks like, and it must never be pasted into the excerpt.
  const payload = Buffer.from('I2j)!<6@PMT<dc;i?1xS@pByY>-`%EmzwDnnY)(R@`UROlLLQ54)ER%BOX6#Bc}pnInFB|z&bYG'.repeat(40));
  assert.equal(isSourceText(payload.toString('latin1')), false);
  // Real minified Lua carries keywords constantly.
  const source = 'local a=1 local function b() if a then return end end '.repeat(20);
  assert.equal(isSourceText(source), true);
  // Too short to judge is not text.
  assert.equal(isSourceText('local a=1'), false);
  // Binary is never text.
  assert.equal(isSourceText('\u0000\u0001local function end end'), false);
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

// v4.x vendors its alphabet as a literal and decodes 5 characters per 32-bit
// word with buffer.writeu32, so the alphabet is recoverable without a seed.
function encodeWithAlphabet(bytes, alphabet) {
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(padded);
  let text = '';
  for (let offset = 0; offset < padded.length; offset += 4) {
    let value = padded.readUInt32BE(offset);
    const group = new Array(5);
    for (let index = 4; index >= 0; index -= 1) {
      group[index] = alphabet[value % alphabet.length];
      value = Math.floor(value / alphabet.length);
    }
    text += group.join('');
  }
  return text;
}

test('an embedded v4 alphabet is found and its payload literals decode', () => {
  const alphabet = "zlQXe8x>}s0JHr6@L-5Y+U|fqA)i[G^43m?oD(=agbvPK;B,!Mcw*CWj~SkZ<Nn`1%:E]{p_#T/.d$&9I'72u";
  assert.equal(alphabet.length, 85);
  const payload = Buffer.from(Array.from({ length: 1400 }, (unused, index) => String.fromCharCode(65 + (index % 26))).join(''));
  const source = `-- This file was generated using SnowVeil v4.0\nlocal A="${alphabet}"\nlocal blob="${encodeWithAlphabet(payload, alphabet)}"\nreturn A, blob`;
  const found = embeddedAlphabet(source);
  assert.ok(found, 'alphabet literal was not found');
  assert.equal(found.text, alphabet);
  const chunks = decodeWithAlphabet(source, found);
  assert.equal(chunks.length, 1);
  assert.deepEqual(Buffer.from(chunks[0].bytes.subarray(0, payload.length)), payload);
});

test('hex text carried out of the sandbox is unwrapped layer by layer, with a bound', () => {
  const source = Buffer.from('local a = 1\nprint(a)');
  let wrapped = source.toString('latin1');
  for (let layer = 1; layer <= 5; layer += 1) {
    wrapped = Buffer.from(wrapped, 'latin1').toString('hex');
    // SnowVeil re-encodes its own output, so every layer is peeled off again.
    assert.deepEqual(unwrapHexText(Buffer.from(wrapped)), { buffer: source, layers: layer });
  }
  assert.deepEqual(unwrapHexText(Buffer.from('not hex at all')), { buffer: Buffer.from('not hex at all'), layers: 0 });
  // Binary output is reported as captured, never re-read as hex.
  const binary = Buffer.from([0x00, 0x01, 0x02, 0x03]);
  assert.deepEqual(unwrapHexText(binary), { buffer: binary, layers: 0 });
  // A layer that stops looking like text is not peeled, even if it is valid hex.
  const opaque = Buffer.from('deadbeef'.repeat(8));
  assert.deepEqual(unwrapHexText(opaque), { buffer: opaque, layers: 0 });
  assert.equal(unwrapHexText(Buffer.from([0x31, 0x32, 0x33]), 0).layers, 0);
});

test('the capture reports the decoder buffer once, not its own hex twice', async () => {
  const { dumpEnvironment } = require('../src/dumper');
  // The reporter builds hex with table.concat; if that is the shadowed concat it
  // captures itself and every reported size doubles, spending the report budget
  // on the report. One 2048-byte builder must stay one 2048-byte capture.
  const script = 'local parts = {} for i = 1, 8 do parts[i] = string.rep("ab", 128) end local out = table.concat(parts) return #out';
  const { source } = await dumpEnvironment(capturePrelude() + script, { runtime: 'luau', timeoutMs: 30000 });
  const sizes = parseCapture(source).map(capture => capture.size);
  assert.ok(sizes.includes(2048), `the real buffer was captured: ${sizes.join(',')}`);
  assert.ok(!sizes.some(size => size > 2048), `no doubled capture: ${sizes.join(',')}`);
  assert.equal(sizes.filter(size => size === 2048).length, 1, 'reported once');
});

test('decoded text blocks are joined into one stream instead of stacked', () => {
  // A repeated prefix, a longer version of the same text, and a buffer that never
  // reads as source: only the longest source window should survive.
  const text = Buffer.from('local a = 1 local function b() return a end');
  const longer = Buffer.concat([text, Buffer.from(' local c = 2 local d = 3')]);
  const payload = Buffer.from('I2j)!<6@PMT<dc;i?1xS@pByY>-`%EmzwDnnY)(R@`UROlLLQ54)ER%BOX');
  const blocks = [
    { index: 1, bytes: text },
    { index: 2, bytes: longer },
    { index: 3, bytes: text },
    { index: 4, bytes: payload },
  ];
  const { stream, folded } = assembleDecodedStream(blocks);
  assert.equal(stream, longer.toString());
  assert.equal(folded, 3, 'the prefix repeats and the payload buffer are folded in');
  assert.deepEqual(assembleDecodedStream([]), { stream: '', folded: 0 });
  assert.equal(sourceScore('I2j)!<6@PMT<dc;i?1xS@pByY'), 0, 'an encoded payload never scores as text');
  assert.ok(sourceScore('local a = 1') > 0);
});

test('text blocks are parsed in order and the report shows what the sandbox decoded', async () => {
  const blocks = parseTextBlocks([
    'print("##SNV-TEXT idx=2 hex=6c6f63616c2061")',
    'print("##SNV-TEXT idx=1 hex=6c6f63616c2062")',
  ].join('\n'));
  assert.deepEqual(blocks.map(block => block.index), [1, 2]);
  assert.equal(blocks[0].bytes.toString(), 'local b');
  // A decoded chunk is keyword-dense; a short marker would not be reported at all.
  const snippet = 'local function f(a) if a then return a end return nil end '.repeat(24);
  const hex = Buffer.from(snippet, 'latin1').toString('hex');
  const outcome = await dumpSnowveil(sampleSource(Buffer.from('payload'), 4082494838), {
    runSandbox: async () => [
      'print("##SNV-CAP idx=1 kind=concat size=2048 ascii=100 head=6c6f63616c strings=local")',
      `print("##SNV-TEXT idx=1 hex=${hex}")`,
      'print("##SNV-CAP idx=2 kind=concat size=2048 ascii=100 head=6c6f63616c strings=local")',
      `print("##SNV-TEXT idx=2 hex=${hex}")`,
    ].join('\n'),
  });
  assert.match(outcome.source, /Decoded text observed in the sandbox/);
  assert.match(outcome.source, /local function f\(a\)/);
  assert.match(outcome.source, /other block\(s\) repeated this text/);
  assert.equal(outcome.decodedStream, snippet);
  assert.equal(outcome.stats.decodedTextBytes, snippet.length);
  // The carried text parses as Lua, so the dump says so.
  assert.equal(outcome.stats.decodedTextSyntax, 'valid');
  assert.match(outcome.source, /syntax: valid Luau/);
});

test('runDump attaches the text the sandbox decoded as a second file', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snv-text-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'sample.lua');
  const output = path.join(dir, 'sample.snowveil.dump.luau');
  // A plain script the capture prelude can watch: it builds one large string with
  // table.concat, which is exactly the shape the dumper carries out as text.
  fs.writeFileSync(input, [
    '-- This file was generated using SnowVeil v3.9 [ https://discord.gg/example ]',
    'local parts = {}',
    'for index = 1, 120 do parts[index] = "local f" .. index .. " = function() return " .. index .. " end " end',
    'local payload = table.concat(parts)',
    'return #payload',
  ].join('\n'));
  const result = await runDump(input, output, { snowveilDump: true, snowveilCapture: true, timeoutMs: 30000 });
  assert.ok(result.snowveilDump.decodedTextBytes >= 2048, 'the sandbox run carries text out');
  assert.equal(result.snowveilDecodedPath, `${output}.decoded.txt`);
  const text = fs.readFileSync(result.snowveilDecodedPath, 'utf8');
  assert.match(text, /not verified original source/);
  assert.match(text, /local f1 = function\(\)/);
  assert.match(text, /Formatted by the bundled Luau formatter/);
  assert.equal(result.snowveilDecodedBytes, result.snowveilDump.decodedTextBytes);
});
