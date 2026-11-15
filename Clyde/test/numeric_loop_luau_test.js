'use strict';

// Differential execution of trusted synthetic programs only. This reference
// implements the documented FORPREP/FORLOOP comparisons; it does not execute a
// protected fixture or access Roblox.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decompile } = require('../decompiler.js');

const program = {
  K: [], code: [35, 1, 31, 1], protos: [{ nParams: 4,
    C: [5, 1, 5, 2, 5, 3, 42, 16, 5, 0, 30, 0, 34, 1, 43, 8, 34, 3, 31, 0] }],
};
const result = decompile(program);
assert.strictEqual(result.success, true, result.reason);
if (!process.env.LUAU_EXECUTABLE && !process.env.LUAU_COMPILE_EXECUTABLE) {
  console.log('Numeric-loop differential test: Luau not configured (skipped)');
  process.exit(0);
}
const harness = `
local actual = (function(...)
${result.output}
end)()
local function reference(hit, i, limit, step)
  if step >= 0 then
    if i > limit then return end
  else
    if i < limit then return end
  end
  repeat
    hit()
    i = i + step
    local again
    if step >= 0 then again = i <= limit else again = i >= limit end
  until not again
end
for initial = -4, 4 do
  for limit = -4, 4 do
    for _, step in ipairs({-3, -2, -1, 1, 2, 3}) do
      local a, b = 0, 0
      actual(function() a += 1; assert(a < 100) end, initial, limit, step)
      reference(function() b += 1; assert(b < 100) end, initial, limit, step)
      assert(a == b, string.format("case %d,%d,%d: %d ~= %d", initial, limit, step, a, b))
    end
  end
end
local function trace(run, start, limit, step)
  local events = {}
  local mt = {}
  mt.__lt = function(a, b) table.insert(events, "lt:" .. a.v .. ":" .. b.v); return a.v < b.v end
  mt.__le = function(a, b) table.insert(events, "le:" .. a.v .. ":" .. b.v); return a.v <= b.v end
  mt.__add = function(a, b) table.insert(events, "add:" .. a.v .. ":" .. b); return setmetatable({v = a.v + b}, mt) end
  run(function() table.insert(events, "body") end, setmetatable({v = start}, mt), setmetatable({v = limit}, mt), step)
  return table.concat(events, ",")
end
for _, case in ipairs({{1, 5, 2}, {5, 1, -2}, {2, 1, 2}, {1, 2, -2}}) do
  local a = trace(actual, case[1], case[2], case[3])
  local b = trace(reference, case[1], case[2], case[3])
  assert(a == b, a .. " ~= " .. b)
end
print("numeric loop differential: OK")
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-loop-'));
try {
  const file = path.join(dir, 'trusted.luau');
  fs.writeFileSync(file, harness);
  for (const [executable, args] of [
    [process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file]],
    [process.env.LUAU_EXECUTABLE, [file]],
  ]) {
    if (!executable) continue;
    const run = spawnSync(executable, args, { encoding: 'utf8', timeout: 10000 });
    assert.strictEqual(run.status, 0, run.stderr || run.stdout || String(run.error));
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Numeric-loop Luau differential: OK');
