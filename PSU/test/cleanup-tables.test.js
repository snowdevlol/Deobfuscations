import {test} from 'node:test';
import assert from 'node:assert/strict';
import luaparse from 'luaparse';
import {cleanDecompiledSource} from '../src/emit/cleanup.js';

function tableBlock(name, values) {
  return [`${name} = {}`, ...values.map((value, index) => `${name}[${index + 1}] = ${JSON.stringify(value)}`)].join('\n');
}

test('collapses multiple sequential literal tables without index shifting', () => {
  const source = [
    'local L0_1, L1_1',
    tableBlock('L0_1', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']),
    'print(L0_1[1])',
    tableBlock('L1_1', [1, 2, 3, 4, 5, 6, 7, 8]),
    'return L1_1[8]',
  ].join('\n');
  const output = cleanDecompiledSource(source);
  assert.match(output, /\{ "a", "b", "c", "d", "e", "f", "g", "h" \}/);
  assert.match(output, /\{ 1, 2, 3, 4, 5, 6, 7, 8 \}/);
  assert.match(output, /print\(tableValue\[1\]\)/);
  assert.match(output, /return tableValue2\[8\]/);
  assert.doesNotMatch(output, /L0_1\[|L1_1\[/);
  assert.doesNotThrow(() => luaparse.parse(output, {luaVersion: '5.2'}));
});

test('compacts a used local tableValue and consecutive local-value stores', () => {
  const source = `local L0_1, firstValue, secondValue
firstValue = "alpha"
secondValue = "beta"
L0_1 = {}
L0_1 = L0_1
L0_1[1] = firstValue
L0_1[2] = secondValue
return table.concat(L0_1, ",")
`;
  const output = cleanDecompiledSource(source);
  assert.match(output, /tableValue = \{ firstValue, secondValue \}/);
  assert.doesNotMatch(output, /tableValue\[1\]|tableValue\[2\]|tableValue = \{\}/);
  assert.match(output, /table\.concat\(tableValue, ","\)/);
});

test('does not compact global tables or duplicate indexed writes', () => {
  const source = `items = {}
items[1] = "first"
items[1] = "last"
return items[1]
`;
  const output = cleanDecompiledSource(source);
  assert.match(output, /items = \{\}/);
  assert.match(output, /items\[1\] = "first"/);
  assert.match(output, /items\[1\] = "last"/);
});

test('does not remove a literal register assignment when it is read later', () => {
  const source = [
    'local L0_1, L1_1',
    'L0_1 = {}',
    'L1_1 = "keep"',
    'L0_1[1] = "a"',
    'L0_1[2] = "b"',
    'L0_1[3] = "c"',
    'L0_1[4] = "d"',
    'L0_1[5] = "e"',
    'L0_1[6] = "f"',
    'L0_1[7] = "g"',
    'L0_1[8] = L1_1',
    'return L0_1[8]',
  ].join('\n');
  const output = cleanDecompiledSource(source);
  assert.match(output, /tableValue = \{ "a", "b", "c", "d", "e", "f", "g", "keep" \}/);
  assert.doesNotMatch(output, /\bv2\s*=|tableValue\[8\]\s*=/);
  assert.match(output, /return tableValue\[8\]/);
});
