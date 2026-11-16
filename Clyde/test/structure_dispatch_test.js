'use strict';
// Trusted synthetic canonical bytecode. The reference follows the input graph,
// independently of the structurer, and checks side-effect order and returns.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { decompile } = require('../decompiler');
const { liftProgram: bundledLift } = require('../../Tests/Clyde/deob/clyde/lift2');
const { structure } = require('../clyde/structure');
const { render } = require('../clyde/luaemit');

function program(nodes, tail = false) {
  const C = [], address = [], fixes = [];
  for (let i = 0; i < nodes.length; i++) {
    address[i] = C.length;
    // visit(node), then decide(node) for conditional blocks.
    C.push(5, 0, 4, i, 30, 1, 34, 1);
    const next = nodes[i];
    if (!next.length) C.push(...(tail ? [5, 2, 4, i, 41, 1] : [4, i, 31, 1]));
    else if (next.length === 1) { C.push(32); fixes.push([C.length, next[0]]); C.push(0); }
    else {
      C.push(5, 1, 4, i, 30, 1, 33); fixes.push([C.length, next[1]]); C.push(0, 32);
      fixes.push([C.length, next[0]]); C.push(0);
    }
  }
  for (const [at, target] of fixes) C[at] = address[target];
  return { K: nodes.map((_, i) => i), code: [35, 1, 31, 1], protos: [{ nParams: 3, C }] };
}
const graphs = [
  [[1, 2], [2, 3], [3], []], // Previously: block 3 would have to be emitted twice.
  [[1, 2], [3, 4], [3, 4], [4], []],
  [[1, 2], [2, 3], [1, 3], []], // Overlap with a back edge.
  [[1, 3], [2, 3], [1, 3], []], // Structured loop, no fallback required.
];
const sources = [];
for (const graph of graphs) for (const tail of [false, true]) {
  const p = program(graph, tail);
  const result = decompile(p);
  assert.equal(result.success, true, result.reason);
  const bundled = bundledLift({ K: p.K, code: p.code, protos: p.protos, jumpKey: 0, ctxBits: null });
  assert.ok(!bundled.bad, bundled.diagnostic && bundled.diagnostic.reason);
  assert.equal(bundled.out, result.output, 'bundled and production lifters diverged');
  sources.push(result.output);
}
assert.match(sources[0], /while true do/, 'overlapping graph must use dispatcher');

// A captured local is closed on only one edge of an overlapping region.
function assemble(items) {
  const labels = new Map(); let at = 0;
  for (const item of items) if (typeof item === 'string') labels.set(item, at); else at += item.length;
  return items.flatMap(item => typeof item === 'string' ? [] : item.map(x => {
    if (typeof x !== 'string') return x;
    assert.ok(labels.has(x), x); return labels.get(x);
  }));
}
const closureProgram = { K: [9], code: [35, 1, 31, 1], protos: [{ nParams: 4,
  P: [{ U: [[1, 2]], C: [37, 0, 31, 1] }], C: assemble([
    [35,1], [6,4], [5,0], [33,'two'], [32,'one'],
    'one', [49,2], [5,1], [33,'end'], [32,'two'],
    'two', [5,3], [30,0], [34,1], [32,'end'], 'end', [4,0], [6,2], [5,4], [35,1], [31,2],
  ]) }] };
const closureResult = decompile(closureProgram);
assert.equal(closureResult.success, true, closureResult.reason);
assert.match(closureResult.output, /while true do/);
const bundledClosure = bundledLift({ K: closureProgram.K, code: closureProgram.code,
  protos: closureProgram.protos, jumpKey: 0, ctxBits: null });
assert.ok(!bundledClosure.bad, bundledClosure.bad);
assert.equal(bundledClosure.out, closureResult.output);


// A dispatcher must not fabricate values for a stack crossing block edges.
let n = 0;
const ctx = { K: [], fresh: p => p + n++, slotName: i => 'v' + i, upName: i => 'u' + i,
  globalRead: name => ({ k: 'name', n: name }), capturedNames: new Set() };
