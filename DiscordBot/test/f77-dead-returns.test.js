'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { simplifyDeadReturns } = require('../src/f77-dead-returns');

const fixture = `local effects = {}
local function many() effects[#effects+1] = 'value' return 1, nil, 3 end
local function run(x)
  while true do
    if x then do return many() end end
    effects[#effects+1] = 'fallback'
    do return false, nil end
    effects[#effects+1] = 'unreachable'
  end
end
local function breaking(x)
  while true do
    if x then break end
    do return 9 end
    effects[#effects+1] = 'dead'
  end
  return 4
end
local function inspect(...) print(select('#', ...), ...) end
inspect(run(true))
inspect(run(false))
inspect(breaking(true))
inspect(breaking(false))
print(table.concat(effects, ','))
`;

test('removes unreachable tails and simplifies only non-breaking returning loops', () => {
  const result = simplifyDeadReturns(fixture);
  assert.ok(result.count >= 3);
  assert.doesNotMatch(result.source, /unreachable|effects\[#effects\+1\] = 'dead'/);
  assert.match(result.source, /while true do\s+if x then break end/);
  assert.match(result.source, /local function run\(x\)\s+do\b/);
});

test('goto inputs and loops without an unconditional final return are unchanged', () => {
  for (const source of [
    '::label::\ngoto label',
    'while true do if x then return end end',
    'while false do do return end end',
    'while condition() do do return end end',
    'while true do if x then break end do return end end',
  ]) assert.deepEqual(simplifyDeadReturns(source), { source, count: 0 }, source);
});

test('trusted dead-return fixture keeps side effects, nils, and multiple returns', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUA52 && process.env.F77_LUAU),
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-dead-return-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = path.join(dir, 'before.lua'), after = path.join(dir, 'after.lua');
  fs.writeFileSync(before, fixture); fs.writeFileSync(after, simplifyDeadReturns(fixture).source);
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr); return child.stdout;
  };
  for (const runtime of [process.env.F77_LUA51, process.env.F77_LUA52, process.env.F77_LUAU])
    assert.equal(run(runtime, before), run(runtime, after), runtime);
});
