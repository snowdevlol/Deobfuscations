'use strict';

// `DUP; JMP_F; POP` is folded into an `and`/`or` node by collapse.js, and
// symexec evaluates that node's operand in *pure* mode. VM arithmetic,
// concatenation and calls are statements (for arithmetic, real helper calls),
// and the interpreter only runs them when the guard is truthy. Hoisting them
// out of the operand would execute code the VM might skip, so an operand that
// cannot be emitted as a pure expression must keep its `if` form.
//
// Getting this wrong surfaced as:
//   symexec: VM arithmetic in a pure expression   (stage symbolic-execution)
// on otherwise healthy Maximum and Normal samples.
const assert = require('assert');
const test = require('node:test');
const { decode, buildCFG } = require('../clyde/cfg.js');
const { toWorking, simplify } = require('../clyde/collapse.js');
const { execBlock } = require('../clyde/symexec.js');

const K = [1, 2];
const probeCtx = { K, arithmeticMode: 'captured' };

function collapsedNodes(words) {
  const blocks = simplify(toWorking(buildCFG(decode(words))), probeCtx);
  const nodes = [];
  for (const b of blocks) {
    if (!b) continue;
    for (const i of b.instrs) if (i.op === -1) nodes.push(i);
  }
  return nodes;
}

// Layout (word offsets shown for the 3-operand cases):
//   0 PUSH_K, 2 DUP, 3 JMP_F target, 5 POP 1, 7.. operand, (POP 1), RETURN 0
// The guard must land *after* the operand so the operand only runs when the
// guard is truthy - that is exactly why it cannot be hoisted into a pure
// expression.
function program(operand, jumpTo) {
  return [4, 0, 36, 33, jumpTo, 34, 1, ...operand, 34, 1, 31, 0];
}

test('an arithmetic operand is not folded into an and/or expression', () => {
  // arithmetic (op 68) pushes a helper call -> not a pure expression
  const nodes = collapsedNodes(program([4, 0, 4, 1, 68], 12));
  assert.strictEqual(nodes.length, 0, 'arithmetic operand must keep its if form');
});

test('a comparison operand is still folded, the optimisation is preserved', () => {
  // GT (op 20) is a pure comparison, so the and/or form is valid and valuable
  const nodes = collapsedNodes(program([4, 0, 4, 1, 20], 12));
  assert.strictEqual(nodes.length, 1, 'pure operands must still collapse');
  assert.strictEqual(nodes[0].logic, 'and');
});

test('the pure probe agrees with the evaluator instead of guessing', () => {
  const probe = () => ({
    K, arithmeticMode: 'captured', arithmeticUsed: new Set(),
    fresh: () => 'p', slotName: (i) => 's' + i, upName: (i) => 'u' + i,
    globalRead: () => 'g', closure: () => ({ k: 'nil' }),
  });
  assert.doesNotThrow(() => execBlock(
    [{ op: 4, args: [0], pos: 0 }, { op: 4, args: [1], pos: 1 }, { op: 20, args: [], pos: 2 }],
    probe(), true,
  ));
  assert.throws(
    () => execBlock(
      [{ op: 4, args: [0], pos: 0 }, { op: 4, args: [1], pos: 1 }, { op: 68, args: [], pos: 2 }],
      probe(), true,
    ),
    /pure expression/,
  );
});

test('a call in the operand also keeps its if form', () => {
  // CALL (op 30) is a statement, never a pure expression
  const nodes = collapsedNodes(program([4, 0, 30, 1], 11));
  assert.strictEqual(nodes.length, 0, 'call operand must keep its if form');
});
