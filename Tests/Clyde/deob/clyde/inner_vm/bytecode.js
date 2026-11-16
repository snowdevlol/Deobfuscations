'use strict';
const { ARGCNT } = require('../vmspec.js');
const { JUMP_ARG } = require('../cfg.js');

// Position is the zero-based word offset, not the instruction ordinal. The VM
// computes its per-op context from the Lua instruction pointer (offset + 1).
function decodeCode(words, mapping, opts = {}, prototype = 0) {
  const out = [], boundaries = new Set(), jumps = [];
  if (!Array.isArray(words)) throw Object.assign(new Error('prototype code is not an array'), { stage: 'inner-vm-prototype-decode', prototype });
  for (let pos = 0; pos < words.length;) {
    const at = pos, shuffled = words[pos++];
    let op = mapping[shuffled];
    // A decoy handle (mapped to the -1 sentinel) is not an instruction. Reaching
    // one means the bytecode calls a handler the VM registers but never
    // implements, so decoding would silently drop behaviour. Fail closed and
    // name the handle instead of skipping it.
    if (op === -1) {
      throw Object.assign(new Error(`unmapped shuffled opcode ${shuffled} (decoy handler, not an instruction)`), { stage: 'inner-vm-opcode-map', prototype, pc: at, opcode: shuffled });
    }
    if (op === undefined) {
      // Maximum V2: inline data may appear between instructions. Scan ahead
      // for the next value that maps to a known opcode.
      if (opts.argcMap) {
        let resynced = false;
        for (let skip = 1; skip <= 8 && pos + skip - 1 < words.length; skip++) {
          const nxt = mapping[words[pos + skip - 1]];
          if (nxt !== undefined) {
            pos += skip - 1;
            resynced = true;
            break;
          }
        }
        if (resynced) continue;
      }
      throw Object.assign(new Error(`unmapped shuffled opcode ${shuffled}`), { stage: 'inner-vm-opcode-map', prototype, pc: at, opcode: shuffled });
    }
    boundaries.add(at);
    const argc = ARGCNT[op] || 0;
    if (pos + argc > words.length) throw Object.assign(new Error('truncated instruction'), { stage: 'inner-vm-prototype-decode', prototype, pc: at, opcode: shuffled });
    if (op === 67) {
      if (opts.ctxInit === null || opts.ctxInit === undefined || opts.ctxPrime === null || opts.ctxPrime === undefined) throw Object.assign(new Error('CTX_LOAD key not found'), { stage: 'inner-vm-opcode-map', prototype, pc: at, opcode: shuffled });
      const flag = (((opts.ctxInit ^ Math.imul(at + 1, opts.ctxPrime)) >>> 0) >>> 16) & 1;
      op = flag === 0 ? 5 : 4;
    }
    out.push(op);
    for (let i = 0; i < argc; i++) {
      let arg = words[pos++];
      if (!Number.isSafeInteger(arg)) throw Object.assign(new Error('invalid instruction operand'), { stage: 'inner-vm-prototype-decode', prototype, pc: at, opcode: shuffled });
      if (JUMP_ARG[op] === i) { arg = (arg ^ (opts.jumpKey || 0)) >>> 0; jumps.push({ target: arg, pc: at, opcode: shuffled }); }
      out.push(arg);
    }
  }
  boundaries.add(words.length);
  // Build flatPosOfInst: instruction index -> flat position in `out`
  const flatPosOfInst = [];
  let inst = 0;
  for (let pos = 0; pos < out.length;) {
    flatPosOfInst[inst] = pos;
    const op = out[pos];
    const argc = ARGCNT[op] || 0;
    pos += 1 + argc;
    inst++;
  }
  for (const j of jumps) if (!boundaries.has(j.target)) throw Object.assign(new Error(`jump target ${j.target} is not an instruction boundary`), { stage: 'inner-vm-control-flow', prototype, pc: j.pc, opcode: j.opcode });
  return out;
}

module.exports = { decodeCode };
