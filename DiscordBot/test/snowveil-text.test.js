'use strict';

// The decoded chunk arrives as one line whose encoded literals are a third of it.
// These tests cover the shortening, the appendix and the file header, so nothing
// is dropped on the way to something readable.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  scanLiterals, entropyOf, isEncodedLiteral, summariseLiterals,
  formatLiteralAppendix, formatDecodedAttachment,
} = require('../src/snowveil-text');
const { validateLuau } = require('../src/lua-formatter');

const ENCODED = 'SGrxa({g|a>{Zg(+KusZPxiyEOd!dEGLmf=HFsvWVDHzw7H}m+R7!FaOUe#8~+OUUDpC{Cx77;@XrCq@ehS02Pt}(_b~';
const ENCODED_TOO = `${ENCODED.slice(40)}${ENCODED.slice(0, 40)}`;

test('literals are scanned with their escapes and comments are skipped', () => {
  const source = 'local a = "one" -- "in a comment"\nlocal b = \'two\'\nlocal c = "quote \\" and backslash \\\\"';
  const literals = scanLiterals(source);
  assert.equal(literals.length, 3);
  assert.equal(literals[0].quote, '"');
  assert.equal(literals[0].raw, 'one');
  assert.equal(literals[1].quote, "'");
  assert.equal(literals[1].raw, 'two');
  assert.match(literals[2].raw, /quote \\" and backslash \\\\/);
  // The ranges point at the delimiters, so the source can be rebuilt exactly.
  for (const literal of literals) {
    assert.equal(source.slice(literal.start, literal.end), `${literal.quote}${literal.raw}${literal.quote}`);
  }
  // An unterminated literal ends the scan instead of inventing one.
  assert.equal(scanLiterals('local x = "unterminated').length, 0);
});

test('only long, symbol-heavy literals count as encoded', () => {
  assert.equal(isEncodedLiteral(ENCODED), true);
  assert.equal(isEncodedLiteral('short but encoded ?!'), false, 'too short to matter');
  assert.equal(isEncodedLiteral('This is an ordinary sentence with words and spaces. '.repeat(3)), false, 'prose is left alone');
  assert.equal(isEncodedLiteral(ENCODED, { minLength: 500 }), false, 'the threshold is respected');
});

test('encoded literals become numbered placeholders and prose is untouched', () => {
  const prose = 'local greeting = "hello there, this is a normal long sentence that should stay"';
  const source = `local a = "${ENCODED}"\nlocal b = "${ENCODED_TOO}"`;
  const { text, literals } = summariseLiterals(`${prose}\n${source}`);
  assert.equal(literals.length, 2);
  assert.deepEqual(literals.map(literal => literal.index), [1, 2]);
  assert.equal(literals[0].length, ENCODED.length);
  assert.ok(literals[0].entropy > 4, 'base85 has high entropy');
  assert.match(text, new RegExp(`"<literal #1: ${ENCODED.length} chars>"`));
  assert.match(text, new RegExp(`"<literal #2: ${ENCODED_TOO.length} chars>"`));
  assert.ok(text.includes(prose), 'the prose literal is untouched');
  assert.ok(!text.includes(ENCODED), 'the encoded literal is gone from the body');
});

test('the shortened body still parses as Luau', async () => {
  const source = `local a = "${ENCODED}" local b = "${ENCODED}"\nlocal function f(x) if x then return a end return b end\nreturn f(1)`;
  const { text } = summariseLiterals(source);
  await validateLuau(text, { timeoutMs: 20000 });
});

test('the appendix keeps every literal verbatim', () => {
  const { literals } = summariseLiterals(`local a = "${ENCODED}"`);
  const appendix = formatLiteralAppendix(literals);
  assert.match(appendix, /Encoded literals, verbatim/);
  assert.match(appendix, new RegExp(`-- \\[1\\] ${ENCODED.length} chars, entropy \\d\\.\\d\\d`));
  assert.ok(appendix.includes(ENCODED), 'the original is reproduced');
  assert.equal(formatLiteralAppendix([]), '', 'nothing shortened, no appendix');
});

test('the attachment header says what it is and what was shortened', () => {
  const { literals, text } = summariseLiterals(`local a = "${ENCODED}"`);
  const file = formatDecodedAttachment({ body: text, literals, bytes: 2048, syntax: 'valid', formatted: true });
  assert.match(file, /decoded text observed in the sandbox/);
  assert.match(file, /2048 byte\(s\)/);
  assert.match(file, /Syntax check: valid Luau/);
  assert.match(file, /Formatted by the bundled Luau formatter/);
  assert.match(file, new RegExp(`1 encoded literal\\(s\\) \\(${ENCODED.length} chars\\)`));
  assert.match(file, /Do not execute it/);
  assert.ok(file.includes('local a = "<literal #1'), 'the body is included');
  assert.ok(file.includes(ENCODED), 'the appendix follows the body');

  const fragment = formatDecodedAttachment({ body: 'local a =', bytes: 10, syntax: 'incomplete', formatted: false });
  assert.match(fragment, /does not parse as one chunk/);
  assert.match(fragment, /Left as the decoder wrote it/);
  assert.doesNotMatch(fragment, /encoded literal/);
});

test('entropy is zero for nothing and bounded for text', () => {
  assert.equal(entropyOf(''), 0);
  assert.equal(entropyOf('aaaa'), 0);
  assert.equal(Math.round(entropyOf('ab')), 1);
  assert.ok(entropyOf(ENCODED) < 8);
});
