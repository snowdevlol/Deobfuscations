import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {names} from '../src/names.js';
test('rename unambiguous generated locals without changing fields or globals', () => {
  const ir=parse('local L0_1 = 4\nprint(L0_1, t.L0_1)');
  assert.equal(names(ir),1);
  assert.equal(ir.ast.body[0].variables[0].name,'v1');
  assert.equal(ir.ast.body[1].expression.arguments[0].name,'v1');
  assert.equal(ir.ast.body[1].expression.arguments[1].identifier.name,'L0_1');
});
test('avoid collisions and ambiguous shadowing', () => {
  const ir=parse('local v1 = 1\nlocal L0_1 = v1\ndo local L0_1 = 4 print(L0_1) end\nreturn L0_1');
  assert.equal(names(ir),0);
});
