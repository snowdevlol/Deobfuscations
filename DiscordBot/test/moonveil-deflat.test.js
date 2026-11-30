'use strict';

// The structuring pass turns a dispatch back into the code it was compiled
// from. What it may not do is guess: every shape below is one it has to prove
// from the graph, and a graph it cannot read has to come back untouched.

const test = require('node:test');
const assert = require('node:assert/strict');

const { deflatten, dispatchOf } = require('../src/moonveil-v2/deflat');
const { luauParser } = require('../src/moonveil-v2/v2');

const parses = source => {
  const tree = luauParser().parse(source);
  assert.equal(tree, null, `not a program:\n${source}`);
  return tree;
};

test('a straight chain comes back as straight code', () => {
  const source = [
    'local b = 1',
    'while true do',
    '  if b == 1 then',
    '    print("a")',
    '    b = 2',
    '  elseif b == 2 then',
    '    print("b")',
    '    b = 3',
    '  elseif b == 3 then',
    '    return',
    '  end',
    'end',
    '',
  ].join('\n');
  const { code, structured } = deflatten(source);
  assert.equal(structured, 1);
  assert.doesNotMatch(code, /b == \d/);
  assert.match(code, /print\("a"\)[\s\S]*print\("b"\)[\s\S]*return/);
});

test('a branch whose sides meet again becomes if/else', () => {
  const source = [
    'local b, n = 1, 4',
    'while true do',
    '  if b == 1 then',
    '    if n > 2 then',
    '      b = 2',
    '    else',
    '      b = 3',
    '    end',
    '  elseif b == 2 then',
    '    print("large")',
    '    b = 4',
    '  elseif b == 3 then',
    '    print("small")',
    '    b = 4',
    '  elseif b == 4 then',
    '    return',
    '  end',
    'end',
    '',
  ].join('\n');
  const { code, structured } = deflatten(source);
  assert.equal(structured, 1);
  assert.match(code, /if n > 2 then[\s\S]*print\("large"\)[\s\S]*else[\s\S]*print\("small"\)[\s\S]*end/);
  assert.doesNotMatch(code, /b == \d/);
});

test('a jump back to the testing state becomes a loop', () => {
  const source = [
    'local b, i = 1, 0',
    'while true do',
    '  if b == 1 then',
    '    i = i + 1',
    '    local c = i <= 3',
    '    if c then',
    '      b = 2',
    '    else',
    '      b = 3',
    '    end',
    '  elseif b == 2 then',
    '    print(i)',
    '    b = 1',
    '  elseif b == 3 then',
    '    return',
    '  end',
    'end',
    '',
  ].join('\n');
  const { code, structured } = deflatten(source);
  assert.equal(structured, 1);
  assert.match(code, /while c do[\s\S]*print\(i\)[\s\S]*end/);
  assert.doesNotMatch(code, /b == \d/);
});

test('a graph that does not add up is left exactly as it was', () => {
  // State 2 jumps into the middle of what state 1 already wrote, and nothing
  // says where the two of them are supposed to meet.
  const source = [
    'local b = 1',
    'while true do',
    '  if b == 1 then',
    '    print("a")',
    '    b = 2',
    '  elseif b == 2 then',
    '    print("b")',
    '    b = 9',
    '  end',
    'end',
    '',
  ].join('\n');
  const { code, structured } = deflatten(source);
  assert.equal(structured, 0);
  assert.equal(code, source);
});

test('a chain still written as intervals is not this pass\u2019s to read', () => {
  const source = [
    'local b = 1',
    'while true do',
    '  if b < 3 then',
    '    b = 5',
    '  elseif b < 9 then',
    '    return',
    '  end',
    'end',
    '',
  ].join('\n');
  assert.equal(dispatchOf(luauParser().parse(source).rootNode.namedChildren[1]), null);
  assert.equal(deflatten(source).structured, 0);
});
