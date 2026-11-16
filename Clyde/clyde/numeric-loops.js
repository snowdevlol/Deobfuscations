'use strict';

const { decode, JUMP_ARG } = require('./cfg.js');

function bodyStackEffect(instruction) {
    const op = instruction.op, a = instruction.args;
    if (op === 0) return [0, 0];
    if ([1, 2, 3, 4, 5, 7, 27, 35, 37].includes(op)) return [0, 1];
    if ([6, 8, 38].includes(op)) return [1, -1];
    if (op >= 9 && op <= 23) return [2, -1];
    if ([24, 25, 26].includes(op)) return [1, 0];
    if (op === 28) return [2, -1];
    if (op === 29) return [3, -3];
    if (op === 30 && a[0] >= 0 && a[0] <= 10000) return [a[0] + 1, -a[0]];
    if (op === 34 && a[0] >= 0 && a[0] <= 10000) return [a[0], -a[0]];
    if (op === 36) return [1, 1];
    if (op === 39 && a[0] >= 0 && a[0] <= 10000 && a[1] >= 0 && a[1] <= 10000) return [a[0] + 1, a[1] - a[0] - 1];
    if (op === 40 && a[0] >= 0 && a[0] <= 10000) return [0, a[0]];
    if (op === 44 && a[0] > 0 && a[0] <= 10000) return [a[0], 1 - a[0]];
    if (op === 45 && a[0] >= 0 && a[0] <= 10000) return [0, a[0]];
    if (op === 48) return [2, -1];
    if (op === 51) return [2, 0];
    return null;
}

// Recognize a sealed numeric loop whose control triple stays untouched under
// an otherwise balanced, straight-line body. Lower it into regular branches
// and fresh local slots. More complicated loops are left for the caller to
// reject, not guessed. The VM's ordered comparisons are preserved, including
// their behavior for NaN and for a zero step.
function lowerNumericLoops(code, constants, protos, argcMap) {
  const dec = decode(code, argcMap);
  if (!dec) return null;
  const ins = dec.instrs;
  const byPos = dec.byPos;
  const loops = [];
  for (let i = 0; i < ins.length; i++) {
    if (ins[i].op !== 42) continue;
    const prep = ins[i], exitIdx = byPos.get(prep.args[0]);
    if (exitIdx === undefined || exitIdx <= i + 1) return null;
    const cleanup = ins[exitIdx], loop = ins[exitIdx - 1], body = prep.pos + prep.size;
    if (cleanup.op !== 34 || cleanup.args[0] !== 3 || loop.op !== 43 || loop.args[0] !== body) return null;
    let depth = 0;
    for (let j = i + 1; j < exitIdx - 1; j++) {
      const effect = bodyStackEffect(ins[j]);
      if (!effect || depth < effect[0]) return null;
      depth += effect[1];
    }
    if (depth !== 0) return null;
    loops.push({ prep: prep.pos, body, loop: loop.pos, cleanup: cleanup.pos });
    i = exitIdx;
  }
  if (!loops.length) return null;
  if (loops.length > 1024) return null;
  for (const inst of ins) {
    const ai = JUMP_ARG[inst.op];
    if (ai === undefined) continue;
    const target = inst.args[ai];
    // Loop ranges are disjoint and sorted. Find the containing range without
    // multiplying instruction count by loop count on adversarial input.
    let low = 0, high = loops.length;
    while (low < high) { const mid = (low + high) >>> 1; if (loops[mid].prep < target) low = mid + 1; else high = mid; }
    const L = loops[low - 1];
    if (L && target <= L.cleanup &&
        !(inst.pos === L.prep && target === L.cleanup) &&
        !(inst.pos === L.loop && target === L.body)) return null;
  }
  const lowerable = new Set(loops.flatMap(L => [L.prep, L.loop]));
  if (ins.some(i => (i.op === 42 || i.op === 43) && !lowerable.has(i.pos))) return null;

  // Synthetic slot numbers must not collide with any encoded operand or with
  // child capture bindings, including slots not otherwise read by the parent.
  let max = 0;
  for (const n of code) if (n > max) max = n;
  for (const child of protos || []) for (const u of child.U || []) {
    if (Array.isArray(u) && u[0] === 1 && u[1] > max) max = u[1];
  }
  if (!Number.isSafeInteger(max + loops.length * 4)) return null;
  for (const L of loops) { L.index = ++max; L.limit = ++max; L.step = ++max; L.condition = ++max; }
  const K = constants.concat([0]), zero = K.length - 1;
  const chunks = [], positions = new Map(), patches = [];
  let offset = 0;
  const emit = (...w) => { chunks.push(...w); offset += w.length; };
  const label = name => positions.set(name, offset);
  const branch = (op, destination) => { emit(op, 0); patches.push([offset - 1, destination]); };
  const prepAt = new Map(loops.map(L => [L.prep, L]));
  const loopAt = new Map(loops.map(L => [L.loop, L]));
  const cleanupAt = new Set(loops.map(L => L.cleanup));
  for (const inst of ins) {
    label(inst.pos);
    const prep = prepAt.get(inst.pos), loop = loopAt.get(inst.pos);
    if (prep) {
      const neg = 'prep-neg-' + prep.prep, join = 'prep-join-' + prep.prep;
      emit(6, prep.step, 6, prep.limit, 6, prep.index);
      emit(5, prep.step, 4, zero, 21); branch(33, neg);
      emit(5, prep.index, 5, prep.limit, 20, 6, prep.condition); branch(32, join);
      label(neg);
      emit(5, prep.index, 5, prep.limit, 18, 6, prep.condition);
      label(join);
      emit(5, prep.condition, 24); branch(33, prep.cleanup);
    } else if (loop) {
      const neg = 'loop-neg-' + loop.loop, join = 'loop-join-' + loop.loop;
      emit(5, loop.index, 5, loop.step, 9, 6, loop.index);
      emit(5, loop.step, 4, zero, 21); branch(33, neg);
      emit(5, loop.index, 5, loop.limit, 19, 6, loop.condition); branch(32, join);
      label(neg);
      emit(5, loop.index, 5, loop.limit, 21, 6, loop.condition);
      label(join);
      emit(5, loop.condition); branch(33, loop.cleanup); branch(32, loop.body);
    } else if (!cleanupAt.has(inst.pos)) {
      emit(inst.op);
      const ai = JUMP_ARG[inst.op];
      inst.args.forEach((arg, i) => { emit(i === ai ? 0 : arg); if (i === ai) patches.push([offset - 1, arg]); });
    }
  }
  label(code.length);
  for (const [at, destination] of patches) {
    if (!positions.has(destination)) return null;
    chunks[at] = positions.get(destination);
  }
  return { code: chunks, K };
}

module.exports = { lowerNumericLoops, bodyStackEffect };
