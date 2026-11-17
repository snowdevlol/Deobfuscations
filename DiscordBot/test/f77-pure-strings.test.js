'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { foldPureStringCalls } = require('../src/f77-pure-strings');

// A self-contained, deliberately simple bytewise XOR decoder using no globals
// or upvalues. These inputs are trusted test fixtures, not submitted scripts.
const helper = `local function decode(key, encrypted)
  local alphabet = {[65] = "A", [66] = "B", [67] = "C", [0] = "\\000", [255] = "\\255"}
  local result = ""
  for i = 1, #encrypted do
    local a, b, value, place = encrypted[i], key, 0, 1
    for bit = 1, 8 do
      local x, y = a % 2, b % 2
      if x ~= y then value = value + place end
      a, b, place = (a - x) / 2, (b - y) / 2, place * 2
    end
    result = result .. alphabet[value]
  end
  return result
end
`;
const fixture = helper + `local first = decode(13, {76, 79, 78})
local second = decode(99, {34, 33, 32})
local binary = decode(17, {17, 238})
print(first, second, #binary, binary == "\\000\\255")
`;

test('statically folds proven pure custom XOR with changing keys and byte literals', () => {
  const result = foldPureStringCalls(fixture);
  assert.equal(result.count, 3);
  assert.match(result.source, /local first = "ABC"/);
  assert.match(result.source, /local second = "ABC"/);
  assert.match(result.source, /local binary = "\\000\\255"/);
});

test('folds register-style aliases without deleting argument assignments', () => {
  const source = 'local decode, f, key, data\n' + helper.replace('local function decode', 'function decode')
    + 'f = decode\nkey = 13\ndata = {76, 79, 78}\nf = f(key, data)\nprint(f, key, data[1])\n';
  const result = foldPureStringCalls(source);
  assert.equal(result.count, 1);
  assert.match(result.source, /f = decode\nkey = 13\ndata = \{76, 79, 78\}\nf = "ABC"/);
});

const whileDecoder = `local function decode(key, encrypted)
  local chars = {}
  chars[65] = "A"
  chars[66] = "B"
  chars[67] = "C"
  local result = ""
  for i = 1, #encrypted do
    local a, b, value, place = encrypted[i], key, 0, 1
    while a > 0 or b > 0 do
      local x, y = a % 2, b % 2
      if x ~= y then value = value + place end
      a, b, place = (a - x) / 2, (b - y) / 2, place * 2
    end
    result = result .. chars[value]
  end
  return result
end
`;
const computedFixture = whileDecoder + `local seed = 10
local key = seed + 3
local encrypted = {76, 79, 78}
local text = decode(key, encrypted)
local second = decode(2 * 5 + 3, {76, 79, 78})
print(text, second, key, encrypted[1])
`;

test('folds bounded while-based decoders, local lookup writes, and proven changing keys', () => {
  const result = foldPureStringCalls(computedFixture);
  assert.equal(result.count, 2);
  assert.match(result.source, /local text = "ABC"/);
  assert.match(result.source, /local second = "ABC"/);
  assert.match(result.source, /local key = seed \+ 3/);
  assert.match(result.source, /local encrypted = \{76, 79, 78\}/);
});

test('never folds caller table mutations, mutable keys, effectful operations or invalid byte calculations', () => {
  for (const source of [
    'local function d(t) t[1]="B" return "A" end\nlocal t={1}\nlocal x=d(t)',
    'local function d(t) local a=t a[1]="B" return "A" end\nlocal x=d({1})',
    'local function d(k) return "A" end\nlocal k=1\nchange()\nlocal x=d(k)',
    'local function d(k) return "A" end\nlocal k=1\nlocal k=change()\nlocal x=d(k)',
    'local function d(k) return "A" end\nlocal k=1\nlocal unrelated=change()\nlocal x=d(k)',
    'local function d(k) local t={} t[k]=1 return "A" end\nlocal x=d(nil)',
    'local function d(k) local t={} t[k]=1 return "A" end\nlocal x=d(1/0)',
  ]) {
    const result = foldPureStringCalls(source);
    assert.equal(result.count, 0, source);
    assert.equal(result.source, source, source);
  }
});

test('does not fold global functions, effects, captured values, aliases, writes, nonliteral args or unsupported code', () => {
  for (const source of [
    'local function d(a) print(a) return "wrong" end\nlocal x=d(1)',
    'local outside="A"\nlocal function d(a) return outside end\nlocal x=d(1)',
    'local function d(a) if a==0 then print(1) end return "A" end\nlocal x=d(1)',
    'local function d(a) return "A" end\nd=function() return "B" end\nlocal x=d(1)',
    'local function d(a) return "A" end\nlocal alias=d\nlocal x=d(1)',
    'local function d(a) return "A" end\nlocal v=unknown()\nlocal x=d(v)',
    'local function d(a) return "A" end\nlocal t={}\nt[print(1)] = d(1)',
    'local function d(a) return "é" end\nlocal x=d(1)',
    'local function d(a) return "\\z A" end\nlocal x=d(1)',
    'local function d(a) return "\\x41" end\nlocal x=d(1)',
    'local function d(a) return [=[A\r\nB]=] end\nlocal x=d(1)',
    'local function d(a) local t={[1]="A",[1]="B"} return t[1] end\nlocal x=d(1)',
    'local function d(a) while true do end return "A" end\nlocal x=d(1)',
    'local function d(a) return "A" end\nlocal function other() local d=function() end end\nlocal x=d(1)',
  ]) {
    const result = foldPureStringCalls(source);
    assert.equal(result.count, 0, source);
    assert.equal(result.source, source, source);
  }
});

test('does not fold failing decryptions or potentially sparse length operations', () => {
  for (const source of [
    'local function d(a) return "A" .. a end\nlocal x=d(1)',
    'local function d(a) local v={[1]="A",[3]="C"} local n=#v return v[n] end\nlocal x=d(1)',
    'local function d(a) for i=1,1000000000 do a=a+1 end return "A" end\nlocal x=d(1)',
  ]) assert.equal(foldPureStringCalls(source).count, 0, source);
});

test('trusted pure XOR fixture matches in Lua 5.1, Lua 5.2 and Luau', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-pure-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'original.lua'), output = path.join(dir, 'output.lua');
  fs.writeFileSync(original, fixture); fs.writeFileSync(output, foldPureStringCalls(fixture).source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
  const computed = foldPureStringCalls(computedFixture);
  assert.equal(computed.count, 2);
  fs.writeFileSync(original, computedFixture); fs.writeFileSync(output, computed.source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
  const registers = 'local decode, f, key, data\n' + helper.replace('local function decode', 'function decode')
    + 'f = decode\nkey = 13\ndata = {76, 79, 78}\nf = f(key, data)\nprint(f, key, data[1])\n';
  const result = foldPureStringCalls(registers);
  assert.equal(result.count, 1);
  fs.writeFileSync(original, registers); fs.writeFileSync(output, result.source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
});
