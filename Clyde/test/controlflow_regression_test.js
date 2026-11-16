'use strict';
// Trusted canonical programs and hand-written references; never run the
// protected sample. Regression cases model its short-circuit and entry loop.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { liftProgram } = require('../clyde/lift2');
const { liftProgram: bundled } = require('../../Tests/Clyde/deob/clyde/lift2');
const { improve } = require('../clyde/quality');
const { E, render } = require('../clyde/luaemit');

function lift(proto) {
  const input = { K: [], code: [35, 1, 31, 1], protos: [proto], arithmeticMode: 'captured' };
  const result = liftProgram(input), other = bundled(input);
  assert.equal(result.bad, null, result.bad);
  assert.equal(result.out, other.out);
  assert.equal(result.recovered.leakedStack, 0);
  return result.out;
}
const and = lift({ nParams: 3, U: [], C: [5,0,36,33,12,34,1,5,1,5,2,71,31,1] });
const or = lift({ nParams: 3, U: [], C: [5,0,36,24,33,13,34,1,5,1,5,2,71,31,1] });
assert.match(and, /if t\d+ then/);
assert.match(or, /if not t\d+ then/);
// Loop begins at the entry block: the first condition must be evaluated before
// calling the body, even when its only explicit predecessor is the back edge.
const loopCode = [5,1,5,2,18,33,24,5,0,5,1,30,1,34,1,5,1,4,0,9,6,1,32,0,31,0];
const loop = lift({ nParams: 3, U: [], K: [1], C: loopCode });
assert.match(loop, /while /);
const captured = [
  {k:'local',names:['v0'],values:[]},
  {k:'assign',targets:[E.name('v0')],values:[E.method(E.name('game'),'GetService',[E.str('Players')])]},
  {k:'callstat',call:E.method(E.name('signal'),'Connect',[E.func([],false,[{k:'return',values:[E.name('v0')]}])])},
];
assert.match(render(improve(captured, new Set(['v0']))), /local v0[\s\S]*return v0/);
const known = liftProgram({ K:[2,3], code:[4,0,4,1,70,31,1], protos:[], arithmeticMode:'captured' });
assert.equal(known.bad, null);
assert.match(known.out, /__clyde_vm_op70/, 'numeric operands must preserve observable VM builtin calls');
const unknown = liftProgram({ K:[], code:[40,2,70,31,1], protos:[], arithmeticMode:'captured' });
assert.equal(unknown.bad, null);
assert.match(unknown.out, /__clyde_vm_op70/, 'unknown operands must preserve VM metamethod rules');

if (process.env.LUAU_EXECUTABLE) {
  const lua = `
local AND = (function() ${and} end)()
local OR = (function() ${or} end)()
local loop = (function() ${loop} end)()
local calls = 0
local object = setmetatable({}, {__div = function() calls += 1; return 9 end})
assert(AND(false, object, 2) == false and calls == 0)
assert(AND(nil, object, 2) == nil and calls == 0)
assert(AND(true, object, 2) == 9 and calls == 1)
assert(OR(true, object, 2) == true and calls == 1)
assert(OR(false, object, 2) == 9 and calls == 2)
assert(AND(true, 20, 4) == 5 and OR(false, 12, 3) == 4)
local log = {}
loop(function(x) table.insert(log, x) end, 0, 0)
assert(#log == 0, 'entry check was skipped')
loop(function(x) table.insert(log, x) end, 0, 3)
assert(table.concat(log, ',') == '0,1,2')
`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-controlflow-'));
  try {
    const file = path.join(dir, 'trusted.luau'); fs.writeFileSync(file, lua);
    const r = spawnSync(process.env.LUAU_EXECUTABLE, [file], { encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}
console.log('Short circuit, loop entry and captured bindings: OK' + (process.env.LUAU_EXECUTABLE ? ' (Luau differential)' : ''));
