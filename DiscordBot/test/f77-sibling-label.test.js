'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const luaparse = require('luaparse');
const {repairSiblingElseLabels} = require('../src/f77-sibling-label');
const {spawnSync} = require('node:child_process');
const sample = `local function run(mode)
  local value = 0
  if mode ~= 0 then
    if mode == 1 then goto lbl_9 end
    value = 10
  else
    value = 20
    goto lbl_10
    ::lbl_9::
    value = value + 3
  end
  ::lbl_10::
  return value
end
return run(0), run(1), run(2)`;
test('repairs a shared else tail while retaining normal and jumping paths', () => {
  const r = repairSiblingElseLabels(sample); assert.equal(r.changed, 1);
  luaparse.parse(r.source, {luaVersion:'5.2', scope:true});
  assert.match(r.source, /goto __f77_skip_tail/);
  if (process.env.F77_LUA52) {
    // Only this trusted synthetic program is executed, never the public sample.
    const run = src => spawnSync(process.env.F77_LUA52, ['-e', `local f=assert(load(${JSON.stringify(src)})); print(f())`], {encoding:'utf8'});
    const actual = run(r.source); assert.equal(actual.status,0,actual.stderr);
    assert.equal(actual.stdout.trim(), '20\t3\t10');
  }
});
test('rejects branch locals, fallthrough, non-sibling jumps and unresolved labels', () => {
  const bad = [
    sample.replace('value = 20', 'local hidden = 20'),
    sample.replace('goto lbl_10', 'value = 20'),
    sample.replace('if mode == 1 then goto lbl_9 end', 'if mode == 1 then value = 1 end').replace('local value = 0','local value = 0\n  goto lbl_9'),
    sample.replace('return value', 'goto lbl_missing\n  return value'),
  ];
  for (const input of bad) assert.deepEqual(repairSiblingElseLabels(input), {source:input,changed:0});
});
test('fresh label does not collide with an existing local or label', () => {
  const input = sample.replace('local value = 0','local __f77_skip_tail = 0\n  local value = 0');
  const r = repairSiblingElseLabels(input); assert.equal(r.changed, 1); assert.match(r.source,/goto __f77_skip_tail_1/);
});
