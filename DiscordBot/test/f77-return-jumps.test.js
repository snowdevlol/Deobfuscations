'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const luaparse = require('luaparse');
const { repairSharedReturnJumps } = require('../src/f77-return-jumps');

const broken = `local function use(flag)
  local value = 7
  if flag then goto lbl_9 end
  if flag == false then
    value = 11
    goto lbl_10
    ::lbl_9::
    do return value end
  end
  ::lbl_10::
  return value
end
print(use(true), use(false), use(nil))
`;

test('repairs an inaccessible shared return without moving arbitrary code', () => {
  assert.throws(() => luaparse.parse(broken, { luaVersion: '5.2' }));
  const result = repairSharedReturnJumps(broken);
  assert.equal(result.changed, 2);
  assert.doesNotMatch(result.source, /goto lbl_|::lbl_/);
  assert.match(result.source, /if flag then do return value end end/);
  assert.doesNotThrow(() => luaparse.parse(result.source, { luaVersion: '5.1' }));
});

test('rejects effectful, shadowed, ambiguous and incomplete repairs', () => {
  for (const source of [
    'local v=1\ngoto lbl_1\nif true then ::lbl_1:: return sideEffect(v) end',
    'local v=1\ngoto lbl_1\nif true then local v=2 ::lbl_1:: return v end',
    'local v=1\ngoto lbl_1\nif true then ::lbl_1:: return v end\nif true then ::lbl_1:: return v end',
    'local v=1\ngoto lbl_1\nif true then ::lbl_1:: return v end\ngoto lbl_2',
    'goto lbl_1\nif true then ::lbl_1:: return globalValue end',
    // Closing a captured local can invoke a finalizer before the target reads v.
    'local v=1\ndo local captured={} local function closure() return captured end goto lbl_1 end\nif true then ::lbl_1:: return v end',
  ]) {
    const result = repairSharedReturnJumps(source);
    assert.equal(result.changed, 0, source);
    assert.equal(result.source, source, source);
  }
});

test('repaired trusted return fixture agrees with its structured reference', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-returns-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'reference.lua'), output = path.join(dir, 'repaired.lua');
  const reference = 'local function use(flag) local value=7 if flag then return value end if flag==false then value=11 end return value end\nprint(use(true),use(false),use(nil))\n';
  fs.writeFileSync(original, reference); fs.writeFileSync(output, repairSharedReturnJumps(broken).source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr); assert.equal(b.stdout, a.stdout);
  }
});

const { repairGuardedLoopJumps } = require('../src/f77-return-jumps');
const guardedLoop = `local result = {}
local __f77_enter = 'occupied'
for i = 1, 5 do
  if i > 1 then
    if i % 2 == 0 then goto lbl_32 end
  end
  while true do
    do break end
    ::lbl_32::
    local v = i
    result[#result + 1] = function() return v, __f77_enter end
  end
end
for _, f in ipairs(result) do print(f()) end
`;

test('repairs a single-entry synthetic loop only after complete validation', () => {
  assert.throws(() => luaparse.parse(guardedLoop, { luaVersion: '5.2', scope: true }));
  const result = repairGuardedLoopJumps(guardedLoop);
  assert.equal(result.changed, 1);
  assert.match(result.source, /local __f77_enter1 = false/);
  assert.doesNotMatch(result.source, /goto lbl_32|::lbl_32::|while true/);
  for (const version of ['5.1', '5.2'])
    assert.doesNotThrow(() => luaparse.parse(result.source, { luaVersion: version, scope: true }));
});

test('repairs multiple independent guarded loops without confusing function labels', () => {
  const part = 'if a then goto lbl_1 end\nwhile true do do break end ::lbl_1:: f() end\n';
  const source = `local function first(a) ${part} end\nlocal function second(a) ${part} end\n`;
  const result = repairGuardedLoopJumps(source);
  assert.equal(result.changed, 2);
  assert.doesNotThrow(() => luaparse.parse(result.source, { luaVersion: '5.1', scope: true }));
});

