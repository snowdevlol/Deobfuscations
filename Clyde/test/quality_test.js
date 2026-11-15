'use strict';
const assert = require('assert');
const { E, render } = require('../clyde/luaemit.js');
const { improve, optimizeBlocks } = require('../clyde/quality.js');
const assign = (target, value) => ({ k: 'assign', targets: [target], values: [value] });
const name = E.name;
const local = names => ({ k: 'local', names, values: [] });
const method = E.method(name('game'), 'GetService', [E.str('Players')]);
let ast = [local(['v0']), assign(name('v0'), method), { k: 'return', values: [name('v0'), E.str('v0')] }];
let out = render(improve(ast));
assert.match(out, /playersService = game:GetService\("Players"\)/);
assert.match(out, /return playersService, "v0"/);
// A nested parameter binding with the same name must not be renamed.
ast.push({ k: 'local', names: ['f'], values: [E.func(['v0'], false, [{k:'return', values:[name('v0')]}])] });
out = render(improve(ast));
assert.match(out, /v0 = game:GetService/);
assert.match(out, /function\(v0\)/);
// Existing global/local names also prevent capture by an inferred name.
ast = [local(['v0']), assign(name('v0'), method), { k: 'return', values: [name('playersService')] }];
assert.match(render(improve(ast)), /v0 = game:GetService/);
// Literal table fields can be merged, but a call is a barrier.
ast = [{ k:'local', names:['t0'], values:[E.table([])] }, assign(E.index(name('t0'), E.str('a')), E.num(1)),
  { k:'callstat', call:E.call(name('observe'), [name('t0')]) }, assign(E.index(name('t0'), E.str('b')), E.num(2))];
out = render(optimizeBlocks(ast));
assert.match(out, /local t0 = \{ a = 1 \}/);
assert.match(out, /observe\(t0\)\nt0\.b = 2/);
// Preserve recursion when converting adjacent declaration/assignment.
ast = [local(['v0']), assign(name('v0'), E.func([], false, [{k:'return',values:[name('v0')]}]))];
assert.match(render(optimizeBlocks(ast)), /local function v0\(\)[\s\S]*return v0/);
console.log('Conservative structured-AST quality passes: OK');
