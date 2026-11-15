'use strict';
// Tests for data-flow engine: copy propagation, dead store elimination,
// numeric type inference, and redundant-or-nil elimination.
const assert = require('assert');
const { E, render } = require('../clyde/luaemit.js');
const { optimizeScope, analyzeNumericTypes, dropDeadStores, propagateCopies } = require('../clyde/dataflow.js');
const { improve, eliminateRedundantOrNil, reconstructArithmetic } = require('../clyde/quality.js');

const name = E.name;
const num = E.num;
const str = E.str;
const table = E.table;
const func = E.func;
const index = E.index;
const method = E.method;
const call = E.call;
const bin = E.bin;

// ----- Helpers -----

function assign(target, value) {
  return { k: 'assign', targets: [target], values: [value] };
}

function local(names, values) {
  return { k: 'local', names, values: values || [] };
}

// ----- Dead Store Elimination -----

{
  const ast = [
    local(['v0'], [num(1)]),
    assign(name('v1'), num(2)),  // v1 never read -> dead store
    { k: 'return', values: [name('v0')] },
  ];
  const out = dropDeadStores(ast);
  assert.strictEqual(out.length, 2, 'dead store should be removed');
  assert.ok(out.every(s => !(s.k === 'assign' && s.targets[0] && s.targets[0].n === 'v1')),
    'v1 assignment should be gone');
  console.log('Dead store elimination: OK');
}

{
  // Pure value required: v1 = f() has side effects, should NOT be removed
  const ast = [
    assign(name('v1'), call(name('f'), [])),
    { k: 'return', values: [num(1)] },
  ];
  const out = dropDeadStores(ast);
  assert.strictEqual(out.length, 2, 'side-effecting store should be kept');
  console.log('Dead store preserves side effects: OK');
}

// ----- Copy Propagation (name-to-name) -----

{
  const ast = [
    local(['v0'], [num(1)]),
    assign(name('v1'), name('v0')),  // v1 = v0, copy
    { k: 'return', values: [name('v1')] },
  ];
  const result = propagateCopies(ast);
  assert.strictEqual(result.changed, true, 'should detect change');
  // v1 = v0 should be eliminated, return v0 instead of return v1
  const output = render(result.list);
  assert.match(output, /return v0/, 'should return v0 not v1');
  assert.ok(!output.includes('v1 = v0'), 'copy assignment should be gone');
  console.log('Copy propagation (name-to-name): OK');
}

// ----- Copy Propagation (name-to-expression) -----

{
  // t114 = t111.Events; t115 = op68(t114, 1); v116 = t115; v112.Events = v116
  // Should propagate v116 -> t115, then t115 = op68(t114, 1) stays (not pure),
  // then v114 = t111.Events propagates to t115 = op68(t111.Events, 1)
  const ast = [
    local(['t111'], [table([{ key: str('Events'), value: num(5) }])]),
    assign(name('t114'), index(name('t111'), str('Events'))),
    assign(name('t115'), call(name('__clyde_vm_op68'), [name('t114'), num(1)])),
    assign(name('v116'), name('t115')),
    assign(index(name('v112'), str('Events')), name('v116')),
  ];
  const result = propagateCopies(ast);
  const output = render(result.list);
  // v116 should be eliminated, v112.Events = t115
  assert.match(output, /v112\.Events = t115/, 'should propagate v116 to t115');
  assert.ok(!output.includes('v116 = t115'), 'v116 copy should be gone');
  console.log('Copy propagation (eliminates v116): OK');
}

{
  // t114 = t111.Events propagates to t115 = op68(t111.Events, 1)
  const ast = [
    local(['t111'], [table([{ key: str('Events'), value: num(5) }])]),
    assign(name('t114'), index(name('t111'), str('Events'))),
    assign(name('t115'), call(name('__clyde_vm_op68'), [name('t114'), num(1)])),
    { k: 'return', values: [name('t115')] },
  ];
  const result = propagateCopies(ast);
  const output = render(result.list);
  assert.match(output, /__clyde_vm_op68\(t111\.Events, 1\)/,
    'should propagate t114 to t111.Events');
  assert.ok(!output.includes('t114 = t111.Events'), 't114 copy should be gone');
  console.log('Copy propagation (t114 -> t111.Events): OK');
}

// ----- Copy Propagation stops at control-flow boundaries -----

{
  const ast = [
    local(['v0'], [num(1)]),
    assign(name('v1'), name('v0')),
    {
      k: 'if',
      clauses: [{ cond: name('v1'), body: [{ k: 'return', values: [name('v1')] }] }],
      orelse: null,
    },
    { k: 'return', values: [num(0)] },
  ];
  const result = propagateCopies(ast);
  const output = render(result.list);
  // v1 = v0 should still be eliminated (v1 read once in the if condition)
  assert.ok(!output.includes('v1 = v0'), 'copy should be eliminated even before if');
  console.log('Copy propagation respects control flow: OK');
}

// ----- Numeric Type Inference -----

