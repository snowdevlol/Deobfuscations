import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {sameFormatTree} from '../src/roundtrip.js';

test('roundtrip structural guard detects dropped and reordered operations', () => {
  const tree=source=>parse(source).ast;
  assert.equal(sameFormatTree(tree('return - -x'),tree('return')),false);
  assert.equal(sameFormatTree(tree('f();g()'),tree('g();f()')),false);
  assert.equal(sameFormatTree(tree('return f(x)'),tree('return f(x)')),true);
});
test('roundtrip structural guard treats call sugar as normal calls', () => {
  const tree=source=>parse(source).ast;
  assert.equal(sameFormatTree(tree('return f "x"'),tree('return f("x")')),true);
  assert.equal(sameFormatTree(tree('return f {x=1}'),tree('return f({x=1})')),true);
});
test('roundtrip structural guard accepts generated negative numeric literal', () => {
  const before=parse('return 1').ast;
  before.body[0].arguments[0]={type:'NumericLiteral',value:-1,raw:'-1'};
  assert.equal(sameFormatTree(before,parse('return -1').ast),true);
});
test('roundtrip structural guard notices local and global binding changes', () => {
  const before=parse('local x=1\nreturn x').ast;
  const after=parse('local x=1\nreturn x').ast;
  after.body[1].arguments[0].isLocal=false;
  assert.equal(sameFormatTree(before,after),false);
});
