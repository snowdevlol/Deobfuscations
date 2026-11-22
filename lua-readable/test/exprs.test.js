import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {exprs} from '../src/exprs.js';
test('keep expressions unchanged when purity or use count is unproven', () => {
  const ir=parse('local x = f()\nreturn x');
  assert.equal(exprs(ir),0);
  assert.equal(ir.ast.body.length,2);
});
test('inline an adjacent, single-use generated local literal', () => {
  const ir=parse('local L0_1 = "hello"\nprint(L0_1)');
  assert.equal(exprs(ir),1);
  assert.equal(ir.ast.body.length,1);
  assert.equal(ir.ast.body[0].expression.arguments[0].raw,'"hello"');
});
test('do not inline when read twice, captured, overwritten, or separated by a call', () => {
  for(const source of [
    'local L0_1=1\nprint(L0_1,L0_1)',
    'local L0_1=1\nlocal function f() return L0_1 end\nreturn f',
    'local L0_1=1\nL0_1=2\nreturn L0_1',
    'local L0_1=1\nside_effect()\nreturn L0_1',
  ]) {const ir=parse(source); assert.equal(exprs(ir),0);}
});
test('do not inline into a callee or index base where syntax may change', () => {
  const ir=parse('local L0_1 = 1\nreturn L0_1()');
  assert.equal(exprs(ir),0);
});
test('inlined literal does not keep identifier-only fields', () => {
  const ir=parse('local L0_1 = "hello"\nprint(L0_1)');
  assert.equal(exprs(ir),1);
  const literal=ir.ast.body[0].expression.arguments[0];
  assert.equal(literal.type,'StringLiteral');
  assert.equal(Object.hasOwn(literal,'name'),false);
  assert.equal(Object.hasOwn(literal,'isLocal'),false);
});
