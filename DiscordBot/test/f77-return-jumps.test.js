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
