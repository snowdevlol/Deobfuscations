import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {exprs} from '../src/exprs.js';
test('keep expressions unchanged when purity or use count is unproven', () => {
  const ir=parse('local x = f()\nreturn x');
  assert.equal(exprs(ir),0);
  assert.equal(ir.ast.body.length,2);
});
