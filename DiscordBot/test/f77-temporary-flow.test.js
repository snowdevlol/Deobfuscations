'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { refineF77Temporaries: refine } = require('../src/f77-temporary-flow');

const lua = process.env.F77_LUA51;
function equivalent(source, output) {
  if (!lua) return;
  for (const text of [source, output]) {
    const run = spawnSync(lua, ['-'], { input: text, encoding: 'utf8', timeout: 5000 });
    assert.equal(run.status, 0, run.stderr);
  }
  const run = text => spawnSync(lua, ['-'], { input: text, encoding: 'utf8', timeout: 5000 }).stdout;
  assert.equal(run(output), run(source));
}

test('combines sequential arithmetic without reordering operators or metamethod calls', () => {
  const source = `local L1_1, L2_1
local log = {}
local mt = {__sub = function(a,b) log[#log+1]='sub'; return 18 end}
local x = setmetatable({},mt)
L1_1 = x - 2
L1_1 = L1_1 / 3
L2_1 = L1_1 + 4
L2_1 = L2_1 * 2
print(L1_1,L2_1,table.concat(log,','))
`;
  const result = refine(source);
  assert.equal(result.arithmeticChains, 2);
  assert.match(result.source, /L1_1 = \(x - 2\) \/ 3/);
  assert.match(result.source, /L2_1 = \(L1_1 \+ 4\) \* 2/);
  equivalent(source, result.source);
});

test('does not combine captured locals, shadowed locals, calls, globals or commented statements', () => {
  const samples = [
    'local L1_1, x\nlocal function f() return L1_1 end\nL1_1=x+1\nL1_1=L1_1*2\nreturn f()',
    'local L1_1, x\ndo local L1_1\nL1_1=x+1\nL1_1=L1_1*2 end',
    'local L1_1\nL1_1=f()+1\nL1_1=L1_1*2',
    'local L1_1\nL1_1=unknown+1\nL1_1=L1_1*2',
    'local L1_1, x\nL1_1=x+1 -- preserve\nL1_1=L1_1*2',
  ];
  for (const source of samples) assert.equal(refine(source).arithmeticChains, 0, source);
});

test('narrows loop-local register and removes unused generated declarations', () => {
  const source = `local L1_1, L2_1, L3_1
local total = 0
for i=1,3 do
  L1_1 = i * 7
  total = total + L1_1
  for j=1,2 do
    L2_1 = j + i
    total = total + L2_1
  end
end
print(total)
`;
  const result = refine(source);
  assert.equal(result.loopLocals, 2);
  assert.equal(result.unusedDeclarations, 1);
  assert.match(result.source, /local L1_1 = i \* 7/);
  assert.match(result.source, /local L2_1 = j \+ i/);
  assert.doesNotMatch(result.source, /local L1_1, L2_1/);
  equivalent(source, result.source);
});

test('refuses narrowing for reassignment, loop header reads, upvalues, shadows and goto', () => {
  const samples = [
    'local L1_1\nfor i=1,3 do L1_1=i+1; L1_1=L1_1+1; print(L1_1) end',
    'local L1_1\nfor i=1,L1_1 do L1_1=i+1; print(L1_1) end',
    'local L1_1\nfor i=1,3 do L1_1=i+1; print(L1_1) end\nprint(L1_1)',
    'local L1_1\nfor i=1,3 do L1_1=i+1; local function f() return L1_1 end; print(f()) end',
    'local L1_1\nfor i=1,3 do L1_1=i+1; do local L1_1=4; print(L1_1) end end',
    'local L1_1\n::again::\nfor i=1,3 do L1_1=i+1; print(L1_1) end',
    'local L1_1\nfor i=1,3 do L1_1=L1_1+1; print(L1_1) end',
  ];
  for (const source of samples) assert.equal(refine(source).loopLocals, 0, source);
});

test('leaves unrelated names, local initializers, comments, malformed and oversized input alone', () => {
  for (const source of ['local userValue\nprint(1)', 'local L1_1 = sideeffect()',
    'local L1_1, --[[keep]] L2_1\nprint(1)', 'this is not lua', ' '.repeat(1024 * 1024 + 1)])
    assert.equal(refine(source).source, source);
});

test('removed unused declaration never affects captured or reassigned registers', () => {
  const source = `local L1_1, L2_1, L3_1
local function get() return L1_1 end
L2_1=3
print(get(),L2_1)`;
  const result = refine(source);
  assert.equal(result.unusedDeclarations, 1);
  assert.match(result.source, /local L1_1, L2_1/);
  equivalent(source, result.source);
});

test('role naming handles arithmetic aliases, collisions, unrelated reassignments and closures', () => {
  const { renameRegistersSemantically } = require('../src/semantic-renamer');
  const source = `local accumulator, computedValue = 'outer', 'outer'
local L0_1, L1_1
L0_1 = 0
for i=1,3 do
  L1_1 = i * 2
  L0_1 = L0_1 + L1_1
end
local function get() return L0_1, accumulator, computedValue end
print(get())`;
  const result = renameRegistersSemantically(refine(source).source, { f77: true });
  assert.match(result, /local accumulator2/);
  assert.match(result, /local computedValue2\s*=\s*i\s*\*\s*2/);
  equivalent(source, result);
  const reused = 'local L0_1\nL0_1=0\nL0_1=L0_1+1\nL0_1="other"\nprint(L0_1)';
  assert.doesNotMatch(renameRegistersSemantically(reused, { f77: true }), /accumulator/);
});
