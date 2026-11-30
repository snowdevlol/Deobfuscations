'use strict';

// A chunk that hides its strings keeps them in a table it builds, so every read
// is `get(58383)` — a constant the file already carries. These tests pin the
// substitution: every call, no invented value, and nothing shipped that stops
// parsing. The fixtures are written the way such a chunk writes them, one entry
// per line for the chunk's own table and one line for the small ones a call
// builds for itself.

const test = require('node:test');
const assert = require('node:assert/strict');

const { foldStringTables, foldPayloads } = require('../src/strings-table-fold');
const { parseLuau } = require('../src/luau-syntax');

function chunk(lines) {
  return lines.join('\n');
}

const small = chunk([
  'return (function(map, ...)',
  '\tlocal function get(value)',
  '\t\treturn map[value + -100]',
  '\tend',
  '',
  '\tprint(get(150))',
  '\tlocal title = get(250)',
  '\tprint((function(map)',
  '\t\tlocal function get(value)',
  '\t\t\treturn map[value - -5]',
  '\t\tend',
  '\t\treturn get(3)',
  '\tend)({[8] = "inner"}))',
  '\treturn title',
  'end)({',
  '\t[50] = "hello",',
  '\t[150] = "world",',
  '}, ...)',
]);

test('every read of the table becomes the value the table holds', () => {
  const result = foldStringTables(small);
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.calls, 3);
  assert.match(result.source, /print\("hello"\)/);
  assert.match(result.source, /local title = "world"/);
  // The getter a call declares reads that call's own table, not the chunk's.
  assert.match(result.source, /return "inner"/);
  assert.doesNotMatch(result.source, /\bget\(/);
  // Nothing reads the chunk's table any more, so it is not shipped.
  assert.doesNotMatch(result.source, /\[50\] = "hello"/);
  assert.match(result.source, /end\)\(\)/);
  assert.equal(parseLuau(result.source).ok, true);
});

test('a key the table does not hold leaves the whole file as it was', () => {
  const incomplete = small.replace('[150] = "world",', '[999] = "world",');
  const result = foldStringTables(incomplete);
  assert.equal(result.changed, false);
  assert.equal(result.source, incomplete);
  assert.match(result.reason, /^key \d+ is not in the table$/);
});

test('a file without such a table is not touched', () => {
  const plain = 'local a = 1\nprint(a)\n';
  const result = foldStringTables(plain);
  assert.equal(result.changed, false);
  assert.equal(result.source, plain);
  assert.equal(result.reason, 'no index table');
  assert.equal(foldStringTables('').reason, 'empty source');
});

test('a body that reads the table directly keeps it', () => {
  const mixed = small.replace('\tprint(get(150))', '\tprint(get(150), map[50])');
  const result = foldStringTables(mixed);
  assert.equal(result.changed, true, result.reason);
  assert.match(result.source, /map\[50\]/);
  // The table it reads is still there, so the parameter it arrives in stays too.
  assert.match(result.source, /\[50\] = "hello"/);
  assert.equal(parseLuau(result.source).ok, true);
});

test('a getter written where it is used is folded from its own table', () => {
  const applied = chunk([
    'return (function(map, ...)',
    '\tlocal function get(value)',
    '\t\treturn map[value + -100]',
    '\tend',
    '',
    '\ttask.wait((function(amount)',
    '\t\treturn map[amount - -77]',
    '\tend)(0))',
    '\tprint(get(150))',
    'end)({',
    '\t[50] = "hello",',
    '\t[77] = 1,',
    '}, ...)',
  ]);
  const result = foldStringTables(applied);
  assert.equal(result.changed, true, result.reason);
  assert.match(result.source, /task\.wait\(1\)/);
  assert.match(result.source, /print\("hello"\)/);
  assert.doesNotMatch(result.source, /\bmap\[/);
  assert.equal(parseLuau(result.source).ok, true);
});

test('the two halves of a payload string are enough to fold it', () => {
  // The chunk's own reader: base64 both halves, then XOR them together.
  const payload = (value) => {
    const bytes = Buffer.from(value, 'latin1');
    const key = Buffer.from('ke', 'latin1');
    const left = Buffer.alloc(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) left[i] = bytes[i] ^ key[i % key.length];
    return chunk([
      '(function(list, list2)',
      '\tlocal text = ""',
      '\tfor i = 0, #list - 1 do',
      '\t\ttext = text .. char(bxor(byte(list, i + 1), byte(list2, i % #list2 + 1)))',
      '\tend',
      '\treturn text',
      `end)(format("${left.toString('base64')}"), format("${key.toString('base64')}"))`,
    ]);
  };

  const text = foldPayloads(payload('print("hello")'));
  assert.equal(text.payloads, 1);
  assert.equal(text.folded, JSON.stringify('print("hello")'));

  // A pair that does not come out as text is left as it was written.
  const control = foldPayloads(payload('\u0001\u0002'));
  assert.equal(control.payloads, 0);
  assert.match(control.folded, /^\(function\(list, list2\)/);
});
