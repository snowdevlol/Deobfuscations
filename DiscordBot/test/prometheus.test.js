'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isPrometheus } = require('../../Prometheus-Deobfuscator/detect');
const { detectEngine } = require('../src/index');

const structuralPrometheus = String.raw`return(function(...) local p={"\097\098\099"} local e=getfenv() local n=select("#",...) local u=unpack({...}) while true do if n>0 then break end end end)(...)`;

test('recognizes Prometheus WeAreDevs watermark', () => {
  assert.equal(isPrometheus('--[[ v1.0.0 https://wearedevs.net/obfuscator ]]\nreturn true'), true);
});

test('recognizes Prometheus VM structure before generic Clyde routing', () => {
  assert.equal(isPrometheus(structuralPrometheus), true);
  assert.equal(detectEngine(Buffer.from(structuralPrometheus)), 'prometheus');
});

test('does not classify ordinary Lua or a generic wrapper as Prometheus', () => {
  assert.equal(isPrometheus('local value = 1; print(value)'), false);
  assert.equal(isPrometheus('return(function(...) return ... end)(1)'), false);
});
