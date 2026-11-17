'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { simplifySingleIterationLoops } = require('../src/f77-single-iteration');

const fixture = `local functions = {}
while true do
  local captured = 3
  functions[1] = function() return captured end
  print("body", captured)
  break
end
print("after", functions[1]())
`;
test('turns a proven single-iteration loop into a scope-preserving block', () => {
  const result = simplifySingleIterationLoops(fixture);
  assert.equal(result.count, 1);
  assert.doesNotMatch(result.source, /while true|\bbreak\b/);
  assert.match(result.source, /do\s+local captured = 3/);
});

test('does not change conditional breaks, labels, comments in the header, or other loops', () => {
  for (const source of [
    'while true do if f() then break end g() break end',
    'while true do while f() do break end break end',
    'while true do goto label ::label:: break end',
    'while -- keep this comment\n true do break end',
    'while f() do break end',
    'while true do f() end',
  ]) assert.deepEqual(simplifySingleIterationLoops(source), { source, count: 0 });
});

test('trusted single-iteration fixture preserves output across Lua and Luau', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-single-loop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = path.join(dir, 'before.lua'), after = path.join(dir, 'after.lua');
  fs.writeFileSync(before, fixture); fs.writeFileSync(after, simplifySingleIterationLoops(fixture).source);
  for (const exe of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU]) {
    const a = spawnSync(exe, [before], { encoding: 'utf8', timeout: 5000 });
    const b = spawnSync(exe, [after], { encoding: 'utf8', timeout: 5000 });
    assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
    assert.equal(b.stdout, a.stdout, exe);
  }
});
