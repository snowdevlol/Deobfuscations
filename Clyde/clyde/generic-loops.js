'use strict';

const { decode, JUMP_ARG } = require('./cfg.js');
const { bodyStackEffect } = require('./numeric-loops.js');

// Lower a sealed TFOR loop only after proving, on every reachable body path,
// that the iterator triple is never touched and every back edge is balanced.
// Conditional branches and continue edges are supported; breaks, returns,
// nested loop opcodes and incompatible stack joins remain conservative.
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
    const start = i + 1, backIdx = exitIdx - 1;
    const depths = new Map(), pending = [[start, n]];
    while (pending.length) {
      const [at, depth] = pending.pop();
      if (at === backIdx) { if (depth !== 0) return null; continue; }
      if (at < start || at >= backIdx) return null;
      if (depths.has(at)) { if (depths.get(at) !== depth) return null; continue; }
      depths.set(at, depth);
      const inst = ins[at];
      if (inst.op === 32 || inst.op === 33) {
        const nextDepth = depth - (inst.op === 33 ? 1 : 0);
        if (nextDepth < 0) return null;
        const target = byPos.get(inst.args[0]);
        if (target === i) { if (nextDepth !== 0) return null; }
        else {
          if (target === undefined || target < start || target > backIdx) return null;
          pending.push([target, nextDepth]);
        }
        if (inst.op === 33) pending.push([at + 1, nextDepth]);
      } else {
        const effect = bodyStackEffect(inst);
        if (!effect || depth < effect[0]) return null;
        pending.push([at + 1, depth + effect[1]]);
      }
    }
    loops.push({ head: head.pos, cleanup: cleanup.pos, back: back.pos, n });
    i = exitIdx;
  }
  if (!loops.length) return null;
  if (loops.length > 1024) return null;
  for (const inst of ins) {
    const ai = JUMP_ARG[inst.op];
    if (ai === undefined) continue;
    const target = inst.args[ai];
    // No branch from within a body may bypass the proven cleanup/stack shape.
    let lo = 0, hi = loops.length;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (loops[mid].head < inst.pos) lo = mid + 1; else hi = mid; }
    const sourceLoop = loops[lo - 1];
    if (sourceLoop && inst.pos <= sourceLoop.back &&
        (target < sourceLoop.head || target >= sourceLoop.cleanup)) return null;
    let low = 0, high = loops.length;
    while (low < high) { const mid = (low + high) >>> 1; if (loops[mid].head <= target) low = mid + 1; else high = mid; }
    const L = loops[low - 1];
    if (L && target <= L.cleanup) {
      const fromBody = inst.pos > L.head && inst.pos <= L.back;
      // Never admit an external jump into a loop, a body jump to cleanup, or
      // nested loop instructions. Body head/continue edges were stack-checked.
      const internal = fromBody && (inst.op === 32 || inst.op === 33) && target < L.cleanup;
      if (!(inst.pos === L.head && target === L.cleanup) && !internal) return null;
    }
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
