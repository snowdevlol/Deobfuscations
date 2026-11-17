'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { outputExtensionFor, userError, detectEngine, isToolCommand } = require('../src/index');
const { parseCommand } = require('../src/commands');

test('preserves Luau filenames for each deobfuscation engine', () => {
  for (const command of ['.deobf', '.irv', '.lob', '.wrd', '.msc', '.ms3', '.ms2', '.clyd', '.rbx', '.rename', '.format', '.reconstruct']) {
    const { tool } = parseCommand(command);
    assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau', command);
    assert.equal(outputExtensionFor(tool, 'script.lua'), '.lua', command);
  }
});

test('keeps supported commands in the Discord message handler allowlist', () => {
  assert.equal(isToolCommand('.deobf'), true);
  assert.equal(isToolCommand('.irv'), true);
  assert.equal(isToolCommand('.unknown'), false);
});

test('auto-detects the bundled IronVeil sample before broader engine heuristics', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const sample = fs.readFileSync(path.join(__dirname, '..', '..', 'IronVeil', 'Samples', 'obf.lua'));
  assert.equal(detectEngine(sample), 'ironveil');
});

test('.dump always emits .luau because it generates Luau, not a copy of the input', () => {
  const { tool } = parseCommand('.dump');
  assert.equal(outputExtensionFor(tool, 'script.lua'), '.luau');
  assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau');
});

test('explains that unsupported MoonSec V2 formats are not fully supported', () => {
  const error = Object.assign(new Error('decoder failed'), { code: 'MOONSEC_V2_FAILED' });
  assert.match(userError(error), /بعض صيغ V2 غير مدعومة حاليًا/);
});

test('maps IronVeil deployment and decode failures to actionable messages in every language', () => {
  const failed = Object.assign(new Error('decode failed'), { code: 'IRONVEIL_FAILED' });
  const unavailable = Object.assign(new Error('decoder missing'), { code: 'IRONVEIL_UNAVAILABLE' });
  for (const lang of ['en', 'ar', 'rs']) {
    assert.doesNotMatch(userError(failed, lang), /internal error|خطأ داخلي|internal/i);
    assert.doesNotMatch(userError(unavailable, lang), /internal error|خطأ داخلي|internal/i);
  }
  assert.match(userError(unavailable, 'ar'), /إعادة النشر/);
});

test('detects LuaObfuscator Chaotic Good before Clyde loadstring heuristics', () => {
  const source = `-- LuaObfuscator.com\nlocal v0=string.char\nlocal v1=string.byte\nlocal v2=string.sub\nlocal v3=bit32 or bit\nlocal v4=v3.bxor\nlocal v5=table.concat\nlocal v6=table.insert\nfunction v7(a,b) return string.char(bit32.bxor(a,b)%256) end\nloadstring("payload")()`;
  assert.equal(detectEngine(Buffer.from(source)), 'luaobfuscator');
});

test('detects a structurally valid Chaotic Evil marker and does not claim incomplete VM stubs', () => {
  const evil = `local payload="LOL!"\nfunction v7(a,b) return bit32.bxor(a,b)%256 end`;
  assert.equal(detectEngine(Buffer.from(evil)), 'luaobfuscator');
  const incomplete = `local payload="LOL!"\nlocal x=math.ldexp(1,2)\nlocal b=bit32`;
  assert.equal(detectEngine(Buffer.from(incomplete)), 'clyde');
});
