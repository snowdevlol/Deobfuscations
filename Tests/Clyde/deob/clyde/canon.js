// hey yall :3 (jesus loves u)
'use strict';

const { ARGCNT } = require('./vmspec.js');
const { MAX_INTERNAL } = require('./inner_vm/arithmetic.js');

const JUMP_ARG = { 32: 0, 33: 0, 42: 0, 43: 0, 53: 1 };

function argCount(op, argcMap) {
  if (argcMap && argcMap[op] !== undefined) return argcMap[op];
  return ARGCNT[op] || 0;
}

function rewrite(code, fn, argcMap, flatPosOfInst) {
  const items = [];
  let i = 0;
  while (i < code.length) {
    const op = code[i];
    if (op === undefined || op === null || op < 0) { i++; continue; }
    const n = argCount(op, argcMap);
    if (!Number.isInteger(op)) throw new Error('canon: invalid opcode ' + op + ' at word ' + i);
    if (i + n >= code.length) throw new Error('canon: truncated opcode ' + op + ' at word ' + i);
    const args = code.slice(i + 1, i + 1 + n);
    const rep = fn(op, args, i);
    items.push({ pos: i, words: rep === null ? [op].concat(args) : rep });
    i += 1 + n;
  }

  const map = new Map();
  let np = 0;
  for (const it of items) { map.set(it.pos, np); np += it.words.length; }
  map.set(code.length, np);

  const out = [];
  const fix = [];
  for (const it of items) {
    const base = out.length;
    for (const w of it.words) out.push(w);
    let j = 0;
    while (j < it.words.length) {
      const op = it.words[j];
      const ai = JUMP_ARG[op];
      if (ai !== undefined) fix.push(base + j + 1 + ai);
      j += 1 + argCount(op, argcMap);
    }
  }
  // Build a sorted list of instruction boundary positions for jump target resolution
  const boundaries = [...map.keys()].sort((a, b) => a - b);
  for (const idx of fix) {
    const t = out[idx];
    let resolved = t;
    if (!map.has(t) && flatPosOfInst && flatPosOfInst[t] !== undefined) resolved = flatPosOfInst[t];
    if (!map.has(resolved)) {
      // Jump target is not at an instruction boundary; find the nearest boundary >= target
      // This can happen after compaction shifts positions. Use lower_bound search.
      let lo = 0, hi = boundaries.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (boundaries[mid] < resolved) lo = mid + 1; else hi = mid;
      }
      if (lo < boundaries.length) resolved = boundaries[lo];
      else resolved = boundaries[boundaries.length - 1];
    }
    out[idx] = map.get(resolved);
  }
  return out;
}

function ctxBit(ctxInit, ctxPrime, pos) {
  const m = Math.imul(pos + 1, ctxPrime) >>> 0;
  return (((ctxInit ^ m) >>> 0) >>> 16) & 1;
}

function ctxLoads(code, ctxInit, ctxPrime, argcMap, flatPosOfInst) {
  if (!ctxInit) return code;
  let seen = 0;
  const out = rewrite(code, (op, args, pos) => {
    if (op !== 67) return null;
    seen++;
    return [ctxBit(ctxInit, ctxPrime, pos) === 0 ? 5 : 4, args[0]];
  }, argcMap, flatPosOfInst);
  return seen ? out : code;
}

function ctxLoadsByShape(code, nK, argcMap, flatPosOfInst) {
  const slots = new Set();
  let i = 0, any = false;
  while (i < code.length) {
    const op = code[i];
    if (op === 5 || op === 6) slots.add(code[i + 1]);
    else if (op === 49) slots.add(code[i + 1]);
    else if (op === 67) any = true;
    i += 1 + argCount(op, argcMap);
  }
  if (!any) return code;
  let undecided = 0;
  const out = rewrite(code, (op, args) => {
    if (op !== 67) return null;
    const n = args[0];
    const canK = n >= 0 && n < nK;
    const canL = slots.has(n);
    if (canL && !canK) return [5, n];
    if (canK && !canL) return [4, n];
    undecided++;
    return null;
  }, argcMap, flatPosOfInst);
  return undecided ? null : out;
}

const DEAD_OPS = new Set([0, 64, 65, 66]);

function stripDead(code, argcMap, flatPosOfInst) {
  let any = false;
  for (let i = 0; i < code.length; i += 1 + argCount(code[i], argcMap)) {
    if (DEAD_OPS.has(code[i])) { any = true; break; }
  }
  if (!any) return code;
  return rewrite(code, (op) => (DEAD_OPS.has(op) ? [] : null), argcMap, flatPosOfInst);
}

const ARITH_OF = { 57: 9, 58: 10, 59: 11, 63: 15 };

function expandSuperops(code, argcMap, flatPosOfInst) {
  let any = false;
  for (let i = 0; i < code.length; i += 1 + argCount(code[i], argcMap)) {
    const op = code[i];
    if (ARITH_OF[op] !== undefined || op === 60 || op === 61 || op === 62) { any = true; break; }
  }
  if (!any) return code;
  return rewrite(code, (op, args) => {
    const ar = ARITH_OF[op];
    if (ar !== undefined) return [5, args[0], 5, args[1], ar, 6, args[2]];
    if (op === 62) return [5, args[0], 4, args[1], 9, 6, args[2]];
    if (op === 61) return [5, args[0], 6, args[1]];
    if (op === 60) return [4, args[0], 6, args[1]];
    return null;
  }, argcMap, flatPosOfInst);
}

function decodeJumpTargets(code, jumpKey, argcMap, flatPosOfInst) {
  if (!jumpKey) return code;
  const out = code.slice();
  let i = 0;
  while (i < out.length) {
    const op = out[i];
    const ai = JUMP_ARG[op];
    if (ai !== undefined) out[i + 1 + ai] = (out[i + 1 + ai] ^ jumpKey) >>> 0;
    i += 1 + argCount(op, argcMap);
  }
  return out;
}

function canonicalize(code, opts, argcMap, flatPosOfInst) {
  const o = opts || {};
  let c = code;
  if (o.jumpKey) c = decodeJumpTargets(c, o.jumpKey, argcMap, flatPosOfInst);
  if (o.ctxInit) c = ctxLoads(c, o.ctxInit, o.ctxPrime, argcMap, flatPosOfInst);
  else if (o.nK !== undefined) {
    const byShape = ctxLoadsByShape(c, o.nK, argcMap, flatPosOfInst);
    if (byShape === null) throw new Error('canon: CTX_LOAD without ctx keys');
    c = byShape;
  }
  c = stripDead(c, argcMap, flatPosOfInst);
  c = expandSuperops(c, argcMap, flatPosOfInst);
  return c;
}

function hasMaxOps(code, argcMap, flatPosOfInst) {
  for (let i = 0; i < code.length; i += 1 + argCount(code[i], argcMap)) {
    if (code[i] >= 57) return true;
  }
  return false;
}

module.exports = {
  rewrite, ctxBit, ctxLoads, ctxLoadsByShape, stripDead,
  expandSuperops, decodeJumpTargets, canonicalize, hasMaxOps, JUMP_ARG,
};
