'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decompile } = require('../../Decompliers/Hercules/hercules-decompiler');

const original = `local function candidate_entry(__herc_ambiguous_empty, __herc_vm_select, __herc_vm_unpack)
  return function()
    local Arena1
    local __herc_pc = 0
    while true do
      if __herc_pc == 0 then
        Arena1 = sink
        do
          local __herc_values = (function(...) return {n = __herc_vm_select("#", ...), ...} end)(produce())
          Arena1(__herc_vm_unpack(__herc_values, 1, __herc_values.n))
        end
        return __herc_ambiguous_empty
      else
        break
      end
    end
  end
end`;

test('retains unknown factory bindings and helpers required by synthetic multi-return calls', async () => {
  const result = decompile(original, { keepEntry: true, keepTamper: true, keepFloats: true });
  assert.equal(result.valid, true);
  assert.match(result.code, /candidate_entry\(__herc_ambiguous_empty/);
  assert.match(result.code, /local __herc_values/);
  assert.doesNotMatch(result.code, /unknown empty value.*replaced/);
  assert.doesNotMatch(result.code, /'__herc_values' is used.*never defined/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  const harness = `local log = {}
local function produce() table.insert(log, "produce"); return "a", nil, "c" end
local function sink(...) table.insert(log, "count:" .. select("#", ...)); table.insert(log, tostring(select(3, ...))) end
local function factoryBefore()\n${original}\nreturn candidate_entry\nend
local function factoryAfter()\n${result.code}\nreturn candidate_entry\nend
local expected = factoryBefore()("unknown", select, table.unpack)()
local first = table.concat(log, "|")
table.clear(log)
local actual = factoryAfter()("unknown", select, table.unpack)()
assert(actual == expected and table.concat(log, "|") == first)
assert(first == "produce|count:3|c")`;
  try { await state.loadstring(harness, '=trusted-hercules-candidate', true)(); }
  finally { state.destroy(); }
});

test('does not rewrite explicit self into a colon call when a metamethod mutates the receiver', async () => {
  const source = `local function candidate_entry(__herc_ambiguous_empty)
return function()
  local receiver
  local replacement = {}
  receiver = setmetatable({}, {__index = function()
    receiver = replacement
    return function(self) return self == replacement end
  end})
  return receiver.foo(receiver)
end
end`;
  const result = decompile(source, { keepEntry: true, keepTamper: true, keepFloats: true });
  assert.equal(result.valid, true);
  assert.doesNotMatch(result.code, /:foo\(/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  const harness = `local function before()\n${source}\nreturn candidate_entry\nend
local function after()\n${result.code}\nreturn candidate_entry\nend
assert(before()(nil)() == true)
assert(after()(nil)() == true)`;
  try { await state.loadstring(harness, '=trusted-metamethod-candidate', true)(); }
  finally { state.destroy(); }
});

test('already-guessed values are never claimed to be recovered', async t => {
  const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
  const { decompile: runPlugin } = require('../src/decomplier');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hercules-guessed-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  await fs.writeFile(input, '-- UNVERIFIED HERCULES CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- unknown empty value was replaced by "" - this is a guess\nprint("")\n');
  const result = await runPlugin(input, output, { tmpDir: dir, timeoutMs: 30000 });
  assert.equal(result.mode, 'candidate');
  assert.match(await fs.readFile(output, 'utf8'), /Earlier stage guessed an unknown empty value; it cannot be recovered/);
});
