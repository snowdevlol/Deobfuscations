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
  assert.match(result, /function StringTransform\(sequence\)/);
  assert.match(result, /string\.sub/);
  assert.match(result, /string\.char/);
  assert.match(result, /print\(StringTransform\("abc"\)\)/);
});

// Synthetic fixture: distinct from the submitted script and safe to execute.
// Its cache is intentionally per-call and the same input uses two keys.
const roleFixture = `local Register1, Register2
Register1 = nil
Register2 = Register1 or Register2
if not Register1 then
  function Register2(Argument, Argument2)
    local Register8, Register9, Register10, Register11
    Register8 = 1
    Register9 = 0
    while 0 < Argument or 0 < Argument2 do
      Register10 = Argument % 2
      Register11 = Argument2 % 2
      if Register10 ~= Register11 then Register9 = Register9 + Register8 end
      Argument = (Argument - Register10) / 2
      Argument2 = (Argument2 - Register11) / 2
      Register8 = Register8 * 2
    end
    return Register9
  end
end
local function StringTransform(Argument3, Argument4, Argument5)
  local Data2, Register16, Register17, Register18, Register19, Data3
  Data2 = {}
  Register16 = Data2[Argument4]
  if Register16 then return Register16 end
  Register17 = ""
  Register18 = string
  Register18 = Register18.sub
  Register19 = string
  Register19 = Register19.char
  Data3 = {}
  for Index = 0, 255 do
    local Register23 = Register19(Index)
    Data3[Index] = Register23
    Data3[Register23] = Index
  end
  for Index2 = 1, #Argument4 do
    local Register24
    Register24 = Index2 - 1
    Register24 = Register24 % Argument5
    Register24 = Register24 + 1
    local a = Data3[Register18(Argument4, Index2, Index2)]
    local b = Data3[Register18(Argument3, Register24, Register24)]
    Register17 = Register17 .. Data3[Register2(a, b)]
  end
  Data2[Argument4] = Register17
  return Register17
end
print(StringTransform("\\001", "A", 1), StringTransform("\\002", "A", 1))
`;

test('infers bound roles from fallback, lookup and accumulator usage', () => {
  const result = rename(roleFixture);
  for (const name of ['bitwiseCombiner', 'leftOperand', 'rightOperand', 'leftRemainder', 'rightRemainder', 'bitWeight', 'bitResult',
    'callCache', 'cachedValue', 'textAccumulator', 'substringAccessor', 'characterAccessor',
    'bidirectionalLookup', 'wrappedIndex', 'sequence', 'modulus']) {
    assert.match(result, new RegExp(`\\b${name}\\b`), name);
  }
  assert.match(result, /local callCache[\s\S]*callCache = \{\}/);
  assert.doesNotMatch(result, /\b(?:Register16|Register17|Register18|Register19|Register24|Data2|Data3)\b/);
  assert.match(result, /StringTransform\("\\001", "A", 1\)/);
});

test('does not mislabel a remainder register that is reused for another value', () => {
  const source = roleFixture.replace('Register11 = Argument2 % 2', 'Register11 = Argument2 % 2\n      Register11 = 42');
  const result = rename(source);
  assert.match(result, /leftRemainder/);
  assert.doesNotMatch(result, /rightRemainder/);
});

test('does not label an arbitrary fallback value as a bitwise operation', () => {
  const source = roleFixture.replace('Register1 = nil', 'Register1 = opaque');
  assert.doesNotMatch(rename(source), /\bbitwiseCombiner\b/);
});

test('semantic role names avoid collisions and keep shadowed bindings distinct', () => {
  const collision = 'local callCache = 9\nlocal wrappedIndex = 8\n' + roleFixture;
  const result = rename(collision);
  assert.match(result, /local callCache = 9/);
  assert.match(result, /local callCache2, cachedValue/);
  assert.match(result, /local wrappedIndex2/);
  const shadow = `local function f(Argument1)
    local Data2, Register16
    Data2 = {}
    Register16 = Data2[Argument1]
    local function inner(Register16) return Register16 end
    Data2[Argument1] = Argument1
    return Register16, inner(false)
  end
  return f("x")
`;
  const named = rename(shadow);
  assert.match(named, /return cachedValue, inner\(false\)/);
  assert.match(named, /function inner\((Argument\d*)\) return \1 end/);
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
  const renamedRoles = rename(roleFixture);
  fs.writeFileSync(before, roleFixture); fs.writeFileSync(after, renamedRoles);
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(runtime, [before], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(runtime, [after], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.match(a.stdout, /^@\s+C\s*$/);
    assert.equal(b.stdout, a.stdout, runtime);
  }
  // Moving this synthetically constructed cache outside the decoder changes
  // the second result because the cache key omits the changing XOR key.
  const sharedCache = roleFixture.replace('local function StringTransform', 'local syntheticCache = {}\nlocal function StringTransform')
    .replace('Data2 = {}', 'Data2 = syntheticCache');
  fs.writeFileSync(after, sharedCache);
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const shared = spawnSync(runtime, [after], { encoding: 'utf8', timeout: 5000 });
    assert.equal(shared.status, 0, shared.stderr);
    assert.match(shared.stdout, /^@\s+@\s*$/);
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
