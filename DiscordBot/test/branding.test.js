'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// Exercise real output wrapping and detection using a small synthetic input;
// this is not a claim that the decoder reconstructed a protected payload.
test('LuaObfuscator uses the Arena output header', () => {
  const { deobf } = require('../../LuaObfuscator-Deobfuscator/deobf');
  const input = `-- LuaObfuscator.com
local v0=string.char
local v1=string.byte
local v2=string.sub
local v3=bit32 or bit
local v4=v3.bxor
local v5=table.concat
local v6=table.insert
function v7(a,b) return string.char(bit32.bxor(a,b)%256) end
print('ok')`;
  const result = deobf(input);
  assert.equal(result.detection.family, 'luaobfuscator-chaotic-good');
  assert.ok(result.reconstructed.startsWith('-- Arena Deobfuscation\n'));
  assert.equal(result.lua, result.reconstructed);
  const pkg = require('../../LuaObfuscator-Deobfuscator/package.json');
  assert.equal(pkg.name, 'arena-luaobfuscator-deobfuscator');
  assert.equal(pkg.bin.leakd, pkg.bin['arena-luaobfuscator']);
});

test('Clyde wrapper brands both engines while preserving user content', () => {
  const { decompile, WATERMARK } = require('../../Clyde/ClydeDecomplier');
  const attached = decompile('return false');
  assert.equal(attached.engine, 'attached');
  assert.ok(attached.code.startsWith(WATERMARK + '\n'));
  const hardened = decompile('local x = false\nreturn x or nil');
  assert.equal(hardened.engine, 'hardened');
  assert.ok(hardened.code.startsWith(WATERMARK + '\n'));
  const user = '-- keep this user comment\nreturn "-- Decompiler By MooNard"';
  const {restoreClydeOutput} = require('../../Clyde/clyde/postprocess');
  const preserved = restoreClydeOutput(user);
  assert.equal(preserved.applied, false);
  assert.equal(preserved.output, user);
});
