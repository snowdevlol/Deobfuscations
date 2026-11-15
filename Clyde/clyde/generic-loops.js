'use strict';

const { decode, JUMP_ARG } = require('./cfg.js');
const { bodyStackEffect } = require('./numeric-loops.js');

// Lower a sealed TFOR loop when the body consumes its fixed results, leaves
// the iterator triple untouched, and branches only at its final back edge.
// Other stack/CFG shapes remain unsupported, rather than being guessed.
function lowerGenericLoops(code, protos) {
  const dec = decode(code);
  if (!dec) return null;
  const ins = dec.instrs, byPos = dec.byPos, loops = [];
  for (let i = 0; i < ins.length; i++) {
    if (ins[i].op !== 53) continue;
    const head = ins[i], n = head.args[0], exitIdx = byPos.get(head.args[1]);
    if (!Number.isInteger(n) || n < 1 || n > 100 || exitIdx === undefined || exitIdx <= i + 1) return null;
    const cleanup = ins[exitIdx], back = ins[exitIdx - 1];
    if (cleanup.op !== 34 || cleanup.args[0] !== n + 3 || back.op !== 32 || back.args[0] !== head.pos) return null;
    let depth = n;
    for (let j = i + 1; j < exitIdx - 1; j++) {
      const effect = bodyStackEffect(ins[j]);
      if (!effect || depth < effect[0]) return null;
      depth += effect[1];
    }
    if (depth !== 0) return null;
    loops.push({ head: head.pos, cleanup: cleanup.pos, back: back.pos, n });
    i = exitIdx;
  }
  if (!loops.length) return null;
  if (loops.length > 1024) return null;
  for (const inst of ins) {
    const ai = JUMP_ARG[inst.op];
    if (ai === undefined) continue;
    const target = inst.args[ai];
    let low = 0, high = loops.length;
    while (low < high) { const mid = (low + high) >>> 1; if (loops[mid].head <= target) low = mid + 1; else high = mid; }
    const L = loops[low - 1];
    if (L && target <= L.cleanup &&
        !(inst.pos === L.head && target === L.cleanup) &&
        !(inst.pos === L.back && target === L.head)) return null;
  }
  const handled = new Set(loops.map(L => L.head));
  if (ins.some(i => i.op === 53 && !handled.has(i.pos))) return null;
  let max = 0;
  for (const n of code) if (n > max) max = n;
  for (const child of protos || []) for (const u of child.U || []) {
    if (Array.isArray(u) && u[0] === 1 && u[1] > max) max = u[1];
  }
  const needed = loops.reduce((sum, L) => sum + 3 + L.n, 0);
  if (!Number.isSafeInteger(max + needed)) return null;
  for (const L of loops) {
    L.iter = ++max; L.state = ++max; L.control = ++max;
    L.results = Array.from({ length: L.n }, () => ++max);
  }
  const chunks = [], positions = new Map(), patches = [];
  let offset = 0;
  const emit = (...w) => { chunks.push(...w); offset += w.length; };
  const branch = (op, dest) => { emit(op, 0); patches.push([offset - 1, dest]); };
  const headAt = new Map(loops.map(L => [L.head, L]));
  const cleanupAt = new Set(loops.map(L => L.cleanup));
  for (const inst of ins) {
    const loop = headAt.get(inst.pos);
    if (loop) {
      // Only the initial fall-through executes these stores. The backward jump
      // lands after them so the saved iterator state persists between rounds.
      emit(6, loop.control, 6, loop.state, 6, loop.iter);
      positions.set(inst.pos, offset);
      emit(5, loop.iter, 5, loop.state, 5, loop.control, 39, 2, loop.n);
      for (let j = loop.n - 1; j >= 0; j--) emit(6, loop.results[j]);
      emit(5, loop.results[0], 1, 17); branch(33, loop.cleanup);
      emit(5, loop.results[0], 6, loop.control);
      for (const slot of loop.results) emit(5, slot);
    } else {
      positions.set(inst.pos, offset);
      if (cleanupAt.has(inst.pos)) continue;
      emit(inst.op);
      const ai = JUMP_ARG[inst.op];
      inst.args.forEach((arg, i) => { emit(i === ai ? 0 : arg); if (i === ai) patches.push([offset - 1, arg]); });
    }
  }
  positions.set(code.length, offset);
  for (const [at, destination] of patches) {
    if (!positions.has(destination)) return null;
    chunks[at] = positions.get(destination);
  }
  return { code: chunks };
}

module.exports = { lowerGenericLoops };
