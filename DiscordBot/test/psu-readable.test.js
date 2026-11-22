'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const luaparse = require('luaparse');
const {removeLocalSelfCopies, improvePsuReadability} = require('../src/psu-readable');
const {renameRegistersSemantically} = require('../src/semantic-renamer');

// Synthetic fixtures only: parse/transform as strings, never execute Lua.
test('remove generated local self-copies without erasing globals, table writes or comments', () => {
  const source = `local L0_1 = 1
L0_1 = L0_1
L0_1 = -- keep this comment
  L0_1
L8_1 = L8_1
object.value = object.value
local text = "L0_1 = L0_1"
local function test(A0_2)
  A0_2 = A0_2
  return A0_2
end
`;
  const output = removeLocalSelfCopies(source);
  assert.doesNotMatch(output, /^L0_1 = L0_1$/m);
  assert.match(output, /L0_1 = -- keep this comment\n  L0_1/);
  assert.match(output, /L8_1 = L8_1/); // globals can have metatable effects
  assert.match(output, /object\.value = object\.value/);
  assert.match(output, /"L0_1 = L0_1"/);
  assert.doesNotMatch(output, /A0_2 = A0_2/);
  assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
});

test('many self-copies are removed before method reconstruction and semantic names', () => {
  const source = 'local L0_1, L1_1, L2_1, L3_1\n' + 'L0_1 = L0_1\n'.repeat(200) + `L0_1 = game
L1_1 = L0_1
L0_1 = L0_1.GetService
L2_1 = "Players"
L0_1 = L0_1(L1_1, L2_1)
L3_1 = L0_1.LocalPlayer
local function L4_1(A0_2)
  A0_2 = A0_2
  local L1_2 = A0_2.Character
  return L1_2
end
for L5_1 = 1, 3 do print(L5_1) end
return L3_1, L4_1
`;
  const output = improvePsuReadability(source);
  assert.match(output, /Players = game:GetService\("Players"\)/);
  assert.match(output, /LocalPlayer = Players\.LocalPlayer/);
  assert.match(output, /function Callback\(Argument\)/);
  assert.match(output, /for Index = 1, 3/);
  assert.doesNotMatch(output, /\b[LA]\d+_\d+\b/);
  assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
});

test('semantic labels keep captured bindings, shadowed locals and property-derived parameter labels separate', () => {
  const source = `local L0_1 = 7
local function L1_1(A0_2)
 local L0_1 = getObject()
 L0_1.WalkSpeed = A0_2
 return L0_1, A0_2
end
return L0_1, L1_1`;
  const output = renameRegistersSemantically(source, {psu:true});
  assert.match(output, /function Callback\(WalkSpeedValue\)/);
  assert.match(output, /\.WalkSpeed = WalkSpeedValue/);
  assert.match(output, /return Variable1, Callback/);
  assert.doesNotMatch(output, /\b[LA]\d+_\d+\b/);
  assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
});

test('call cleanup retains method and function registers read later or captured by a closure', () => {
  const cases = [
    'local L0_1, L1_1\nL0_1 = get()\nL1_1 = L0_1.foo\nL1_1(L0_1)\nreturn L1_1\n',
    'local L0_1\nL0_1 = maker()\nL0_1()\nreturn L0_1\n',
    'local L0_1, L1_1\nL0_1 = get()\nlocal function f() return L1_1 end\nL1_1 = L0_1.foo\nL1_1(L0_1)\nreturn f\n',
    'local L0_1, L1_1\nL0_1 = get()\nL1_1 = L0_1.foo\nL1_1(L0_1)\ntableValue[L1_1] = true\n',
    'local L0_1, L1_1\nL0_1 = get()\nlocal function f() L1_1 = false end\nL1_1 = L0_1.foo\nL1_1(L0_1)\nreturn f\n',
  ];
  for (const source of cases) {
    const output = improvePsuReadability(source);
    assert.match(output, /(?:Variable\d+|Result)\s*=\s*(?:Result\.foo|maker\(\))/);
    assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
  }
});

test('never removes other statements or comments sharing the same line', () => {
  const source = 'local L0_1\nL0_1 = 3; print(L0_1) -- keep\n';
  const output = improvePsuReadability(source);
  assert.match(output, /print\(3\) -- keep/);
  assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
});

test('unknown call arguments and values are not fabricated', () => {
  const source = 'local L0_1, L1_1\nL0_1 = game\nL0_1 = L0_1.HttpGet\nreturn L0_1(L1_1)\n';
  const output = improvePsuReadability(source);
  assert.match(output, /HttpGet/);
  assert.doesNotMatch(output, /https?:\/\/|"RunService"/);
  assert.doesNotThrow(() => luaparse.parse(output,{luaVersion:'5.1'}));
});
