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
  assert.match(output, /print\(v1\[1\]\)/);
  assert.match(output, /return v2\[8\]/);
  assert.doesNotMatch(output, /L0_1\[|L1_1\[/);
  assert.doesNotThrow(() => luaparse.parse(output, {luaVersion: '5.2'}));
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
  assert.match(output, /local tableValue, v2/);
  assert.match(output, /v2 = "keep"/);
  assert.match(output, /tableValue\[8\] = v2/);
});