test('refuses ambiguous loop jumps, exits, code between branches, and partial repairs', () => {
  const cases = [
    'if a then goto lbl_1 end\nsideeffect()\nwhile true do do break end ::lbl_1:: f() end',
    'if a then goto lbl_1 end\nwhile true do do break end ::lbl_1:: break end',
    'if a then goto lbl_1 end\nif b then goto lbl_1 end\nwhile true do do break end ::lbl_1:: f() end',
    'if a then goto lbl_1 end\nwhile true do do break end ::lbl_1:: f() end\ngoto lbl_2\nif true then ::lbl_2:: f() end',
    'if a then goto lbl_1 end\nwhile true do do break end ::lbl_1:: goto lbl_2 end\n::lbl_2::',
    'if a then goto lbl_1 f() end\nwhile true do do break end ::lbl_1:: f() end',
    'if a then goto lbl_1 end\nwhile true do -- keep comment\n do break end ::lbl_1:: f() end',
    'if a then goto\nlbl_1 end\nwhile true do do break end ::lbl_1:: f() end',
    guardedLoop + '-- ' + 'x'.repeat(1024 * 1024),
  ];
  for (const source of cases) {
    const result = repairGuardedLoopJumps(source);
    assert.equal(result.changed, 0, source.slice(0, 200));
    assert.equal(result.source, source);
  }
});

test('guarded loop repair preserves closures and shadowing in trusted fixture', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-loop-jumps-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'reference.lua'), output = path.join(dir, 'repaired.lua');
  const reference = `local result = {}
local __f77_enter = 'occupied'
for i = 1, 5 do
  if i > 1 and i % 2 == 0 then
    local v = i
    result[#result + 1] = function() return v, __f77_enter end
  end
end
for _, f in ipairs(result) do print(f()) end
`;
  fs.writeFileSync(original, reference);
  fs.writeFileSync(output, repairGuardedLoopJumps(guardedLoop).source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(exe, [original], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(exe, [output], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.equal(b.stdout, a.stdout);
    assert.match(b.stdout, /2\s+occupied\s+4\s+occupied/);
  }
});

const { repairLabelScopeJumps } = require('../src/f77-return-jumps');
const mixedDefects = `local function choose(flag)
  local value = 7
  if flag then goto lbl_91 end
  if flag == false then value = 11 end
  if flag then ::lbl_91:: return value end
  return value
end
local function count(flag)
  local n=0
  if flag then goto lbl_92 end
  while true do do break end ::lbl_92:: n=n+1 end
  return n
end
return choose(true), choose(false), count(true), count(false)
`;

test('repairs mixed independent label defects atomically', () => {
  assert.equal(repairSharedReturnJumps(mixedDefects).changed, 0);
  assert.equal(repairGuardedLoopJumps(mixedDefects).changed, 0);
  const result = repairLabelScopeJumps(mixedDefects);
  assert.ok(result.changed >= 2);
  assert.doesNotMatch(result.source, /goto\s+lbl_|::lbl_/);
  for (const luaVersion of ['5.1', '5.2'])
    assert.doesNotThrow(() => luaparse.parse(result.source, {luaVersion, scope: true}));
});

test('mixed repair leaves the original untouched when any unknown target remains', () => {
  const source=mixedDefects.replace('return choose(true), choose(false), count(true), count(false)',
    'goto lbl_999\nif true then ::lbl_999:: print("unknown") end\nreturn choose(true), choose(false), count(true), count(false)');
  const result=repairLabelScopeJumps(source);
  assert.equal(result.changed,0); assert.equal(result.source,source);
});

test('mixed repair matches a trusted structured reference', {skip: !process.env.F77_LUA52}, t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'f77-mixed-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'out.lua'),reference=path.join(dir,'reference.lua');
  const source=mixedDefects.replace('return choose(true), choose(false), count(true), count(false)',
    'print(choose(true), choose(false), count(true), count(false))');
  const expected=`local function choose(flag) local value=7 if flag then return value end if flag==false then value=11 end return value end
local function count(flag) local n=0 if flag then n=n+1 end return n end
print(choose(true), choose(false), count(true), count(false))`;
  const repaired=repairLabelScopeJumps(source); assert.ok(repaired.changed >= 2);
  fs.writeFileSync(output,repaired.source);fs.writeFileSync(reference,expected);
  const a=spawnSync(process.env.F77_LUA52,[reference],{encoding:'utf8',timeout:5000});
  const b=spawnSync(process.env.F77_LUA52,[output],{encoding:'utf8',timeout:5000});
  assert.equal(a.status,0,a.stderr);assert.equal(b.status,0,b.stderr);
  assert.equal(a.stdout,'7\t11\t1\t0\n');assert.equal(b.stdout,a.stdout);
});
