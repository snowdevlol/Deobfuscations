'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { transform } = require('../../Decompliers/Luast/src/decompiler.cjs');

function synthetic(a, b, offset) {
  return `local result = 0
local Arena99 = nil
Arena99 = 0
while true do
  Arena99 += ${offset}
  if Arena99 == ${offset} then
    result += 1
    Arena99 = if guard(result) then 1 else 2
  elseif Arena99 == ${offset + 1} then
    result += ${a}
    Arena99 = 3
  elseif Arena99 == ${offset + 2} then
    result += ${b}
    Arena99 = 3
  else
    break
  end
end
return result`;
}

test('unrolls proven dynamic paths and preserves synthetic behavior on both branches', async () => {
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    for (let i = 0; i < 80; i++) {
      const original = synthetic((i * 7) % 21 + 1, (i * 13) % 19 + 1, i + 3);
      const result = transform(original);
      assert.equal(result.loops, 1);
      assert.doesNotMatch(result.source, /while true/);
      const harness = `local enabled = false
local observed = {}
local function guard(v) table.insert(observed, v); return enabled end
local function before()\n${original}\nend
local function after()\n${result.source}\nend
for _, flag in {false, true} do
  enabled = flag
  table.clear(observed); local expected = before(); local calls = table.concat(observed, ',')
  table.clear(observed); local actual = after()
  assert(actual == expected and table.concat(observed, ',') == calls)
end`;
      await state.loadstring(harness, '=trusted-synthetic-luast', true)();
    }
  } finally { state.destroy(); }
});

test('fails closed for cycles, escaped state, comments and nonconstant destinations', () => {
  const base = synthetic(3, 7, 10);
  const samples = [
    base.replace('Arena99 = 3', 'Arena99 = 0'),
    base.replace('return result', 'return result, Arena99'),
    base.replace('result += 1', 'result += 1 -- keep comment'),
    base.replace('then 1 else 2', 'then 1 else Arena99'),
    base.replace('then 1 else 2', 'then 1 else (1 < 2)'),
    base.replace('Arena99 += 10', 'Arena99 += (1 < 2)'),
    base.replace('result += 1', 'result += Arena99'),
    base.replace('result += 1', 'local function capture() return Arena99 end'),
  ];
  for (const sample of samples) {
    const result = transform(sample);
    assert.equal(result.loops, 0, sample);
    assert.equal(result.source, sample);
  }
});

test('does not modify Lua without the narrow dispatcher pattern', () => {
  const source = 'local Arena3 = 0\nwhile true do\n if shared() then break end\nend\nreturn Arena3';
  assert.deepEqual(transform(source), { source, loops: 0 });
});
