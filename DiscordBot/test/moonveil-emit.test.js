'use strict';

// A lifter is only worth anything if its output behaves like its input. These
// tests lift the 2.0.5 program and then *run* the result: the delivered file has
// to print what the upload printed, or it is not delivered.
//
// They also pin the refusal: an opcode with no emitter rule has to raise, not
// produce a comment that reads like source.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { lift, emitRun, emitInstruction, loopsOf, OPS } = require('../src/moonveil-v2/emit');

const sample = path.join(__dirname, '..', '..', 'MoonVeil', 'samples', '2.0.5-beta-d08ee75a.deob.lua');
const luau = process.env.LUAU_BIN || 'luau';
const hasSample = fs.existsSync(sample);
const hasLuau = !spawnSync(luau, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

test('the emitter knows the opcodes it claims', () => {
  assert.equal(OPS[95], 'MOVE');
  assert.equal(OPS[138], 'FORPREP');
  assert.equal(OPS[122], 'TFORLOOP');
  assert.equal(Object.keys(OPS).length, new Set(Object.values(OPS)).size + 1); // CLOSURE appears twice
});

test('an opcode with no rule is refused, not invented', () => {
  assert.throws(() => emitInstruction({ opcode: 250, index: 1, args: [1, 2] }, new Map()), (error) => {
    assert.equal(error.code, 'LIFT_UNMAPPED');
    assert.equal(error.opcode, 250);
    return true;
  });
});

test('a loop is found by its own pair, not by layout', () => {
  const list = [
    { index: 10, opcode: 138, args: [1, 0, 4] },
    { index: 11, opcode: 95, args: [5, 1] },
    { index: 26, opcode: 48, args: [1, -16, -12] },
  ];
  const loops = loopsOf(list);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].kind, 'numeric');
  assert.deepEqual([loops[0].start, loops[0].end], [1, 2]);
});

test('the lift says what it covers instead of implying it covered everything', (t) => {
  if (!hasSample) return;
  if (!hasLuau) return t.skip('luau is not installed');
  const program = require('../src/moonveil-v2/program').dump(sample, { LUAU_BIN: luau });
  const { coverage } = require('../src/moonveil-v2/emit').liftWithReport(program);
  // Every instruction of the executed path is either emitted or accounted for
  // by the structure; nothing is dropped silently.
  const accounted = coverage.emitted.reduce((sum, entry) => sum + entry.count, 0)
    + coverage.ignored.reduce((sum, entry) => sum + entry.count, 0);
  assert.equal(accounted, coverage.executed);
  // The body holds more than the run reached, and the report says how much.
  assert.ok(coverage.complete >= coverage.executed);
  assert.equal(coverage.unseen, coverage.complete - coverage.executed);
  assert.ok(coverage.ignored.some(entry => entry.opcode === 60), 'the test instruction is accounted for');
});

test('the lifted program is Lua, and it prints what the upload printed', (t) => {
  if (!hasSample) return;
  if (!hasLuau) return t.skip('luau is not installed');
  const program = require('../src/moonveil-v2/program').dump(sample, { LUAU_BIN: luau });
  const source = lift(program);

  // Shape: source, not a machine — no dispatch, no register file left over.
  assert.match(source, /for r1 = 1, 10, 1 do/);
  assert.match(source, /in pairs\(\{ "h", "e", "l", "l", "o" \}\) do/);
  assert.match(source, /print\("hello world!"\)/);
  assert.doesNotMatch(source, /elseif b ==|while true do/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonveil-emit-'));
  try {
    const liftedPath = path.join(dir, 'lifted.lua');
    fs.writeFileSync(liftedPath, `${source}\n`);
    const original = spawnSync(luau, [sample], { encoding: 'utf8', timeout: 120000 });
    const produced = spawnSync(luau, [liftedPath], { encoding: 'utf8', timeout: 120000 });
    assert.equal(produced.status, 0, produced.stderr);
    assert.equal(produced.stdout, original.stdout);
    assert.match(produced.stdout, /hello world!/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
