import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {normalize} from '../src/normalize.js';
test('remove local-only self assignments, but not global or indexed writes', () => {
  const ir=parse('local x\nx=x\ny=y\nt.a=t.a\n');
  assert.equal(normalize(ir),1);
  assert.equal(ir.ast.body.length,3);
});
test('do not delete multi-assignment or nested reads', () => {
  const ir=parse('local x,y\nx,y=x,y\nx=x+0');
  assert.equal(normalize(ir),0);
});
