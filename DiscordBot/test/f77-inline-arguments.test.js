'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inlineRegisterArguments } = require('../src/f77-inline-arguments');

const fixture = `local log = {}
local text = 'first'
local function invoke(a, b)
  log[#log + 1] = a .. ':' .. b
  text = 'changed'
  return 99
end
local function run()
  local Register0, Register1, Register2
  Register0 = invoke
  Register1 = text
  Register2 = 7
  Register0 = Register0(Register1, Register2)
  Register1 = 'reset'
  Register2 = 4
  return Register0, Register1, Register2, text
end
print(run())
print(table.concat(log, ','))
`;

test('inlines adjacent setup into calls without removing the calls', () => {
  const result = inlineRegisterArguments(fixture);
  assert.equal(result.count, 2);
  assert.match(result.source, /Register0 = Register0\(text, 7\)/);
  assert.match(result.source, /Register1 = 'reset'/);
});

test('rejects observable writes, captures, branches, globals and unsafe evaluation order', () => {
  for (const source of [
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1)\nprint(Register1)\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1)\nif true then return end\nRegister1 = 2`,
    `local Register0, Register1\nlocal function observe() return Register1 end\nRegister1 = 1\nRegister0 = Register0(Register1)\nRegister1 = 2`,
    `local Register0, Register1\nwhile true do\nRegister1 = 1\nRegister0 = Register0(Register1)\nRegister1 = 2\nlocal function observe() return Register1 end\nend`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1, sideEffect())\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(global, Register1)\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = global\nRegister0 = Register0(Register1)\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1, Register1)\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = 1 -- keep this comment\nRegister0 = Register0(Register1)\nRegister1 = 2`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1)\nRegister1 = Register1 + 1`,
    `local Register0, Register1\nRegister1 = 1\nRegister0 = Register0(Register1)\nRegister1 = 2\ndo local Register1 end`,
    `local Register0, Register1\nlocal function f() Register1 = 1\nRegister0 = Register0(Register1)\nRegister1 = 2 end`,
  ]) assert.deepEqual(inlineRegisterArguments(source), { source, count: 0 }, source);
});

test('does not move reads past intervening writes', () => {
  const source = `local Register0, Register1, Register2\nRegister1 = Register2\nRegister2 = 42\nRegister0 = Register0(Register1, Register2)\nRegister1 = 0\nRegister2 = 0`;
  const result = inlineRegisterArguments(source);
  // The second write can be removed first; only then is it safe to move
  // the earlier read to the call site on a subsequent pass.
  assert.equal(result.count, 2);
  assert.match(result.source, /Register0 = Register0\(Register2, 42\)/);
});

test('trusted fixtures preserve call effects in Lua and Luau', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-inline-arguments-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = path.join(dir, 'before.lua'), after = path.join(dir, 'after.lua');
  const cases = [fixture, `local Register0, Register1, Register2
Register2 = 10
Register0 = print
Register1 = Register2
Register2 = 42
Register0 = Register0(Register1, Register2)
Register1 = 0
Register2 = 0
`, `local Register0, Register1, observer
for i = 1, 2 do
  Register0 = function(x) if observer then observer() end print(x) end
  Register1 = i
  Register0 = Register0(Register1)
  Register1 = 99
  observer = function() print(Register1) end
end
`];
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  };
  for (const source of cases) {
    fs.writeFileSync(before, source);
    fs.writeFileSync(after, inlineRegisterArguments(source).source);
    for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU])
      assert.equal(run(runtime, before), run(runtime, after), runtime);
  }
});
