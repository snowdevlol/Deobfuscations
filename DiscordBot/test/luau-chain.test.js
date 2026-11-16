'use strict';

const test = require('node:test');
const assert = require('node:assert');
const {
  assessReadability,
  makeRobloxGlobals,
  pickSourceLayer,
  sourceLikeness,
} = require('../../Env/luau-chain.js');

const DECODER = 'local a=("")["\\099\\104\\097\\114"] ' + Array.from({ length: 400 }, (_, i) => `\\${100 + i}`).join('');

test('a plain Roblox script is readable', () => {
  const script = [
    'local players = game:GetService("Players")',
    'local playersService, runService',
    ...Array.from({ length: 30 }, (_, i) => `local value${i} = ${i}`),
    'local gui = Instance.new("ScreenGui")',
  ].join('\n');
  const verdict = assessReadability(script);
  assert.equal(verdict.readable, true);
  assert.equal(verdict.encoded, false);
  assert.ok(verdict.api >= 2);
});

test('an escape-heavy single-line decoder is not readable', () => {
  const verdict = assessReadability(DECODER);
  assert.equal(verdict.readable, false);
  assert.equal(verdict.encoded, true);
  assert.ok(verdict.hints.length > 0);
});

test('empty input is neither readable nor encoded', () => {
  const verdict = assessReadability('');
  assert.equal(verdict.readable, false);
  assert.equal(verdict.encoded, false);
  assert.equal(verdict.bytes, 0);
});

test('a readable layer beats a larger encoded layer', () => {
  const big = DECODER + DECODER; // stands in for the 161 KB payload
  const plain = [
    'local players = game:GetService("Players")',
    'local ui = Instance.new("ScreenGui")',
    ...Array.from({ length: 60 }, (_, i) => `local part${i} = ${i}`),
  ].join('\n');
  const picked = pickSourceLayer([big, plain, 'return table'], 'outer');
  assert.equal(picked, plain);
});

test('the outer input is never picked as its own result', () => {
  const picked = pickSourceLayer([DECODER], DECODER);
  assert.equal(picked, null);
});

test('tiny fragments are ignored as layers', () => {
  const picked = pickSourceLayer(['return table', 'return setmetatable'], 'outer');
  assert.equal(picked, null);
});

test('a real script scores above a decoder', () => {
  const plain = 'local players = game:GetService("Players")\nlocal x = Instance.new("Part")\n';
  assert.ok(sourceLikeness(plain) > sourceLikeness(DECODER));
});

test('the fake Roblox surface never looks thenable and records writes', () => {
  const ops = [];
  const globals = makeRobloxGlobals(ops);
  assert.equal(globals.game.GetService, globals.game.GetService); // stable proxy
  assert.equal(globals.game.then, undefined); // never awaited by the VM
  const service = globals.game.GetService('Players');
  service.Name = 'Players';
  assert.ok(ops.length === 1);
  assert.match(ops[0], /game\.GetService/);
});
