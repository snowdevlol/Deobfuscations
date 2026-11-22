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
test('repeated generated parameters in sibling callbacks get collision-safe positional names', () => {
  const ir=parse('local arg1 = 1\nlocal function a(A0_2) return A0_2 end\nlocal function b(A0_2) return A0_2 end');
  assert.equal(names(ir),2);
  const [a,b]=ir.ast.body.slice(1);
  assert.equal(a.parameters[0].name,'arg2'); assert.equal(a.body[0].arguments[0].name,'arg2');
  assert.equal(b.parameters[0].name,'arg3'); assert.equal(b.body[0].arguments[0].name,'arg3');
});
test('do not rename duplicated parameters when a nested closure or shadowing makes binding ambiguous', () => {
  const ir=parse('local function a(A0_2) local function inner() return A0_2 end return inner end\nlocal function b(A0_2) do local A0_2=1 print(A0_2) end return A0_2 end');
  assert.equal(names(ir),0);
});
test('infer a callback parameter label from its sole property assignment', () => {
  const ir=parse('local function a(A0_2) object.WalkSpeed=A0_2 end\nlocal function b(A0_2) object.JumpPower=A0_2 end');
  assert.equal(names(ir),2);
  assert.equal(ir.ast.body[0].parameters[0].name,'walkSpeed');
  assert.equal(ir.ast.body[0].body[0].init[0].name,'walkSpeed');
  assert.equal(ir.ast.body[1].parameters[0].name,'jumpPower');
});
test('do not infer a property name when parameter has other reads', () => {
  const ir=parse('local function a(A0_2) object.WalkSpeed=A0_2 print(A0_2) end\nlocal function b(A0_2) return A0_2 end');
  assert.equal(names(ir),2);
  assert.equal(ir.ast.body[0].parameters[0].name,'arg1');
});
test('name a unique generated callback parameter from its property assignment', () => {
  const ir=parse('local function cb(A0_2) object.WalkSpeed=A0_2 end');
  assert.equal(names(ir),1);
  assert.equal(ir.ast.body[0].parameters[0].name,'walkSpeed');
  assert.equal(ir.ast.body[0].body[0].init[0].name,'walkSpeed');
});
test('derive readable child names only from explicit string and property names', () => {
  const ir=parse('local L0_1=player.Character\nlocal L1_1=L0_1:WaitForChild("Humanoid")\nlocal L2_1=L0_1:FindFirstChild(name)\nreturn L0_1,L1_1,L2_1');
  assert.equal(names(ir),3);
  assert.deepEqual(ir.ast.body.slice(0,3).map(s=>s.variables[0].name),['character','humanoid','v1']);
});