{
  const ast = [
    local(['v0'], [num(1)]),
    assign(name('v1'), name('v0')),
    assign(name('v2'), call(name('__clyde_vm_op68'), [name('v1'), num(2)])),
    { k: 'return', values: [name('v2')] },
  ];
  const numeric = analyzeNumericTypes(ast);
  assert.ok(numeric.has('v0'), 'v0 should be numeric (num literal)');
  assert.ok(numeric.has('v1'), 'v1 should be numeric (copy of v0)');
  assert.ok(numeric.has('v2'), 'v2 should be numeric (arithmetic on numerics)');
  console.log('Numeric type inference: OK');
}

{
  // Property read is NOT provably numeric
  const ast = [
    assign(name('t0'), index(name('obj'), str('Count'))),
    { k: 'return', values: [name('t0')] },
  ];
  const numeric = analyzeNumericTypes(ast);
  assert.ok(!numeric.has('t0'), 't0 should NOT be numeric (property read)');
  console.log('Numeric type rejects property reads: OK');
}

// ----- Arithmetic Reconstruction -----

{
  const ast = [
    local(['v0'], [num(1)]),
    local(['v1'], [num(2)]),
    assign(name('t0'), call(name('__clyde_vm_op68'), [name('v0'), name('v1')])),
    { k: 'return', values: [name('t0')] },
  ];
  const out = reconstructArithmetic(ast);
  const output = render(out);
  assert.match(output, /v0 \+ v1/, 'should reconstruct to v0 + v1');
  assert.ok(!output.includes('__clyde_vm_op68'), 'helper call should be gone');
  console.log('Arithmetic reconstruction (proven numeric): OK');
}

{
  // Unknown operands: should NOT reconstruct
  const ast = [
    assign(name('t0'), call(name('__clyde_vm_op68'), [name('a'), name('b')])),
    { k: 'return', values: [name('t0')] },
  ];
  const out = reconstructArithmetic(ast);
  const output = render(out);
  assert.match(output, /__clyde_vm_op68/, 'helper should remain for unknown operands');
  assert.ok(!output.includes('a + b'), 'should NOT reconstruct');
  console.log('Arithmetic reconstruction (unknown operands): OK');
}

// ----- Redundant Or Nil Elimination -----

{
  const ast = [
    local(['t0'], [table([])]),
    assign(name('v0'), name('t0')),  // v0 = t0 (table copy)
    { k: 'return', values: [bin('or', name('v0'), { k: 'nil' })] },
  ];
  const out = eliminateRedundantOrNil(ast);
  const output = render(out);
  assert.match(output, /return v0/, '(v0 or nil) should become v0');
  assert.ok(!output.includes('or nil'), 'or nil should be gone');
  console.log('Eliminate redundant or nil (table): OK');
}

{
  // Numeric literal is truthy: (0 or nil) -> 0
  const ast = [
    local(['v0'], [num(0)]),
    { k: 'return', values: [bin('or', name('v0'), { k: 'nil' })] },
  ];
  const out = eliminateRedundantOrNil(ast);
  const output = render(out);
  assert.match(output, /return v0/, '(0 or nil) should become v0');
  console.log('Eliminate redundant or nil (number): OK');
}

{
  // game:GetService is non-nil
  const ast = [
    assign(name('svc'), method(name('game'), 'GetService', [str('Players')])),
    { k: 'return', values: [bin('or', name('svc'), { k: 'nil' })] },
  ];
  const out = eliminateRedundantOrNil(ast);
  const output = render(out);
  assert.match(output, /svc/, '(GetService or nil) should become svc');
  console.log('Eliminate redundant or nil (GetService): OK');
}

{
  // Unknown variable: should NOT eliminate
  const ast = [
    { k: 'return', values: [bin('or', name('unknown'), { k: 'nil' })] },
  ];
  const out = eliminateRedundantOrNil(ast);
  const output = render(out);
  assert.match(output, /or nil/, '(unknown or nil) should remain');
  console.log('Eliminate redundant or nil (unknown): OK');
}

// ----- Integrated Pipeline -----

{
  // Full improve pipeline on a copy-chain example
  const ast = [
    local(['t111'], [table([{ key: str('Events'), value: num(5) }])]),
    assign(name('t114'), index(name('t111'), str('Events'))),
    assign(name('t115'), call(name('__clyde_vm_op68'), [name('t114'), num(1)])),
    assign(name('v116'), name('t115')),
    assign(index(name('v112'), str('Events')), name('v116')),
    { k: 'return', values: [name('v112')] },
  ];
  const out = improve(ast);
  const output = render(out);
  // t114 = t111.Events should be propagated, v116 eliminated
  assert.match(output, /__clyde_vm_op68\(t111\.Events, 1\)/, 'chain should collapse');
  assert.ok(!output.includes('v116 ='), 'v116 copy should be gone');
  console.log('Integrated pipeline (copy chain): OK');
}

console.log('\nAll data-flow tests passed!');
