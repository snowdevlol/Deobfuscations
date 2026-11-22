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
