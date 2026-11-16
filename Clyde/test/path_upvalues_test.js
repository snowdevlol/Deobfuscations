'use strict';
// Trusted canonical bytecode only: exercise runtime cell identity, not payloads.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decompile } = require('../decompiler');
const bundledLift = require('../../Tests/Clyde/deob/clyde/lift2').liftProgram;

function assemble(items) {
  const labels = new Map(); let pc = 0;
  for (const item of items) {
    if (typeof item === 'string') labels.set(item, pc);
    else pc += item.length;
  }
  return items.flatMap(item => typeof item === 'string' ? [] : item.map(x => {
    if (typeof x !== 'string') return x;
    assert(labels.has(x), x); return labels.get(x);
  }));
}
const reader = { U: [[1, 0]], C: [37, 0, 31, 1] };
const writer = { U: [[1, 0]], C: [40, 1, 38, 0, 31, 0] };
// The conditional close applies to a parameter. Closures on both sides must
// share if it is not taken, and detach if it is, including writes and false.
const branch = {
  K: [7], code: [35, 1, 31, 1], protos: [{ nParams: 2, P: [reader, writer], C: assemble([
    [35,1],[6,2],[35,2],[6,3], [5,1],[33,'join'], [49,0], 'join',
    [4,0],[6,0], [35,1],[6,4],[35,2],[6,5], [5,2],[5,3],[5,4],[5,5],[5,0],[31,5],
  ]) }],
};
// Repeat a close in a loop. Closures are inserted in a table before closing.
const loopReader = { U: [[1, 4]], C: [37,0,31,1] };
const loop = {
  K: [1], code: [35,1,31,1], protos: [{ nParams: 2, P: [loopReader], C: assemble([
    [27],[6,2], [4,0],[6,3], 'top', [5,3],[5,0],[19],[33,'done'],
    [5,3],[6,4], [5,2],[5,3],[35,1],[29],
    [5,1],[33,'skip'], [49,4], 'skip', [5,3],[4,0],[9],[6,3], [32,'top'],
    'done', [5,2],[31,1],
  ]) }],
};
// A closure and a local value still on the VM stack when CLOSE executes must
// be evaluated first, not after the pointer has been replaced.
const pending = { K: [1, 2], code: [35,1,31,1], protos: [{ nParams: 0, P: [reader], C: assemble([
  [4,0],[6,0], [40,1],[33,'other'],
  [5,0],[35,1], [49,0], [4,1],[6,0], [31,2],
  'other', [5,0],[35,1], [4,1],[6,0], [31,2],
]) }] };
// An intermediate closure forwards two upvalues to a grandchild. Both cells
// must be snapped at the time the intermediate closure is made.
const nested = { K: [1,2,3,4], code: [35,1,31,1], protos: [{ nParams: 1, C: assemble([
  [4,0],[6,1], [4,1],[6,2], [35,1],[6,3], [5,0],[33,'join'],
  [49,1],[49,2], 'join', [4,2],[6,1], [4,3],[6,2], [35,1],[6,4],
  [5,3],[5,4],[31,2],
]), P: [{ U:[[1,1],[1,2]], C:[35,1,31,1], P:[
  { U:[[0,0],[0,1]], C:[37,0,37,1,31,2] },
] }] }] };
// The original conditional-close regression used by the rejection suite.
const original = { K:[1,2], code:[4,0,6,0,35,1,6,1,40,1,33,14,49,0,4,1,6,0,5,1,31,1],
  protos:[reader] };
const programs = [branch, loop, pending, nested, original];
const source = programs.map(p => {
  const result = decompile(p);
  assert.strictEqual(result.success, true, result.reason);
  return result.output;
});
assert.match(source[0], /\[1\]/);
function script(source) { return `
local function branchFactory() ${source[0]} end
local branch = branchFactory()
for _,flag in ipairs({true,false}) do
  local old, oldWrite, new, newWrite, direct = branch(3, flag)
  assert(direct == 7 and new() == 7)
  assert(old() == (flag and 3 or 7))
  oldWrite(9); assert(old() == 9 and new() == (flag and 7 or 9))
  newWrite(false); assert(new() == nil and old() == (flag and 9 or nil))
  newWrite(nil); assert(new() == nil and old() == (flag and 9 or nil))
end
local function loopFactory() ${source[1]} end
local run = loopFactory()
for _,flag in ipairs({true,false}) do
  local t = run(3, flag)
  for i=1,3 do assert(t[i]() == (flag and i or 3)) end
  assert(#run(0, flag) == 0)
end
local function pendingFactory() ${source[2]} end
local pending = pendingFactory()
for _,flag in ipairs({true,false}) do
  local v, f = pending(flag); assert(v == 1 and f() == (flag and 1 or 2))
end
local function nestedFactory() ${source[3]} end
local nested = nestedFactory()
for _,flag in ipairs({true,false}) do
  local old, new = nested(flag)
  local a,b = old()(); local c,d = new()()
  assert(a == (flag and 1 or 3) and b == (flag and 2 or 4))
  assert(c == 3 and d == 4)
end
local function original(...) ${source[4]} end
assert(original(true)() == 1 and original(false)() == 2)
`; }
const bundled = programs.map(p => {
  const r = bundledLift({ K:p.K, code:p.code, protos:p.protos, jumpKey:0, ctxBits:null });
  assert.strictEqual(r.bad, null, r.bad);
  return r.out;
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-upvalues-'));
try {
  const file = path.join(dir, 'trusted.lua');
  let ran = 0;
  for (const outputs of [source, bundled]) {
    fs.writeFileSync(file, script(outputs));
    for (const exe of [process.env.LUAU_EXECUTABLE, process.env.LUA_EXECUTABLE]) {
      if (!exe) continue;
      const r = spawnSync(exe, [file], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(r.status, 0, exe + ': ' + (r.stderr || r.stdout || String(r.error)));
      ran++;
    }
  }
  console.log(ran ? `Path-sensitive upvalues: OK (${ran} runtime(s))` : 'Path-sensitive upvalues: structural checks OK (runtime not configured)');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
