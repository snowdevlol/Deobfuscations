'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { structureForwardGotos } = require('../src/f77-control-flow');

const fixture = `local log = {}
local __f77_skip = 'original'
local function hit(s) log[#log + 1] = s end
local function run(n)
  for i = 1, 4 do
    if i == n then
      hit('before')
      if n > 1 then goto skip end
      hit('inner')
    end
    hit('middle')
    ::skip::
    hit('end')
  end
end
local function choice(v)
  if v then goto finish end
  do return 'early' end
  ::finish::
  return 'late'
end
run(0) run(1) run(3)
print(table.concat(log, ','), choice(false), choice(true), __f77_skip)
`;

test('forward jumps in if blocks become guarded structured code', () => {
  const result = structureForwardGotos(fixture);
  assert.equal(result.changed, 2);
  assert.equal(result.complete, true);
  assert.doesNotMatch(result.source, /\bgoto\b|::/);
  assert.match(result.source, /local __f77_skip1 = false/);
});

test('unsafe or unsupported control flow remains unmodified', () => {
  for (const source of [
    '::again::\nif x then goto again end',
    'while x do goto after end\n::after::\nreturn',
    'if x then goto after end\nlocal y = 1\n::after::\nreturn y',
    'if x then goto after end\nif y then goto after end\n::after::\nprint(x)',
    'if x then ::inside:: end\ngoto inside',
    'local = )',
  ]) {
    const result = structureForwardGotos(source);
    assert.equal(result.complete, false, source);
    assert.equal(result.source, source, source);
  }
});

test('trusted forward-jump fixtures behave identically in Lua 5.2 and Luau', {
  skip: !(process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-control-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'original.lua');
  const structured = path.join(dir, 'structured.lua');
  fs.writeFileSync(original, fixture);
  const result = structureForwardGotos(fixture);
  assert.equal(result.complete, true);
  fs.writeFileSync(structured, result.source);
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  };
  const expected = run(process.env.F77_LUA52, original);
  assert.equal(run(process.env.F77_LUA52, structured), expected);
  assert.equal(run(process.env.F77_LUAU, structured), expected);
});

const finalLabelFixture = `local log = {}
local keep = {}
local function add(s) log[#log + 1] = s end
local function run(which)
  local outer = 'outer'
  do
    local captured = which
    keep[#keep + 1] = function() return outer, captured end
    for i = 1, 3 do
      add('loop' .. i)
      if which == 1 then goto done end
      if which == 2 and i == 2 then goto done end
      if which == 3 and i == 3 then break end
    end
    if which == 4 then goto done end
    add('after')
  end
  ::done::
end
local function results(...) return select('#', ...), ... end
for n = 1, 4 do print(n, results(run(n))) end
for i, f in ipairs(keep) do print(i, f()) end
print(table.concat(log, ','))
`;

test('function-final jumps become zero-result returns, including multiple loop exits', () => {
  const result = structureForwardGotos(finalLabelFixture);
  assert.equal(result.complete, true);
  assert.doesNotMatch(result.source, /\bgoto\b|::/);
  assert.equal((result.source.match(/do return end/g) || []).length, 3);
  require('luaparse').parse(result.source, { luaVersion: '5.1', scope: true });
});

test('does not replace jumps to labels followed by executable code', () => {
  const source = 'while true do goto done end\n::done::\nprint("must run")';
  const result = structureForwardGotos(source);
  assert.equal(result.complete, false);
  assert.equal(result.source, source);
});

test('final-label conversion preserves returns, loops, and closed captures', {
  skip: !(process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-end-label-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'before.lua'), output = path.join(dir, 'after.lua');
  fs.writeFileSync(original, finalLabelFixture);
  fs.writeFileSync(output, structureForwardGotos(finalLabelFixture).source);
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  };
  const expected = run(process.env.F77_LUA52, original);
  assert.equal(run(process.env.F77_LUA52, output), expected);
  assert.equal(run(process.env.F77_LUAU, output), expected);
});
