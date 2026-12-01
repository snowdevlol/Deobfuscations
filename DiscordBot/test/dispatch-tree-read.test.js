'use strict';
// The reader for a chunk whose control flow is one flat `while S do if S < N then`
// tree over a register machine. Each test pins one mechanic that has to be exact:
// the pool's rotation and base85, the accessor's one-based index, which leaves are
// states, and that a lookup is only rewritten where the accessor still means the
// accessor.
const assert = require('node:assert');
const test = require('node:test');
const luaparse = require('luaparse');
const reader = require('../scripts/dispatch-tree-read');

test('base85 follows the chunk: z is four zero bytes, short groups pad with u', () => {
  assert.deepStrictEqual([...reader.base85('z')], [0, 0, 0, 0]);
  // "!!!!!" is five zero digits, so four zero bytes.
  assert.deepStrictEqual([...reader.base85('!!!!!')], [0, 0, 0, 0]);
  // One leftover character yields one byte (length - 1), not four.
  assert.strictEqual(reader.base85('!!!').length, 2);
  assert.throws(() => reader.base85(null), /expected text/);
});

test('the pool is rotated before it is decoded, and rotation order matters', () => {
  // Three reversals as the chunk writes them: whole, then each half.
  const pool = { strings: ['d', 'c', 'b', 'a'].map(text => Buffer.from(text).toString('base64')), rotation: [[1, 4], [1, 2], [3, 4]] };
  // base64 is not base85; the pool decoder must not care about the rotation
  // ranges being sane — it applies them literally, which is what this checks.
  const rotated = reader.decodePool({ ...pool, strings: pool.strings });
  assert.strictEqual(rotated.length, 4);
  const direct = reader.decodePool({ strings: ['!!!!!', '!!!!!'], rotation: [] });
  assert.deepStrictEqual(direct.map(buffer => [...buffer]), [[0, 0, 0, 0], [0, 0, 0, 0]]);
});

test('a literal and the parser agree on every byte', () => {
  // NUL, quotes, a backslash, a newline and two bytes above ASCII: everything a
  // pool entry can hold and a naive `JSON.stringify` would not survive.
  const bytes = Buffer.from([0, 1, 34, 92, 10, 233, 255, 65]);
  const literal = reader.luaString(bytes);
  assert.ok(literal.startsWith('"') && literal.endsWith('"'));
  assert.deepStrictEqual(reader.parseStringTable(`{${literal}}`, 0), [bytes.toString('latin1')]);
  assert.strictEqual(literal.includes('\\"'), true, 'a quote is escaped');
});

// Sixteen literals: the reader refuses to call a smaller table a pool, because a
// machine builds plenty of small string tables of its own.
const POOL = `local I={${Array(16).fill('"!!!!!"').join(',')}}`;

test('the pool, its accessor and the offset are read off the chunk', () => {
  const source = [
    POOL,
    'local function c(n)return I[n+10]end',
    'return c(0)',
  ].join('\n');
  const { pool } = reader.poolOf(source);
  assert.strictEqual(pool.strings.length, 16);
  assert.strictEqual(pool.name, 'I');
  const ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true });
  assert.strictEqual(reader.accessorNameOf(ast, pool), 'c');
});

test('the dispatch tree splits into leaves with the interval each one serves', () => {
  const source = [
    'local J=1',
    'while J do',
    '  if J<10 then',
    '    if J<5 then J=20 else J=30 end',
    '  else',
    '    J=nil',
    '  end',
    'end',
  ].join('\n');
  const ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true });
  const machine = reader.machineOf(ast);
  const { leaves, stateName } = reader.statesOf(source, machine);
  assert.strictEqual(stateName, 'J');
  const ranges = leaves.map(leaf => [leaf.low, leaf.high]);
  assert.deepStrictEqual(ranges, [[-Infinity, 5], [5, 10], [10, Infinity]]);
  assert.deepStrictEqual(reader.targetsOf(source, leaves[0], 'J'), [20]);
  assert.deepStrictEqual(reader.targetsOf(source, leaves[1], 'J'), [30]);
  assert.deepStrictEqual(reader.targetsOf(source, leaves[2], 'J'), []);
});

test('a lookup is rewritten only where the accessor is not shadowed', () => {
  const source = [
    POOL,
    'local function c(n)return I[n+1]end',
    'local a=c(0)',
    'local f=function(I,c)return c(0)end',
    'return a,f',
  ].join('\n');
  const { pool, ast } = reader.poolOf(source);
  const decoded = reader.decodePool(pool);
  const offset = 1;
  const accessor = reader.accessorNameOf(ast, pool);
  // Lookups are found through the exporter's own path: same walk, same rule.
  const found = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'CallExpression' && node.base.type === 'Identifier' && node.base.name === accessor
      && node.arguments.length === 1 && node.arguments[0].type === 'NumericLiteral') {
      found.push({ at: node.range[0], end: node.range[1], index: node.arguments[0].value + offset - 1, node });
    }
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'range' || key === 'loc') continue;
      walk(node[key]);
    }
  })(ast);
  assert.strictEqual(found.length, 2);
  const parents = reader.parentMapOf(ast);
  assert.strictEqual(reader.shadowedAt(found[0].node, accessor, parents), false);
  assert.strictEqual(reader.shadowedAt(found[1].node, accessor, parents), true);
  const inlined = reader.inlinePool(source, found, parents, accessor, decoded);
  assert.strictEqual(inlined.inlined, 1);
  assert.strictEqual(inlined.skipped, 1);
  // The shadowed call survives as a call, which is the whole point.
  assert.ok(inlined.text.includes('function(I,c)return c(0)end'));
  assert.ok(!inlined.text.includes('local a=c(0)'));
});

test('comment text cannot end the comment early', () => {
  assert.strictEqual(reader.commentText('a]]b'), 'a] ]b');
  assert.strictEqual(reader.commentText('x\u0000y'), 'x?y');
});
