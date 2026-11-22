import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {format} from '../src/format.js';
test('pretty print simple structured Lua with 4 spaces', () => {
  assert.equal(format(parse('local x=1;if x then print(x) else print(2) end').ast), 'local x = 1\nif x then\n    print(x)\nelse\n    print(2)\nend\n');
});
test('parenthesize nested arithmetic conservatively', () => {
  assert.equal(format(parse('return (1+2)*3').ast),'return (1 + 2) * 3\n');
});
test('adjacent negations never become a Lua comment', () => {
  for (const source of ['return - -x','return -(-x)']) {
    const ir=parse(source);
    const output=format(ir.ast);
    assert.doesNotMatch(output,/return --/);
    const result=parse(output);
    assert.equal(result.ok,true);
    assert.equal(result.ast.body[0].arguments[0].operator,'-');
    assert.equal(result.ast.body[0].arguments[0].argument.operator,'-');
  }
});
test('prefix bases needing parentheses retain valid syntax', () => {
  for (const source of [
    'return (function() return 1 end)()',
    'return ({x=1}).x',
    'return ("abc"):sub(1)',
    'return ({}).missing',
  ]) {
    const ir=parse(source); assert.equal(ir.ok,true);
    const result=parse(format(ir.ast));
    assert.equal(result.ok,true);
    assert.equal(result.ast.body[0].arguments.length,1);
    assert.equal(result.ast.body[0].arguments[0].type,ir.ast.body[0].arguments[0].type);
  }
});
test('a parenthesized call statement cannot merge into the preceding statement', () => {
  for(const source of [
    'f();(function() end)()',
    'local x=f();(function() end)()',
    'a=f();(function() end)()',
  ]) {
    const ir=parse(source); assert.equal(ir.ast.body.length,2);
    const result=parse(format(ir.ast)); assert.equal(result.ok,true);
    assert.equal(result.ast.body.length,2);
    assert.equal(result.ast.body[1].type,'CallStatement');
  }
});
