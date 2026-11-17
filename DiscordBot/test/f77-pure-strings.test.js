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

test('removes only the adjacent generated hint after a successful replacement', () => {
  const hint = '-- Possible XOR plaintext (unverified; call unchanged): "ABC"';
  const source = helper + `${hint}\nlocal first = decode(13, {76, 79, 78})\nreturn first\n`;
  const result = foldPureStringCalls(source);
  assert.equal(result.count, 1);
  assert.match(result.source, /local first = "ABC"/);
  assert.doesNotMatch(result.source, /Possible XOR plaintext/);
  const failed = helper + `${hint}\nlocal first = decode(unknown, {76, 79, 78})\nreturn first\n`;
  assert.deepEqual(foldPureStringCalls(failed), { source: failed, count: 0 });
  const separated = helper + `${hint}\n\nlocal first = decode(13, {76, 79, 78})\nreturn first\n`;
  assert.match(foldPureStringCalls(separated).source, /Possible XOR plaintext/);
  const human = helper + '-- Possible XOR plaintext (unverified; call unchanged): not-json\nlocal first = decode(13, {76, 79, 78})\n';
  assert.match(foldPureStringCalls(human).source, /not-json/);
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

const deadAliasFixture = `local decode, f, key, data
function decode(a, b) return "done" end
f = decode
key = 7
data = "data"
-- Possible XOR plaintext (unverified; call unchanged): "guess"
f = f(key, data)
print(f, key, data)
`;
test('removes a proven overwritten local decoder alias without touching literal arguments', () => {
  const result = foldPureStringCalls(deadAliasFixture);
  assert.equal(result.count, 1);
  assert.doesNotMatch(result.source, /f = decode|Possible XOR plaintext/);
  assert.match(result.source, /key = 7\ndata = "data"\nf = "done"/);
  const captured = deadAliasFixture.replace('f = decode', 'local function inspect() return f end\nf = decode');
  const capturedResult = foldPureStringCalls(captured);
  assert.equal(capturedResult.count, 1);
  assert.match(capturedResult.source, /f = decode/);
  const commented = deadAliasFixture.replace('f = decode', 'f = decode -- preserve me');
  assert.match(foldPureStringCalls(commented).source, /f = decode -- preserve me/);
});

test('folds bounded while-based decoders, local lookup writes, and proven changing keys', () => {
  const result = foldPureStringCalls(computedFixture);
  assert.equal(result.count, 2);
  assert.match(result.source, /local text = "ABC"/);
  assert.match(result.source, /local second = "ABC"/);
  assert.match(result.source, /local key = seed \+ 3/);
  assert.match(result.source, /local encrypted = \{76, 79, 78\}/);
});

const helperDecoder = `local function combine(a, b)
  local value, place = 0, 1
  while a > 0 or b > 0 do
    local x, y = a % 2, b % 2
    if x ~= y then value = value + place end
    a, b, place = (a - x) / 2, (b - y) / 2, place * 2
  end
  return value
end
local function decoder(key, data)
  local alphabet = {[65]="A", [66]="B", [67]="C"}
  local text = ""
  for i=1,#data do text = text .. alphabet[combine(data[i], key)] end
  return text
end
local seed = 10
local key = seed + 3
local data = {76, 79, 78}
local result = decoder(key, data)
print(result, key, data[1])
`;

test('folds calls through a proven local arithmetic helper without running Lua', () => {
  const result = foldPureStringCalls(helperDecoder);
  assert.equal(result.count, 1);
  assert.match(result.source, /local result = "ABC"/);
  assert.match(result.source, /local function combine/);
});

const verifiedHmmm = `local function combine(a, b)
  local value, place = 0, 1
  while a > 0 or b > 0 do
    local x, y = a % 2, b % 2
    if x ~= y then value = value + place end
    a, b, place = (a-x)/2, (b-y)/2, place*2
  end
  return value
end
local function decode(key, input)
  local chars = {[104]="h", [105]="i", [109]="m"}
  local text = ""
  for i=1,#input do
    local k = key[(i-1)%#key+1]
    text = text .. chars[combine(input[i], k)]
  end
  return text
end
local a = decode({76,131,247,172}, {36,238,154,193})
local b = decode({77,131,247,172}, {36,238,154,193})
print(a, b)
`;

test('replaces hmmm only for a proven custom decoder, including a changing key', () => {
  const result = foldPureStringCalls(verifiedHmmm);
  assert.equal(result.count, 2);
  assert.match(result.source, /local a = "hmmm"/);
  assert.match(result.source, /local b = "immm"/);
});

const changingKeysFixture = helperDecoder.slice(0, helperDecoder.indexOf('local seed = 10'))
  + Array.from({ length: 24 }, (_, i) => `local text${i} = decoder(${i % 12}, {${[65, 66, 67].map(n => n ^ (i % 12)).join(',')}})`).join('\n')
  + '\nprint(' + Array.from({ length: 24 }, (_, i) => `text${i}`).join(',') + ')\n';

test('memoized helper results stay keyed by inputs across repeated and changing keys', () => {
  const result = foldPureStringCalls(changingKeysFixture);
  assert.equal(result.count, 24);
  assert.equal((result.source.match(/= "ABC"/g) || []).length, 24);
});

test('sample bytes imply hmmm under XOR, but a mutable global bxor is not proof', () => {
  const encrypted = [36, 238, 154, 193], key = [76, 131, 247, 172];
  assert.equal(String.fromCharCode(...encrypted.map((byte, i) => byte ^ key[i])), 'hmmm');
  // A caller may supply a bit.bxor with different results or effects. This is
  // intentionally only analysed, not executed, and therefore must not fold.
  const source = 'local function d(a) return bit.bxor(a, 1)==104 and "hmmm" or "other" end\nlocal x=d(105)';
  assert.deepEqual(foldPureStringCalls(source), { source, count: 0 });
});

test('does not trust replaced, escaped, shadowed, recursive or effectful helper functions', () => {
  for (const source of [
    'local function h(a) return a end\nlocal function d(a) return h(a) end\nh = function(a) return "B" end\nlocal x=d("A")',
    'local function h(a) return a end\nlocal function d(a) return h(a) end\nlocal alias=h\nlocal x=d("A")',
    'local function h(a) return a end\nlocal function d(a) local function h() return "B" end return h() end\nlocal x=d("A")',
    'local function h(a) print(a) return a end\nlocal function d(a) return h(a) end\nlocal x=d("A")',
    'local function d(a) return bit.bxor(a,1)==65 and "A" or "B" end\nlocal x=d(64)',
    'local function h(a) return bit.bxor(a,1) end\nlocal function d(a) return h(a)==65 and "A" or "B" end\nlocal x=d(64)',
    'local state="A"\nlocal function h(a) return state end\nlocal function d(a) return h(a) end\nlocal x=d("A")',
    'local function h(a) return h(a) end\nlocal function d(a) return h(a) end\nlocal x=d("A")',
  ]) {
    const result = foldPureStringCalls(source);
    assert.equal(result.count, 0, source);
    assert.equal(result.source, source, source);
  }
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
  // A synthetic external primitive may return different bytes. Replacing the
  // call with an assumed XOR result would not preserve all environments.
  for (const [value, expected] of [[104, 'h'], [65, 'A']]) {
    const external = `bit = { bxor = function(a, b) return ${value} end }\nlocal function d(a, b) return string.char(bit.bxor(a, b)) end\nprint(d(1, 2))\n`;
    const folded = foldPureStringCalls(external);
    assert.equal(folded.count, 0);
    fs.writeFileSync(original, external); fs.writeFileSync(output, folded.source);
    for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
      const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
      const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
      assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
      assert.equal(before.stdout.trim(), expected); assert.equal(after.stdout, before.stdout);
    }
  }
  const varying = foldPureStringCalls(changingKeysFixture);
  assert.equal(varying.count, 24);
  fs.writeFileSync(original, changingKeysFixture); fs.writeFileSync(output, varying.source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
  const aliasFolded = foldPureStringCalls(deadAliasFixture);
  assert.equal(aliasFolded.count, 1);
  fs.writeFileSync(original, deadAliasFixture); fs.writeFileSync(output, aliasFolded.source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
  const hmmm = foldPureStringCalls(verifiedHmmm);
  assert.equal(hmmm.count, 2);
  fs.writeFileSync(original, verifiedHmmm); fs.writeFileSync(output, hmmm.source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const before = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const after = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
  const nested = foldPureStringCalls(helperDecoder);
  assert.equal(nested.count, 1);
  fs.writeFileSync(original, helperDecoder); fs.writeFileSync(output, nested.source);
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

test('Lua 5.2 goto fallback folds only literal calls of proven local declarations', () => {
  const source = helper + 'local n = 0\n::again::\nn = n + 1\nif n < 2 then goto again end\nlocal result = decode(13, {76,79,78})\nprint(result)\n';
  const result = foldPureStringCalls(source, { luaVersion: '5.2' });
  assert.equal(result.count, 1);
  assert.match(result.source, /local result = "ABC"/);
  require('luaparse').parse(result.source, { luaVersion: '5.2', scope: true });
  assert.equal(foldPureStringCalls(source).count, 0);
  const skippedWrite = helper + `local key = 1\nif true then goto call end\nkey = 13\n::call::\nlocal result = decode(key, {76,79,78})\nprint(result)\n`;
  assert.equal(foldPureStringCalls(skippedWrite, { luaVersion: '5.2' }).count, 0);
  const skippedDefinition = `local decode\nif true then goto call end\nfunction decode(a) return "X" end\n::call::\nlocal result = decode(1)\n`;
  assert.equal(foldPureStringCalls(skippedDefinition, { luaVersion: '5.2' }).count, 0);
  const skippedAlias = 'local decode, f, key, data\n' + helper.replace('local function decode', 'function decode')
    + 'if flag then goto call end\nf = decode\nkey = 13\ndata = {76,79,78}\n::call::\nf = f(key, data)\n';
  assert.equal(foldPureStringCalls(skippedAlias, { luaVersion: '5.2' }).count, 0);
});

test('Lua 5.2 folded literal call preserves backward-jump behavior', { skip: !process.env.F77_LUA52 }, t => {
  const source = helper + 'local n = 0\n::again::\nn = n + 1\nif n < 2 then goto again end\nlocal result = decode(13, {76,79,78})\nprint(n, result)\n';
  const folded = foldPureStringCalls(source, { luaVersion: '5.2' });
  assert.equal(folded.count, 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-fold-goto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const a = path.join(dir, 'a.lua'), b = path.join(dir, 'b.lua');
  fs.writeFileSync(a, source); fs.writeFileSync(b, folded.source);
  const run = file => {
    const result = spawnSync(process.env.F77_LUA52, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  assert.equal(run(a), run(b));
});
