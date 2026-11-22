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
test('infer collision-safe semantic names for common initializers', () => {
  const ir=parse('local L0_1 = game:GetService("Players")\nlocal L1_1 = Instance.new("Part")\nlocal L2_1 = require(1)\nreturn L0_1, L1_1, L2_1');
  assert.equal(names(ir),3);
  assert.deepEqual(ir.ast.body.slice(0,3).map(s=>s.variables[0].name),['players','part','module']);
});
test('reassigned locals and collisions do not receive conflicting semantic names', () => {
  const ir=parse('local players = 1\nlocal L0_1 = game:GetService("Players")\nL0_1 = something\nreturn players,L0_1');
  assert.equal(names(ir),1); assert.notEqual(ir.ast.body[1].variables[0].name,'players');
});
test('never derive names from dynamic, nonliteral or shadowed service calls', () => {
  const ir=parse('local game = obj\nlocal L0_1 = game:GetService("Players")\nreturn L0_1');
  assert.equal(names(ir),1); assert.equal(ir.ast.body[1].variables[0].name,'v1');
});