const instr = (op, ...args) => ({ op, args });
const blocks = [
  { id: 0, kind: 'cond', succs: [1, 2], instrs: [instr(2), instr(2), instr(33, 0)] },
  { id: 1, kind: 'cond', succs: [2, 3], instrs: [instr(2), instr(33, 0)] },
  { id: 2, kind: 'jmp', succs: [3], instrs: [instr(32, 0)] },
  { id: 3, kind: 'ret', succs: [], instrs: [instr(31, 0)] },
];
assert.throws(() => structure(blocks, ctx), /safe cross-block lifting is unavailable/);
const needsStack = blocks.map(b => ({ ...b, instrs: b.instrs.slice() }));
needsStack[0].instrs = [instr(2), instr(33, 0)];
needsStack[1].instrs = [instr(34, 1), instr(2), instr(33, 0)];
assert.throws(() => structure(needsStack, ctx), /needs values carried on the VM stack/);

// Compile and run at the supported limit: a flat 2048-way elseif exceeds
// Luau's compiler recursion limit even though the CFG itself is valid.
function chain(size) {
  return Array.from({ length: size }, (_, i) => ({ id: i,
    kind: i === size - 1 ? 'ret' : 'jmp', succs: i === size - 1 ? [] : [i + 1],
    instrs: i === size - 1 ? [instr(31, 0)] : [instr(32, 0)] }));
}
const largeCtx = () => ({ fresh: () => 't0', capturedNames: new Set() });
const large = render(structure(chain(2048), largeCtx()));
assert.throws(() => structure(chain(2049), largeCtx()), /dispatcher exceeds 2048/);


if (!process.env.LUAU_EXECUTABLE) {
  console.log('Structure dispatcher tests: OK (Luau runtime differential skipped; set LUAU_EXECUTABLE)');
  process.exit(0);
}
const graphLua = graphs.map(g => '{' + g.map(row => '{' + row.join(',') + '}').join(',') + '}').join(',');
const harness = `
local functions = {${sources.map(src => `(function() ${src} end)()`).join(',\n')}}
local graphs = {${graphLua}}
for gi, graph in ipairs(graphs) do
  for tail = 0, 1 do
    local actual = functions[(gi - 1) * 2 + tail + 1]
    for mask = 0, 31 do
      local function setup()
        local events, counts = {}, {}
        local function visit(i) table.insert(events, 'v' .. i) end
        local function decide(i)
          counts[i] = (counts[i] or 0) + 1
          table.insert(events, 'd' .. i)
          -- Force termination after at most two visits to any condition.
          return counts[i] < 3 and math.floor(mask / 2^i) % 2 == 1
        end
        local function finish(i) table.insert(events, 't' .. i); return i, false, 'tail' end
        return events, visit, decide, finish
      end
      local a, visit, decide, finish = setup()
      local x, y, z = actual(visit, decide, finish)
      local b, v, d, f = setup()
      local at, steps = 0, 0
      while true do
        steps = steps + 1; assert(steps < 100, 'reference did not terminate')
        v(at)
        local row = graph[at + 1]
        if #row == 0 then
          if tail == 1 then
            local rx, ry, rz = f(at); assert(x == rx and y == ry and z == rz)
          else assert(x == at and y == nil and z == nil) end
          break
        end
        if #row == 1 then at = row[1] elseif d(at) then at = row[1] else at = row[2] end
      end
      assert(table.concat(a, ',') == table.concat(b, ','), 'trace mismatch graph ' .. gi .. ' mask ' .. mask)
    end
  end
end
local closure = (function() ${closureResult.output} end)()
for _, a in ipairs({true, false}) do
  for _, b in ipairs({true, false}) do
    local calls = 0
    local old, new = closure(a, b, 4, function() calls += 1 end)
    assert(calls == ((not a or b) and 1 or 0))
    assert(old() == (a and 4 or 9) and new() == 9, 'captured local close')
  end
end
print('dispatcher runtime differential: OK')`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-dispatch-'));
try {
  const file = path.join(dir, 'test.luau');
  fs.writeFileSync(file, harness + ';\n(function()\n' + large + '\nend)()\n');
  const run = spawnSync(process.env.LUAU_EXECUTABLE, [file], { encoding: 'utf8', timeout: 15000 });
  assert.equal(run.status, 0, run.stderr || run.stdout || String(run.error));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Structure dispatcher tests and Luau differential: OK');
