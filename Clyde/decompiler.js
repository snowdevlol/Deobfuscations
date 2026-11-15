'use strict';

// Standalone decompiler for already-decoded Clyde V2 Stack-VM instructions.
// This is not a decompiler for Lua/Luau binary chunks: callers must first
// recover the canonical V2 opcodes and prototypes from the protected script.
const { liftProgram } = require('./clyde/lift2.js');
const { validateLift } = require('./clyde/inner_vm/validate.js');
const { ARGCNT } = require('./clyde/vmspec.js');

const MAX_WORDS = 1_000_000;
const MAX_PROTOTYPES = 512;
const MAX_DEPTH = 6;

function decompile(program) {
  let words = 0, prototypes = 0;
  function pool(values, label) {
    if (!Array.isArray(values)) throw new Error(label + ' must be an array');
    for (const value of values) {
      if (value !== null && typeof value !== 'boolean' && typeof value !== 'string' &&
          !(typeof value === 'number' && Number.isFinite(value))) throw new Error(label + ' has an unsupported constant');
    }
  }
  function chunk(p, depth, root) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('invalid prototype');
    if (depth > MAX_DEPTH) throw new Error('prototype nesting limit exceeded');
    if (!root && ++prototypes > MAX_PROTOTYPES) throw new Error('prototype count limit exceeded');
    const code = root ? p.code : p.C;
    if (!Array.isArray(code)) throw new Error('code must be an array');
    words += code.length;
    if (words > MAX_WORDS) throw new Error('instruction word limit exceeded');
    for (let i = 0; i < code.length;) {
      const op = code[i];
      if (!Number.isInteger(op) || op < 0 || op > 67) throw new Error('invalid canonical opcode at word ' + i);
      if (op === 67) throw new Error('CTX_LOAD must be resolved before canonical decompilation');
      const n = ARGCNT[op] || 0;
      if (i + n >= code.length) throw new Error('truncated instruction at word ' + i);
      for (let j = 1; j <= n; j++) if (!Number.isSafeInteger(code[i + j])) throw new Error('invalid operand at word ' + (i + j));
      i += 1 + n;
    }
    if (root || p.K !== undefined) pool(p.K, 'constant pool');
    if (p.opEncoding !== undefined && p.opEncoding !== 'canonical') throw new Error('expected canonical opcode encoding');
    if (!root && p.nParams !== undefined && (!Number.isInteger(p.nParams) || p.nParams < 0 || p.nParams > 255)) throw new Error('invalid parameter count');
    if (!root && p.U !== undefined) {
      if (!Array.isArray(p.U)) throw new Error('upvalues must be an array');
      for (const u of p.U) if (!Array.isArray(u) || u.length !== 2 || (u[0] !== 0 && u[0] !== 1) || !Number.isSafeInteger(u[1]) || u[1] < 0) throw new Error('invalid upvalue binding');
    }
    const children = root ? p.protos : p.P;
    if (children !== undefined) {
      if (!Array.isArray(children)) throw new Error('prototypes must be an array');
      for (const child of children) chunk(child, depth + 1, false);
    }
  }
  try { chunk(program, 0, true); }
  catch (e) { return { success: false, stage: 'prototype-decode', reason: e.message }; }
  const lifted = liftProgram({ K: program.K, code: program.code, protos: program.protos || [], jumpKey: 0, ctxBits: null });
  if (lifted.bad) return { success: false, ...lifted.diagnostic };
  const valid = validateLift(lifted.out);
  if (!valid.ok) return { success: false, stage: 'output-validation', reason: valid.reason };
  return { success: true, output: lifted.out };
}

module.exports = { decompile };
