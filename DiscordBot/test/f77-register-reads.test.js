'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { simplifyRegisterReads } = require('../src/f77-register-reads');

const fixture = `local log = {}
local object = setmetatable({}, {__index = function(_, k)
  log[#log + 1] = k
  return k == 'value' and 5 or 7
end})
local function inspect()
  local Register1, Register2
  Register1 = object
  Register1 = Register1.value
  Register2 = object
  Register2 = Register2["other"]
  return Register1, Register2
end
print(inspect())
print(table.concat(log, ','))
`;

test('combines adjacent generated local reads while retaining lookup order', () => {
  const result = simplifyRegisterReads(fixture);
  assert.equal(result.count, 2);
  assert.match(result.source, /Register1 = object\.value/);
  assert.match(result.source, /Register2 = object\["other"\]/);
});

test('leaves captured, upvalue, shadowed, commented and effectful cases intact', () => {
  for (const source of [
    `local Register1\nlocal obj\nlocal function observe() return Register1 end\nRegister1 = obj\nRegister1 = Register1.foo\n`,
    `local Register1\nlocal function f(obj) Register1 = obj\nRegister1 = Register1.foo end`,
    `local Register1\nRegister1 = obj\nRegister1 = Register1.foo\ndo local Register1 end`,
    `local Register1\nRegister1 = obj -- comment\nRegister1 = Register1.foo`,
    `local Register1\nRegister1 = obj\nRegister1 = Register1[sideEffect()]`,
    `local Register1\nRegister1 = getObj()\nRegister1 = Register1.foo`,
    `Register1 = obj\nRegister1 = Register1.foo`,
    `local Register1\nRegister1 = obj; Register1 = Register1.foo`,
  ]) assert.deepEqual(simplifyRegisterReads(source), { source, count: 0 }, source);
});

test('trusted fixtures preserve metamethod effects in Lua and Luau', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-register-reads-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = path.join(dir, 'before.lua'), after = path.join(dir, 'after.lua');
  fs.writeFileSync(before, fixture);
  fs.writeFileSync(after, simplifyRegisterReads(fixture).source);
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  };
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU])
    assert.equal(run(runtime, before), run(runtime, after), runtime);
});
