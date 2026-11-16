'use strict';

// Regression guard for "structure: block N left M value(s) on the stack".
//
// Region emission calls execBlock() once per block with a fresh stack, so a
// block that pushes without consuming used to abort the whole prototype. That
// is how a real Maximum sample died with
//   failed [stack-max-v2, symbolic-execution]: block 3 left 2 value(s)
// even though its strings had already been recovered.
//
// Recovery must keep well-formed blocks untouched.

const test = require('node:test');
const assert = require('node:assert/strict');
const { structure } = require('../clyde/structure.js');

function mkCtx() {
  let n = 0;
  const slots = new Map();
  return {
    K: ['Players', 'RunService'],
    fresh: (p) => p + (n++),
    slotName(s) { if (!slots.has(s)) slots.set(s, this.fresh('v')); return slots.get(s); },
    upName: (i) => `u${i}`,
    globalRead: (name) => ({ k: 'name', n: name }),
    closure: () => ({ k: 'nil' }),
    arithmeticMode: false,
    capturedNames: new Set(),
    captureSlot(s) { return this.slotName(s); },
  };
}

const rets = [
  { id: 1, kind: 'ret', succs: [], instrs: [{ op: 31, args: [0] }] },
  { id: 2, kind: 'ret', succs: [], instrs: [{ op: 31, args: [0] }] },
];

test('a block that leaves values on the stack no longer aborts the lift', () => {
  const blocks = [
    { id: 0, kind: 'cond', succs: [1, 2], instrs: [
      { op: 4, args: [0] },   // PUSH_K "Players"
      { op: 4, args: [1] },   // extra value never consumed
      { op: 33, args: [0] },  // JMP_F
    ] },
    ...rets,
  ];
  const ctx = mkCtx();
  const stmts = structure(blocks, ctx);
  assert.ok(Array.isArray(stmts) && stmts.length > 0, 'must still emit statements');
  assert.equal(ctx.leakedStack, 1, 'the leak is counted for diagnostics');
});

test('the two leaked values seen on Maximum are both recovered', () => {
  const blocks = [
    { id: 0, kind: 'cond', succs: [1, 2], instrs: [
      { op: 4, args: [0] },
      { op: 4, args: [1] },
      { op: 2, args: [] },    // PUSH_TRUE
      { op: 33, args: [0] },
    ] },
    ...rets,
  ];
  const ctx = mkCtx();
  structure(blocks, ctx);
  assert.equal(ctx.leakedStack, 2);
});

test('well-formed blocks leak nothing and emit nothing extra', () => {
  const blocks = [
    { id: 0, kind: 'cond', succs: [1, 2], instrs: [
      { op: 4, args: [0] },
      { op: 33, args: [0] },
    ] },
    ...rets,
  ];
  const ctx = mkCtx();
  const stmts = structure(blocks, ctx);
  assert.equal(ctx.leakedStack, undefined, 'no leak recorded');
  assert.ok(!JSON.stringify(stmts).includes('stack'), 'no synthetic stack locals');
});

test('incoming placeholders are counted even when the emitted code later removes them', () => {
  const blocks = [
    { id: 0, kind: 'cond', succs: [1, 2], instrs: [{op:2,args:[]},{op:33,args:[0]}] },
    { id: 1, kind: 'ret', succs: [], instrs: [{op:34,args:[1]},{op:31,args:[0]}] },
    { id: 2, kind: 'ret', succs: [], instrs: [{op:31,args:[0]}] },
  ];
  const ctx = mkCtx();
  structure(blocks, ctx);
  assert.equal(ctx.missingStack, 1);
});

test('leftover stack values are emitted after their defining temporaries', () => {
  const ctx = mkCtx();
  const { render } = require('../clyde/luaemit');
  const { E } = require('../clyde/luaemit');
  ctx.exec = () => ({ stmts: [{k:'local', names:['t0'], values:[E.num(7)]}],
    stack: [{ e:E.name('t0'), safe:true, multi:false, self:null }], cond:E.bool(true) });
  const result = render(structure([{id:0, kind:'ret', succs:[], instrs:[]}], ctx));
  assert.match(result, /local t0 = 7\nlocal stack\d+ = t0/);
});
