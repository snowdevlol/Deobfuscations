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
// Unused arithmetic may intentionally have side effects; it does not
// justify inventing a missing STORE_L or changing the loop counter.
const counter = name('v3');
ast = [{ k: 'local', names: ['v3'], values: [E.num(1)] }, {
  k: 'while', cond: E.bin('<=', counter, name('limit')), body: [
    { k: 'local', names: ['t0'], values: [counter] },
    { k: 'local', names: ['t1'], values: [E.num(1)] },
    { k: 'local', names: ['t2'], values: [E.call(name('__clyde_vm_op68'), [name('t0'), name('t1')])] },
  ],
}];
out = render(improve(ast));
assert.doesNotMatch(out, /v3 = __clyde_vm_op68/);
assert.match(out, /__clyde_vm_op68\(/, 'discarded helper can still have effects');
// The same rule applies to a discarded computation in the middle of a loop.
ast = [{ k: 'local', names: ['total'], values: [E.num(0)] }, {
  k: 'fornum', var: 'i', start: E.num(1), limit: E.num(3), step: null, body: [
    { k: 'local', names: ['a'], values: [name('total')] },
    { k: 'local', names: ['b'], values: [name('i')] },
    { k: 'local', names: ['c'], values: [E.call(name('__clyde_vm_op68'), [name('a'), name('b')])] },
    { k: 'callstat', call: E.call(name('observe'), [name('i')]) },
  ],
}];
out = render(improve(ast));
assert.doesNotMatch(out, /total = __clyde_vm_op68/);
assert.match(out, /__clyde_vm_op68\(/, 'do not invent an assignment');
// An unassigned local is not an alias just because a nearby table happens to
// have the same field. Preserve the original nil/error for the review stage.
ast = [
  { k:'local', names:['settings'], values:[E.table([{key:E.str('Enabled'), value:E.bool(true)}])] },
  { k:'local', names:['v1'], values:[] },
  { k:'return', values:[E.index(name('v1'), E.str('Enabled'))] },
];
out = render(improve(ast));
assert.match(out, /return v1\.Enabled/);
assert.doesNotMatch(out, /return settings\.Enabled/);

console.log('Conservative structured-AST quality passes: OK');
