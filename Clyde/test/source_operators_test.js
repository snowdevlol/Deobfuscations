'use strict';
// Only trusted synthetic programs execute here. The protected payload is never run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { renderHelpers } = require('../clyde/inner_vm/arithmetic');
const { sourceOperators } = require('../clyde/source-operators');
const { validateLift } = require('../clyde/inner_vm/validate');
const { OPS } = require('../clyde/inner_vm/arithmetic');
const ids = Object.values(OPS).map(([id]) => id);
for (const mode of ['live', 'captured']) {
  const header = renderHelpers(new Set(ids), mode, []);
  const body = `local x = 9
local s = "__clyde_vm_op69(should_not_change, 1)" -- __clyde_vm_op70(a,b)
local function calculate(a, b, c)
  return __clyde_vm_op69(a + 1, __clyde_vm_op70(b, c)),
         __clyde_vm_op71(a, b), __clyde_vm_op72(a, b),
         __clyde_vm_op73(a, b), __clyde_vm_op74("N", b),
         __clyde_vm_op75(a, b), __clyde_vm_op68(a, b)
end
return calculate(x, 2, 3), s
`;
  const result = sourceOperators(header + body);
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.calls, 8);
  assert.ok(validateLift(result.output).ok);
  assert.doesNotMatch(result.output, /local function __clyde_vm/);
  assert.match(result.output, /\(a \+ 1 - \(b \* c\)\)/);
  assert.match(result.output, /\(a \/\/ b\)/);
  assert.match(result.output, /"__clyde_vm_op69\(should_not_change, 1\)"/);
  assert.match(result.output, /-- __clyde_vm_op70\(a,b\)/);
  for (const suffix of [
    'local function f(__clyde_vm_op69) return __clyde_vm_op69(1,2) end\nreturn f',
    '__clyde_vm_op69 = function() return 1 end\nreturn __clyde_vm_op69(1,2)',
    'local f = __clyde_vm_op69\nreturn f(1,2)',
    'return __clyde_vm_op69(1)',
    'return __clyde_vm_op69(1,2,3)',
    '__clyde_vm_op69(1,2)\nreturn 0', // an arithmetic expression is not a statement
    'return (',
  ]) {
    const source = header + suffix;
    const failed = sourceOperators(source);
    assert.equal(failed.changed, false, suffix);
    assert.equal(failed.output, source);
  }
  const modified = header.replace('return a - b', 'return a + b') + 'return __clyde_vm_op69(2,1)';
  assert.equal(sourceOperators(modified).changed, false, 'unrecognized helper definitions must never be rewritten');
  assert.equal(sourceOperators('local function __clyde_vm_op69(a,b) return a*b end\nreturn __clyde_vm_op69(2,3)').changed, false);
}

// Older readable lifts use a watermark and expanded helper formatting. Match
// the helper AST, not exact whitespace, while preserving the watermark.
const legacy = `-- Decompiler By MooNard
local __clyde_vm_type, __clyde_vm_pcall, __clyde_vm_getmetatable, __clyde_vm_rawget, __clyde_vm_floor = type, pcall, getmetatable, rawget, math.floor
local function __clyde_vm_getmm(obj, name)
  local ok, mt = __clyde_vm_pcall(__clyde_vm_getmetatable, obj)
  if ok and mt and __clyde_vm_type(mt) == "table" then
    return __clyde_vm_rawget(mt, name)
  end
  return nil
end
local function __clyde_vm_op69(a, b)
  if __clyde_vm_type(a) == "number" and __clyde_vm_type(b) == "number" then
    return a - b
  end
  local mm = __clyde_vm_getmm(a, "__sub") or __clyde_vm_getmm(b, "__sub")
  if mm then
    return mm(a, b)
  end
  return a - b
end
return __clyde_vm_op69(5, 2)
`;
const legacyResult = sourceOperators(legacy);
assert.equal(legacyResult.changed, true, legacyResult.reason);
assert.equal(legacyResult.calls, 1);
assert.ok(legacyResult.output.startsWith('-- Decompiler By MooNard\n'));
assert.doesNotMatch(legacyResult.output, /__clyde_vm_(?:getmm|op69|type|pcall|getmetatable|rawget|floor)/);
assert.ok(validateLift(legacyResult.output).ok);

if (process.env.LUAU_EXECUTABLE) {
  const header = renderHelpers(new Set([69, 70]), 'captured', []);
  const source = header + `
local trace = {}
local function nextValue(n) table.insert(trace, n); return n end
local result = __clyde_vm_op69(nextValue(9), __clyde_vm_op70(nextValue(2), nextValue(3)))
local a = setmetatable({}, {__sub = function() return 'native' end,
  __metatable = {__sub = function() return 'vm-proxy' end}})
return result, table.concat(trace, ','), __clyde_vm_op69(a, 1)
`;
  const converted = sourceOperators(source);
  assert.equal(converted.changed, true, converted.reason);
  const harness = `local function exact()\n${source}\nend\nlocal function restored()\n${converted.output}\nend\n` +
    `local a,b,c = exact(); local x,y,z = restored()\n` +
    `assert(a == 3 and x == a and b == '9,2,3' and y == b)\n` +
    `assert(c == 'vm-proxy' and z == 'native', 'known protected-metatable difference')\n`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-native-'));
  try {
    const file = path.join(dir, 'trusted.luau'); fs.writeFileSync(file, harness);
    const result = spawnSync(process.env.LUAU_EXECUTABLE, [file], { encoding:'utf8', timeout:10000 });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
}
console.log('Source operator reconstruction: OK' + (process.env.LUAU_EXECUTABLE ? ' (Luau comparisons)' : ''));

// Real fixture through CLI default source mode, exact-arithmetic mode and raw mode.
// The protected input is decoded statically and never executed.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-source-cli-'));
  try {
    const cli = path.join(__dirname, '../cli.js');
    const fixture = path.join(__dirname, 'fixtures/stack-v2-attached-maximum.lua');
    const out = path.join(dir, 'out.lua');
    const run = extra => spawnSync(process.execPath, [cli, fixture, '-o', out, ...extra], {encoding:'utf8', timeout:30000});
    const native = run([]); assert.equal(native.status, 0, native.stderr);
    const nativeSource = fs.readFileSync(out, 'utf8');
    assert.match(native.stdout, /CLYDE_REVIEW_V1:[^\n]*native/);
    assert.match(nativeSource, /^-- Decompiler By MooNard\n-- Source-oriented arithmetic:/);
    assert.doesNotMatch(nativeSource, /__clyde_vm_op\d+|__clyde_vm_getmm/);
    const compatibility = run(['--source-operators']); assert.equal(compatibility.status, 0, compatibility.stderr);
    assert.equal(fs.readFileSync(out, 'utf8'), nativeSource);
    const exact = run(['--vm-exact']); assert.equal(exact.status, 0, exact.stderr);
    const exactSource = fs.readFileSync(out, 'utf8');
    assert.match(exactSource, /local function __clyde_vm_op\d+/);
    assert.doesNotMatch(exactSource, /Source-oriented arithmetic:/);
    const raw = run(['--no-restore']); assert.equal(raw.status, 0, raw.stderr);
    assert.equal(fs.readFileSync(out, 'utf8'), require('../clyde_static_deob').deobfuscateClyde(fs.readFileSync(fixture, 'utf8')).output);
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
}
