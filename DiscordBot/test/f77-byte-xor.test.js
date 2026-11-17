'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const luaparse = require('luaparse');
const { isByteXorFunction } = require('../src/f77-byte-xor');
const { foldPureStringCalls } = require('../src/f77-pure-strings');
const { renameRegistersSemantically } = require('../src/semantic-renamer');

const helper = `local function L0_1(A0_2, A1_2)
  local value, place = 0, 1
  while A0_2 > 0 or A1_2 > 0 do
    local x, y = A0_2 % 2, A1_2 % 2
    if x ~= y then value = value + place end
    A0_2, A1_2, place = (A0_2 - x) / 2, (A1_2 - y) / 2, place * 2
  end
  return value
end
`;
const fixedHelper = helper.replace('while A0_2 > 0 or A1_2 > 0 do', 'for bitIndex = 1, 8 do');
// Trusted synthetic register-style variant, including unequal input lengths.
const registerHelper = `local function L0_1(A0_2, A1_2)
  local weight, result, x, y, leftStep, rightStep
  weight = 1
  result = 0
  while 0 < A0_2 and 0 < A1_2 do
    x = A0_2 % 2
    y = A1_2 % 2
    if x ~= y then result = result + weight end
    leftStep = A0_2 - x
    leftStep = leftStep / 2
    rightStep = A1_2 - y
    rightStep = rightStep / 2
    weight = weight * 2
    A1_2 = rightStep
    A0_2 = leftStep
  end
  if A1_2 > A0_2 then A0_2 = A1_2 end
  while 0 < A0_2 do
    x = A0_2 % 2
    if 0 < x then result = result + weight end
    y = A0_2 - x
    y = y / 2
    weight = weight * 2
    A0_2 = y
  end
  return result
end
`;
const firstFunction = source => luaparse.parse(source, { luaVersion: '5.1' }).body[0];

test('recognizes only the proven arithmetic byte-XOR algorithms', () => {
  assert.equal(isByteXorFunction(firstFunction(helper)), true);
  assert.equal(isByteXorFunction(firstFunction(fixedHelper)), true);
  assert.equal(isByteXorFunction(firstFunction(registerHelper)), true);
  for (const source of [
    helper.replace('x ~= y', 'x == y'),
    helper.replace('value + place', 'value - place'),
    helper.replace('place * 2', 'place * 3'),
    helper.replace('or A1_2 > 0', 'and A1_2 > 0'),
    helper.replace('return value', 'print(value) return value'),
    helper.replace('local x, y', 'local value, y'),
    fixedHelper.replace('= 1, 8', '= 1, 7'),
    registerHelper.replace('if A1_2 > A0_2', 'if A1_2 < A0_2'),
    registerHelper.replace('if 0 < x', 'if 0 > x'),
    registerHelper.replace('weight = weight * 2', 'weight = weight * 4'),
  ]) assert.equal(isByteXorFunction(firstFunction(source)), false, source);
  const named = renameRegistersSemantically(helper + 'return L0_1\n', { f77: true });
  assert.match(named, /local function xorForBytes\(leftOperand, rightOperand\)/);
  const registerNames = registerHelper.replace(/\bweight\b/g, 'L1_2').replace(/\bresult\b/g, 'L2_2')
    .replace(/\bx\b/g, 'L3_2').replace(/\by\b/g, 'L4_2')
    .replace(/\bleftStep\b/g, 'L5_2').replace(/\brightStep\b/g, 'L6_2');
  const namedRegisters = renameRegistersSemantically(registerNames + 'return L0_1\n', { f77: true });
  assert.match(namedRegisters, /xorForBytes/);
  assert.match(namedRegisters, /leftRemainder/);
  assert.match(namedRegisters, /leftReduction/);
  assert.match(namedRegisters, /rightReduction/);
});

const escapeByte = n => '\\' + String(n).padStart(3, '0');
const chars = Array.from({ length: 256 }, (_, i) => `[${i}]="${escapeByte(i)}"`).join(',');
const encrypted = Array.from({ length: 256 }, (_, i) => i ^ 165).join(',');
const binaryFixture = helper + `local function decode(key, input)
  local chars = {${chars}}
  local result = ""
  for i = 1, #input do
    result = result .. chars[L0_1(input[i], key)]
  end
  return result
end
local decoded = decode(165, {${encrypted}})
local sum = 0
for i=1,#decoded do sum = sum + string.byte(decoded, i) end
print(#decoded, sum, string.byte(decoded,1), string.byte(decoded,256))
`;

test('folds all binary byte values, including NUL and FF, using a proven XOR helper', () => {
  for (const implementation of [helper, fixedHelper, registerHelper]) {
    const result = foldPureStringCalls(binaryFixture.replace(helper, implementation));
    assert.equal(result.count, 1);
    const ast = luaparse.parse(result.source, { luaVersion: '5.1', encodingMode: 'pseudo-latin1' });
    const decoded = ast.body.find(n => n.type === 'LocalStatement' && n.variables[0]?.name === 'decoded');
    assert.equal(decoded.init[0].type, 'StringLiteral');
    assert.deepEqual([...decoded.init[0].value].map(c => c.charCodeAt(0)), Array.from({ length: 256 }, (_, i) => i));
  }
});

test('does not apply the byte-only shortcut to an out-of-range value', () => {
  const suffix = `local function decode()
  local values = {[0]="low", [256]="high"}
  return values[L0_1(256, 0)]
end
local result = decode()
return result
`;
  assert.match(foldPureStringCalls(helper + suffix).source, /local result = "high"/);
  assert.match(foldPureStringCalls(fixedHelper + suffix).source, /local result = "low"/);
});

test('trusted XOR proof and binary output match on Lua 5.1, Lua 5.2, and Luau', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-byte-xor-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'before.lua'), output = path.join(dir, 'after.lua'), exhaustive = path.join(dir, 'exhaustive.lua');
  fs.writeFileSync(original, binaryFixture); fs.writeFileSync(output, foldPureStringCalls(binaryFixture).source);
  // Independent mathematical reference over the entire 256 x 256 byte domain.
  const exhaustiveBody = `local count = 0
for a = 0, 255 do for b = 0, 255 do
  local expected = 0
  for i = 0, 7 do
    local place = 2^i
    local abit = math.floor(a / place) % 2
    local bbit = math.floor(b / place) % 2
    expected = expected + ((abit + bbit) % 2) * place
  end
  if L0_1(a, b) ~= expected then error("xor mismatch") end
  count = count + 1
end end
print(count)
`;
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 30000 });
    const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 30000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.equal(a.stdout, b.stdout);
    assert.match(a.stdout, /^256\s+32640\s+0\s+255\s*$/);
    for (const implementation of [helper, fixedHelper, registerHelper]) {
      fs.writeFileSync(exhaustive, implementation + exhaustiveBody);
      const proof = spawnSync(exe, [exhaustive], { encoding: 'utf8', timeout: 30000 });
      assert.equal(proof.status, 0, proof.stderr); assert.equal(proof.stdout.trim(), '65536');
    }
  }
});
