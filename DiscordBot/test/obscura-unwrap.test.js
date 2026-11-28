'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { unwrapLayers, looksLikeSource } = require('../src/obscura/unwrap');

function encode(text) {
  // Shift every byte up by one. Quotes and backslashes shift to '#' and ']', so
  // the result is always safe inside a Lua double-quoted literal.
  return [...text].map(character => String.fromCharCode(character.charCodeAt(0) + 1)).join('');
}

function loader(decoded, target = 'le3627') {
  return `local ${target} = getfenv()
local function l2eb01(s)
  local out = {}
  for i = 1, #s do
    out[i] = string.char(s:byte(i) - 1)
  end
  return table.concat(out)
end
${target}.loadstring(l2eb01("${encode(decoded)}"))()
`;
}

test('decodes the loadstring argument without running anything', () => {
  const result = unwrapLayers(loader('return 32'));
  assert.equal(result.layers.length, 1);
  assert.equal(result.layers[0], 'return 32');
});

test('works through the global loadstring too', () => {
  const source = `local function d(s) return s end
return loadstring(d("return 1"))()`;
  const result = unwrapLayers(source);
  assert.equal(result.layers.length, 1);
  assert.equal(result.layers[0], 'return 1');
});

test('follows nested layers', () => {
  const inner = 'return 7';
  // One line: a raw newline cannot travel inside a quoted Lua literal.
  const middle = `local function d(s) return s end; return loadstring(d("${inner}"))()`;
  const outer = loader(middle, 'le1');
  const result = unwrapLayers(outer, { maxLayers: 3 });
  assert.ok(result.layers.length >= 2, `expected nested layers, got ${result.layers.length}`);
  assert.equal(result.layers[result.layers.length - 1], 'return 7');
});

test('refuses when decoding needs the network', () => {
  const source = `local env = getfenv()
local body = game:HttpGet("https://api.obscuravm.com/k/1?op=hsnonce")
env.loadstring(body)()
`;
  const result = unwrapLayers(source);
  assert.equal(result.layers.length, 0);
  assert.match(result.reason, /game|global|Unsupported|non-function|index/i);
});

test('refuses when the decoded value is not Lua source', () => {
  const source = loader('not a script at all');
  const result = unwrapLayers(source);
  assert.equal(result.layers.length, 0);
});

test('a hostile chunk cannot loop forever', () => {
  const source = `while true do end\nreturn loadstring("return 1")()`;
  const started = Date.now();
  const result = unwrapLayers(source);
  assert.equal(result.layers.length, 0);
  assert.ok(Date.now() - started < 10000);
});

test('looksLikeSource separates code from noise', () => {
  assert.equal(looksLikeSource('local x = 1\nreturn x'), true);
  assert.equal(looksLikeSource('\u0000\u0001\u0002binary'), false);
});

test('decodes a v5.3.4 loader that reaches string through getfenv()', () => {
  // The real sample uses `le3627.string.char` / `le3627.table.concat` and a
  // rolling key, and stores the payload as decimal escapes.
  const source = `local env=(getfenv and getfenv() or _G)
local key=24
local function dec(s)
  local out={}
  for i=1,#s do
    key=(key*233+11)%256
    out[i]=env.string.char((s:byte(i)-key)%256)
  end
  return env.table.concat(out)
end
env.loadstring(dec("\\085\\011\\149\\137\\177\\208\\093\\193\\080\\204\\012"))()
`;
  const result = unwrapLayers(source);
  assert.equal(result.layers.length, 1);
  assert.equal(result.layers[0], 'return 15.3');
});
