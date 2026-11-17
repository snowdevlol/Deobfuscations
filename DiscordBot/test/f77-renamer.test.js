'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { renameRegistersSemantically } = require('../src/semantic-renamer');

const rename = source => renameRegistersSemantically(source, { f77: true });
const fixture = `local L0_1 = 10
local L1 = "outer"
local L_2 = {}
local function L3_1(A0_2)
  local L4_2 = A0_2 + L0_1
  local function recurse(L1)
    if L1 <= 0 then return L4_2 end
    return recurse(L1 - 1)
  end
  return recurse(2)
end
function L_2:read(A0_2)
  return self.value + A0_2 + L0_1
end
L_2.value = 7
for L5_1 = 1, 2 do L0_1 = L0_1 + L5_1 end
local L6_1 = 0
for L7_1, L8_1 in ipairs({3,4}) do L6_1 = L6_1 + L7_1 + L8_1 end
local L9_1 = {L1 = "L0_1"}
print(L3_1(5), L_2:read(2), L6_1, L1, L9_1.L1)
`;

test('renames local unluac registers, arguments and loop variables without changing keys or globals', () => {
  const result = rename(fixture);
  assert.notEqual(result, fixture);
  assert.doesNotMatch(result, /\b(?:L0_1|L3_1|L4_2|L5_1|L6_1|L7_1|L8_1|L_2|A0_2)\b(?!")/);
  assert.match(result, /\{L1 = "L0_1"\}/);
  assert.match(result, /\.L1/);
  assert.match(result, /function .*:read\(Argument/);
});

test('local function shadowing, recursion, collisions and separate goto labels remain bound', () => {
  const source = `local L1 = 10
local Variable1 = 4
local function f()
  local function L1(A0_2)
    if A0_2 == 0 then return Variable1 end
    return L1(A0_2 - 1)
  end
  return L1(2)
end
::L1::
if false then goto L1 end
print(L1, f())
`;
  const result = rename(source);
  assert.match(result, /::L1::/);
  assert.match(result, /goto L1/);
  assert.match(result, /local function FunctionValue\(Argument\)/);
  assert.match(result, /return FunctionValue\(Argument - 1\)/);
  assert.match(result, /local Number = 10/);
  assert.match(result, /return Number2/);
});

test('replaces prior generic names conservatively and does not type reused registers', () => {
  const source = `local Number = 99
local Variable1 = 5
local Variable2 = "hello"
local Variable3 = false
local Variable4 = 1
Variable4 = "changed"
local function Variable5(Argument2)
  return Variable1, Variable2, Variable3, Variable4, Argument2, Number
end
return Variable5
`;
  const result = rename(source);
  assert.match(result, /local Number2 = 5/);
  assert.match(result, /local Text = "hello"/);
  assert.match(result, /local Flag = false/);
  assert.match(result, /local Register\d+ = 1\nRegister\d+ = "changed"/);
  assert.doesNotMatch(result, /\bVariable\d+\b/);
  assert.match(result, /local function FunctionValue\(Argument\)/);
  assert.match(result, /Argument, Number/);
});

test('only uses a Roblox service name from a literal call, never guesses from comments', () => {
  const source = `local L1 = game:GetService("Players")
local L2 = opaque() -- possible Players
return L1, L2
`;
  const result = rename(source);
  assert.match(result, /local Players = game:GetService\("Players"\)/);
  assert.match(result, /local Result = opaque\(\) -- possible Players/);
});

test('gives a broad role to recognizable byte-string transformations without removing their calls', () => {
  const source = `local L0_1
function L0_1(A0_2)
  local L1_2 = string.sub
  local L2_2 = string.char
  local L3_2 = ""
  for L4_2 = 1, #A0_2 do L3_2 = L3_2 .. L1_2(A0_2, L4_2, L4_2) end
  return L3_2
end
print(L0_1("abc"))
`;
  const result = rename(source);
  assert.match(result, /function StringTransform\(Argument\)/);
  assert.match(result, /string\.sub/);
  assert.match(result, /string\.char/);
  assert.match(result, /print\(StringTransform\("abc"\)\)/);
});

test('renamed trusted fixtures preserve Lua and Luau behavior', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-rename-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = path.join(dir, 'before.lua'), after = path.join(dir, 'after.lua');
  fs.writeFileSync(before, fixture); fs.writeFileSync(after, rename(fixture));
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(runtime, [before], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(runtime, [after], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.equal(b.stdout, a.stdout, runtime);
  }
  const closures = `local Variable1 = { log = "" }
function Variable1:add(Argument2)
  self.log = self.log .. Argument2
  return nil, false, Argument2
end
local function Variable2(Argument3)
  local Variable3 = Argument3
  return function(Variable1) Variable3 = Variable3 + Variable1 return Variable3 end
end
local Variable4 = Variable2(2)
local Variable5, Variable6, Variable7 = Variable1:add("A")
print(Variable5 == nil, Variable6 == false, Variable7, Variable4(3), Variable4(4), Variable1.log)
`;
  fs.writeFileSync(before, closures); fs.writeFileSync(after, rename(closures));
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(runtime, [before], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(runtime, [after], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.equal(b.stdout, a.stdout, runtime);
  }
  const goto = 'local L1 = 1\n::L1::\nL1 = L1 + 1\nif L1 < 3 then goto L1 end\nprint(L1)\n';
  fs.writeFileSync(before, goto); fs.writeFileSync(after, rename(goto));
  const a = spawnSync(process.env.F77_LUA52, [before], { encoding: 'utf8', timeout: 5000 });
  const b = spawnSync(process.env.F77_LUA52, [after], { encoding: 'utf8', timeout: 5000 });
  assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr); assert.equal(b.stdout, a.stdout);
});
