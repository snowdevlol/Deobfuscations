'use strict';

// The cleaner is the only pass that gives names back, so each of its steps has
// to be pinned to the shape it was written for: a step that quietly stops
// matching would leave the file readable-looking and unnamed, and nothing else
// in the pipeline would notice.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cleaner = require('../src/moonveil-v2/clean');
const { luauParser } = require('../src/moonveil-v2/v2');

const parses = source => {
  const tree = luauParser().parse(source);
  const error = tree?.rootNode?.descendantsOfType?.('ERROR')?.[0]
    || (tree?.rootNode?.hasError ? tree.rootNode : null);
  assert.equal(error, null, `not a program: ${source}`);
  return tree;
};

test('the getfenv detour folds to the library functions it names', () => {
  // The machine table is `a`, the environment is a field of it, and the chunk
  // reaches its libraries through the whole chain.
  const source = [
    '_ = getfenv()',
    'a.a.a.a.a.a.a._["bit32"]["bxor"](1, 2)',
    '',
  ].join('\n');
  const folded = cleaner.foldLibraryReads(cleaner.resolveGlobals(source));
  assert.match(folded, /bit32\.bxor\(1, 2\)/);
  // The environment itself stays: it is the chunk's own value, and a rewrite
  // that took it away would be a claim about what the rest of the file does.
  assert.doesNotMatch(folded, /a\.a\.a/);
  parses(folded);
});

test('a local takes the name of the library function it holds', () => {
  const source = ['local d = bit32.bxor', 'local b = d(1, 2)', ''].join('\n');
  const named = cleaner.nameLocals(source);
  assert.match(named, /local bxor = bit32\.bxor/);
  assert.match(named, /local b = bxor\(1, 2\)/);
  parses(named);
});

test('a box is read back to the value inside it', () => {
  const one = cleaner.unboxLocals('local t = 1\nt = {[3] = t}\nreturn t[3]\n');
  assert.equal(one, 'local t = 1\n\nreturn t\n');
  // The two-field box carries its key alongside the value, and the self-write
  // that follows it is part of the wrapper, not a use of it.
  const two = cleaner.unboxLocals('local t = 1\nt = {[1] = 3,[3] = t}\nt[2] = t\nreturn t[3]\n');
  assert.equal(two, 'local t = 1\n\n\nreturn t\n');
});

test('a box that is used for anything else is left alone', () => {
  const source = 'local t = 1\nt = {[3] = t}\nprint(t[1])\nreturn t[3]\n';
  assert.equal(cleaner.unboxLocals(source), source);
});

test('the ring reads land on the slot they name', () => {
  // Twelve boxed values handed to `:q({...})`, then read back by slot.
  const values = 'abcdefghijkl'.split('');
  const source = [
    'local a, c, q',
    'q = function(self, ring) return ring end',
    'local ' + values.join(', '),
    values.map((name, index) => `${name} = ${index + 1}`).join('\n'),
    values.map(name => `${name} = {[3] = ${name}}`).join('\n'),
    'a = q({%s})'.replace('%s', values.join(', ')),
    'c = function(ring) return ring[9][3], ring[12][3] end',
    'return c(a)',
    '',
  ].join('\n');
  assert.equal(cleaner.ringWidth(source), 12);
  const unboxed = cleaner.unboxLocals(source);
  const dropped = cleaner.dropRingBoxReads(unboxed, cleaner.ringWidth(unboxed));
  assert.match(dropped, /return ring\[9\], ring\[12\]/);
  parses(dropped);
});

test('the whole cleanup keeps the program parseable, in either mode', () => {
  const sample = path.join(__dirname, 'fixtures', 'moonveil-clean-sample.lua');
  const source = fs.readFileSync(sample, 'utf8');
  for (const settings of [{ unbox: true }, { unbox: false }]) {
    const { code, steps } = cleaner.clean2(source, settings);
    parses(code);
    assert.ok(steps.includes('globals'), 'the library detour was not folded');
    assert.ok(steps.includes('states'), 'the dispatch was not written as cases');
    assert.ok(code.split('\n').length <= source.split('\n').length + 8);
    if (settings.unbox) assert.doesNotMatch(code, /\{\[3\] = /);
    else assert.match(code, /\{\[3\] = /);
  }
});
