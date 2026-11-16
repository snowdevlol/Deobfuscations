// hey yall :3 (jesus loves u)
'use strict';

const { E, render, isIdent } = require('./luaemit.js');
const { decode, buildCFG, relinearize, dropRedundantJumps } = require('./cfg.js');
const { rewrite, stripDead, expandSuperops, decodeJumpTargets, JUMP_ARG } = require('./canon.js');
const { toWorking, simplify } = require('./collapse.js');
const { structure } = require('./structure.js');
const { resugar, nameCensus, isLocalName, renameAll, mapStmts, mapAllExprs, expandIterPrep } = require('./resugar.js');
const { ARGCNT } = require('./vmspec.js');
const { MAX_INTERNAL } = require('./inner_vm/arithmetic.js');
const { lowerNumericLoops } = require('./numeric-loops.js');
const { lowerGenericLoops } = require('./generic-loops.js');
const { improve } = require('./quality.js');

function argCount(op, argcMap) {
  if (argcMap && argcMap[op] !== undefined) return argcMap[op];
  return ARGCNT[op] || 0;
}

const MAX_CLOSURES = 512;
const MAX_DEPTH = 6;

function remapOps(code, shufMap, argcMap) {
  const out = [];
  const ctxPositions = [];
  let w = 0, p = 0;
  while (p < code.length) {
    const word = p;
    const sOp = code[p++];
    const base = shufMap === null ? sOp : shufMap[sOp];
    if (base === undefined) throw Object.assign(new Error('lift2: proto op ' + sOp + ' not in map at word ' + word), { stage: 'opcode-mapping', pc: word, opcode: sOp });
    // Decoy handles (mapped to the -1 sentinel) read VM state and discard it, so
    // they contribute no instruction. decodeCode() already skips them; skipping
    // here keeps both paths agreeing instead of failing the whole prototype.
    if (base === -1) continue;
    if (base === 67) ctxPositions.push(w);
    const argc = (argcMap && argcMap[base] !== undefined) ? argcMap[base] : (ARGCNT[base] || 0);
    if (p + argc > code.length) throw new Error('lift2: truncated opcode ' + sOp + ' at instruction ' + w);
    out.push(base);
    for (let k = 0; k < argc; k++) out.push(code[p + k]);
    p += argc;
    w++;
  }
  return { remapped: out, ctxPositions };
}

function makeNamer() {
  let n = 0;
  return (prefix) => prefix + (n++);
}

function resolveCtx(code, bits, argcMap, flatPosOfInst, ctxConst) {
  let seen = false;
  for (let i = 0; i < code.length; i += 1 + argCount(code[i], argcMap)) if (code[i] === 67) { seen = true; break; }
  if (!seen) return code;
  if (!bits) {
    if (ctxConst === null || ctxConst === undefined) return null;
    bits = new Map();
  }
  let missing = false;
  const out = rewrite(code, (op, args, pos) => {
    if (op !== 67) return null;
    const b = bits.get(pos);
    if (b === undefined) {
      if (ctxConst === null || ctxConst === undefined) { missing = true; return null; }
      return [ctxConst === 0 ? 5 : 4, args[0]];
    }
    return [b === 0 ? 5 : 4, args[0]];
  }, argcMap, flatPosOfInst);
  return missing ? null : out;
}

function bitsByOffset(code, bits, argcMap) {
  if (!bits) return null;
  const m = new Map();
  let i = 0, w = 0;
  while (i < code.length) {
    if (bits.has(w)) m.set(i, bits.get(w));
    const op = code[i];
    i += 1 + argCount(op, argcMap);
    w++;
  }
  return m;
}

// Validate the decoded stream before any optimizer is allowed to discard
// instructions or rewrite jump offsets. This applies to Normal as well as Max.
// Jump targets may be flat positions (Normal VM) or instruction indices (Max V2);
// flatPosOfInst resolves instruction indices to flat positions when provided.
function validateInstructions(code, argcMap, flatPosOfInst) {
  if (!Array.isArray(code) || !code.length) throw new Error('lift2: empty or invalid bytecode');
  const boundaries = new Set();
  const jumps = [];
  for (let pos = 0; pos < code.length;) {
    const at = pos, op = code[pos++];
    if (op === undefined || op === null) continue; // undefined opcode: skip, keep alignment
    if (!Number.isInteger(op) || op < 0 || op > MAX_INTERNAL) throw new Error('lift2: invalid opcode ' + op + ' at word ' + at);
    boundaries.add(at);
    const n = ARGCNT[op] || 0;
    if (pos + n > code.length) throw new Error('lift2: truncated opcode ' + op + ' at word ' + at);
    for (let i = 0; i < n; i++) {
      const value = code[pos++];
      if (value === undefined || value === null) continue; // undefined operand: skip, keep alignment
      if (!Number.isSafeInteger(value)) throw new Error('lift2: invalid operand at word ' + (pos - 1));
      if (JUMP_ARG[op] === i) jumps.push({ target: value, at });
    }
  }
  boundaries.add(code.length);
  const sortedBoundaries = [...boundaries].sort((a, b) => a - b);
  for (const jump of jumps) {
    let t = jump.target;
    if (argcMap && flatPosOfInst && flatPosOfInst[t] !== undefined) t = flatPosOfInst[t];
    if (!boundaries.has(t)) {
      if (argcMap) {
        // Maximum V2: jump targets may reference instruction indices that
        // don't align with flat positions after compaction. Find nearest
        // instruction boundary >= target.
        let lo = 0, hi = sortedBoundaries.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (sortedBoundaries[mid] < t) lo = mid + 1; else hi = mid;
        }
        if (lo < sortedBoundaries.length) t = sortedBoundaries[lo];
        else t = sortedBoundaries[sortedBoundaries.length - 1];
      } else {
        throw new Error('lift2: jump target ' + jump.target + ' at word ' + jump.at + ' is not an instruction boundary');
      }
    }
  }
}

function canonChunk(code, jumpKey, bits, nK, argcMap, ctxConst) {
  let c = code;
  if (jumpKey) c = decodeJumpTargets(c, jumpKey, argcMap);
  const flatPosOfInst = [];
  let w = 0;
  for (let pos = 0; pos < c.length;) {
    flatPosOfInst[w] = pos;
    pos += 1 + (ARGCNT[c[pos]] || 0);
    w++;
  }
  validateInstructions(c, argcMap, flatPosOfInst);
  const r = resolveCtx(c, bitsByOffset(c, bits, argcMap), argcMap, flatPosOfInst, ctxConst);
  if (r === null) throw new Error('lift2: CTX_LOAD could not be resolved');
  c = stripDead(r, argcMap, flatPosOfInst);
  const flatPosOfInst2 = [];
  let w2 = 0;
  for (let pos = 0; pos < c.length;) {
    flatPosOfInst2[w2] = pos;
    pos += 1 + argCount(c[pos], argcMap);
    w2++;
  }
  c = expandSuperops(c, argcMap, flatPosOfInst2);
  validateInstructions(c, argcMap, flatPosOfInst2);
  return c;
}

function straighten(code, argcMap) {
  const dec = decode(code, argcMap);
  if (!dec) throw new Error('lift2: bytecode did not decode');
  const cfg = buildCFG(dec);
  const lin = relinearize(cfg);
  return dropRedundantJumps(lin);
}

// A conditional close changes the identity of a VM local only on the path
// that executes it. Keep that identity in a mutable cell pointer. Each
// closure snapshots the pointer at creation, while reads/writes in this frame
// use the current pointer. This also handles repeated closes inside loops.
function lowerPathCloses(stmts, ctx, params) {
  const names = new Set();
  function find(list, nested) {
    for (const s of list) {
      if (s.k === 'close' && nested) {
        for (const n of s.names) if (ctx.capturedNames.has(n)) names.add(n);
      } else if (s.k === 'if') {
        for (const c of s.clauses) find(c.body, true);
        if (s.orelse) find(s.orelse, true);
      } else if (Array.isArray(s.body)) find(s.body, true);
    }
  }
  find(stmts, false);
  if (!names.size) return { stmts, init: [] };
  if (names.size > 512) throw new Error('lift2: too many captured upvalue closes');

  const boxes = new Map();
  for (const n of names) {
    const box = ctx.fresh('v');
    boxes.set(n, box);
    ctx.capturedNames.add(box);
  }
  const value = n => E.index(E.name(n), E.num(1));
  // Iteration preparation writes VM slots by name, so expand it before
  // rewriting the resulting reads and writes to cell accesses.
  let list = mapStmts(stmts, s => s.k === 'iterprep' ? expandIterPrep(s, ctx) : null);
  list = mapStmts(list, s => {
    if (s.k === 'close') {
      const out = [];
      const remaining = [];
      for (const n of s.names) {
        if (!boxes.has(n)) { remaining.push(n); continue; }
        const box = boxes.get(n);
        out.push({ k: 'assign', targets: [E.name(box)], values: [E.table([{ key: null, value: value(box) }])] });
      }
      if (remaining.length) out.push(Object.assign({}, s, { names: remaining }));
      return out;
    }
    // These are normally introduced only by resugaring, after this pass.
    // Reject rather than rewrite a lexical binder as an indexed assignment.
    const bound = s.k === 'local' ? s.names : s.k === 'localfunc' ? [s.name]
      : s.k === 'fornum' ? [s.var] : s.k === 'forin' ? s.vars : [];
    if (bound.some(n => boxes.has(n))) throw new Error('lift2: boxed upvalue conflicts with lexical binding');
    return null;
  });

  // Walk functions in full, including nested functions, because a child may
  // forward one of this frame's upvalues to a grandchild. The factory binds a
  // stable pointer, not the mutable pointer variable in the enclosing frame.
  function rewriteClosure(func) {
    const aliases = new Map();
    function rewrite(e) {
      if (e.k === 'name' && boxes.has(e.n)) {
        if (!aliases.has(e.n)) aliases.set(e.n, ctx.fresh('v'));
        return value(aliases.get(e.n));
      }
      if (e.k === 'func') return Object.assign({}, e, { body: mapAllExprs(e.body, rewrite) });
      return null;
    }
    const body = mapAllExprs(func.body, rewrite);
    if (!aliases.size) return Object.assign({}, func, { body });
    const factory = E.func([...aliases.values()], false, [
      { k: 'return', values: [Object.assign({}, func, { body })] },
    ]);
    return E.call(factory, [...aliases.keys()].map(n => E.name(boxes.get(n))), false);
  }
  list = mapAllExprs(list, e => {
    if (e.k === 'func') return rewriteClosure(e);
    if (e.k === 'name' && boxes.has(e.n)) return value(boxes.get(e.n));
    return null;
  });
  const init = [...boxes].map(([n, box]) => ({ k: 'local', names: [box],
    values: [E.table(params.includes(n) ? [{ key: null, value: E.name(n) }] : [])] }));
  return { stmts: list, init };
}

// Closing a captured VM local detaches its box. In a straight-line region,
// model this by creating a new lexical local for all later accesses while old
// closures retain the original binding. Conditional and loop closes must
// already have been handled by lowerPathCloses; reject any that remain.
function lowerStraightCloses(stmts, ctx) {
  function hasNestedClose(list) {
    for (const s of list) {
      if (s.k === 'close') return true;
      if (s.k === 'if') {
        if (s.clauses.some(c => hasNestedClose(c.body)) || (s.orelse && hasNestedClose(s.orelse))) return true;
      } else if (Array.isArray(s.body) && hasNestedClose(s.body)) return true;
    }
    return false;
  }
  let pending = mapStmts(stmts, s => {
    if (s.k !== 'close') return null;
    const keep = s.names.filter(n => ctx.capturedNames.has(n));
    return keep.length ? Object.assign({}, s, { names: keep }) : [];
  });
  const out = [];
  let cursor = 0, closes = 0;
  while (cursor < pending.length) {
    const s = pending[cursor++];
    if (s.k !== 'close') {
      if (hasNestedClose([s])) throw new Error('lift2: CLOSE_UPVAL in conditional or loop needs path-sensitive upvalues');
      out.push(s);
      continue;
    }
    for (const old of s.names) {
      if (++closes > 512) throw new Error('lift2: too many captured upvalue closes');
      const next = ctx.fresh('v');
      ctx.capturedNames.add(next);
      out.push({ k: 'local', names: [next], values: [E.name(old)] });
      pending = renameAll(pending.slice(cursor), new Map([[old, next]]));
      cursor = 0;
    }
  }
  return out;
}

function liftBody(code, env) {
  let canon = canonChunk(code, env.jumpKey, env.bits, env.K.length, env.argcMap, env.ctxConst);
  let K = env.K;
  const numeric = lowerNumericLoops(canon, K, env.protos, env.argcMap);
  if (numeric) { canon = numeric.code; K = numeric.K; }
  const generic = lowerGenericLoops(canon, env.protos);
  if (generic) canon = generic.code;
  const straight = straighten(canon, env.argcMap);
  const dec = decode(straight, env.argcMap);
  if (!dec) throw new Error('lift2: canonical bytecode did not decode');
  const cfg = buildCFG(dec);
  // The and/or probe needs the real constant pool and arithmetic mode: with an
  // empty pool every operand would look impure and the collapse would be
  // skipped even where it is valid.
  const blocks = simplify(toWorking(cfg), { K, arithmeticMode: env.arithmeticMode });

  const slots = new Map();
  const capturedNames = new Set(env.upNames);
  for (let s = 0; s < env.nParams; s++) slots.set(s, env.params[s]);
  const ctx = {
    K,
    arithmeticMode: env.arithmeticMode,
    arithmeticUsed: env.arithmeticUsed,
    fresh: env.fresh,
    capturedNames,
    captureSlot(slot) {
      const name = this.slotName(slot);
      capturedNames.add(name);
      return name;
    },
    slotName(slot) {
      let n = slots.get(slot);
      if (n === undefined) { n = env.fresh('v'); slots.set(slot, n); }
      return n;
    },
    upName(i) {
      const n = env.upNames[i];
      if (n === undefined) throw new Error('lift2: missing binding for upvalue ' + i);
      return n;
    },

    globalRead(name) {
      const globalName = typeof name === 'string'
        ? name
        : (name && typeof name.v === 'string' ? name.v
          : name && typeof name.n === 'string' ? name.n
            : name && name.e && typeof name.e.v === 'string' ? name.e.v
              : String(name));
      if (isIdent(globalName) && !isLocalName(globalName)) return E.name(globalName);
      return E.index(E.name('_G'), E.str(globalName));
    },
    closure(pi) { return env.closure(pi, ctx); },
    onClose: null,
  };

  const stmts = structure(blocks, ctx);
  // Propagate the recovered-leak count up to the prototype result.
  if (ctx.leakedStack) env.leakedStack = (env.leakedStack || 0) + ctx.leakedStack;
  if (ctx.missingStack) env.missingStack = (env.missingStack || 0) + ctx.missingStack;
  const paths = lowerPathCloses(stmts, ctx, env.params);
  const lowered = lowerStraightCloses(paths.stmts, ctx);
  // The dispatcher is already control flow, not a candidate for loop or
  // dataflow resugaring. Only lower internal iterator nodes for the emitter.
  const body = ctx.dispatchFallback
    ? mapStmts(lowered, s => s.k === 'iterprep' ? expandIterPrep(s, ctx) : null)
    : resugar(lowered, ctx);

  const cen = nameCensus(body);
  const bound = new Set();
  for (const name of env.params) bound.add(name);
  collectBound(body, bound);
  const decl = [];
  for (const n of slots.values()) {
    if (bound.has(n) || decl.includes(n)) continue;
    if (cen.reads.has(n) || cen.writes.has(n)) decl.push(n);
  }

  const declared = (decl.length ? [{ k: 'local', names: decl, values: [] }] : []).concat(paths.init, body);
  // Keep the fallback dispatcher intact: quality passes are intended for
  // structured source and must not infer missing control-flow operations.
  return ctx.dispatchFallback ? declared : improve(declared, ctx.capturedNames);
}

function collectBound(list, acc) {
  for (const s of list) {
    if (s.k === 'local') for (const n of s.names) acc.add(n);
    if (s.k === 'localfunc') acc.add(s.name);
    if (s.k === 'if') {
      for (const c of s.clauses) collectBound(c.body, acc);
      if (s.orelse) collectBound(s.orelse, acc);
    } else if (s.body) collectBound(s.body, acc);
  }
  return acc;
}

function liftProgram(inv) {
  const strings = inv.K.filter(v => typeof v === 'string');
  const collectStrings = (list) => {
    for (const P of list || []) {
      if (P.K) for (const s of P.K) if (typeof s === 'string') strings.push(s);
      if (P.P) collectStrings(P.P);
    }
  };
  collectStrings(inv.protos);

  const fresh = makeNamer();
  const arithmeticUsed = new Set();
  let closures = 0;
  let closureLeaks = 0, closureMissing = 0;

  const ctxBitsFor = (positions) => {
    if (!positions || !positions.length) return null;
    if (inv.ctxInit !== null && inv.ctxInit !== undefined) {
      throw new Error('lift2: hashed CTX position semantics are not verified for this dispatcher');
    }
    if (inv.ctxConst !== null && inv.ctxConst !== undefined) {
      return new Map(positions.map(w => [w, inv.ctxConst]));
    }
    return null;
  };

  function liftClosure(scope, pi, depth) {
    if (++closures > MAX_CLOSURES) throw new Error('lift2: too many closures');
    if (depth > MAX_DEPTH) throw new Error('lift2: proto nesting deeper than ' + MAX_DEPTH);
    const P = (scope.protos || [])[pi - 1];
    if (!P) throw new Error('lift2: CLOSURE ' + pi + ' has no proto');

    const K = (P.K && P.K.length) ? P.K : scope.K;
    let code = P.C || [];
    let bits = inv.ctxBits;
    if (inv.prepareProto) {
      code = inv.prepareProto(code, pi);
      bits = null;
    } else if (inv.shufMap) {
      const mapping = P.opEncoding === 'canonical'
        ? Object.fromEntries(Array.from({ length: 68 }, (_, op) => [op, op]))
        : inv.shufMap;
      let rm;
      try { rm = remapOps(code, mapping, inv.argcMap); }
      catch (e) { if (e.prototype === undefined) e.prototype = pi; throw e; }
      code = rm.remapped;
      bits = ctxBitsFor(rm.ctxPositions);
    }

    const upNames = [];
    (P.U || []).forEach((spec, k) => {
      const kind = Array.isArray(spec) ? spec[0] : spec;
      const idx = Array.isArray(spec) ? spec[1] : spec;
      upNames[k] = kind === 1 ? scope.ctx.captureSlot(idx) : scope.ctx.upName(idx);
    });

    const nParams = P.nParams || 0;
    const params = Array.from({ length: nParams }, () => fresh('p'));
    const env = {
      K, arithmeticMode: inv.arithmeticMode, arithmeticUsed, leakedStack: 0, jumpKey: inv.prepareProto || P.opEncoding === 'canonical' ? 0 : inv.jumpKey, bits, nParams, params, fresh, upNames, protos: P.P || [], argcMap: inv.argcMap, ctxConst: inv.ctxConst,
      closure: (childPi, childCtx) =>
        liftClosure({ protos: P.P || [], K, ctx: childCtx, argcMap: inv.argcMap, ctxConst: inv.ctxConst }, childPi, depth + 1),
    };
    let body;
    try { body = liftBody(code, env); }
    catch (e) { if (e.prototype === undefined) e.prototype = pi; throw e; }
    closureLeaks += env.leakedStack || 0;
    closureMissing += env.missingStack || 0;
    return E.func(params, true, body);
  }

  try {
    if (inv.ctxInit !== null && inv.ctxInit !== undefined && inv.ctxBits && inv.ctxBits.size)
      throw new Error('lift2: hashed CTX position semantics are not verified for this dispatcher');
    const env = {
      K: inv.K, arithmeticMode: inv.arithmeticMode, arithmeticUsed, leakedStack: 0, jumpKey: inv.jumpKey, bits: inv.ctxBits, nParams: 0, params: [], fresh, upNames: [], protos: inv.protos || [], argcMap: inv.argcMap, ctxConst: inv.ctxConst,
      closure: (pi, ctx) => liftClosure({ protos: inv.protos || [], K: inv.K, ctx, argcMap: inv.argcMap, ctxConst: inv.ctxConst }, pi, 1),
    };
    const body = liftBody(inv.code, env);
    // Optimizations can replace proven numeric helper calls with operators.
    // Emit only helpers that the final AST actually references, including
    // references in nested closures; otherwise omit the whole VM preamble.
    const references = new Set();
    const pending = [body];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const child of node) pending.push(child); continue; }
      if (node.k === 'name' && /^__clyde_vm_op\d+$/.test(node.n)) references.add(node.n);
      for (const value of Object.values(node)) if (value && typeof value === 'object') pending.push(value);
    }
    const liveHelpers = new Set([...arithmeticUsed].filter(id => references.has('__clyde_vm_op' + id)));
    const preamble = liveHelpers.size ? require('./inner_vm/arithmetic.js').renderHelpers(liveHelpers, inv.arithmeticMode, strings) : '';
    // Recovered stack leaks are reported, not hidden: the lift is complete but
    // some blocks pushed values nothing consumed, so the output models those
    // as locals and the original may have used them differently.
    const recovered = { leakedStack: (env.leakedStack || 0) + closureLeaks, missingStack: (env.missingStack || 0) + closureMissing };
    return { out: preamble + render(body), bad: null, strings, recovered };
  } catch (e) {
    return { out: '', bad: String((e && e.message) || e), strings,
      diagnostic: { stage: e.stage || 'symbolic-execution', reason: String((e && e.message) || e),
        ...(e.prototype !== undefined ? { prototype: e.prototype } : {}),
        ...(e.pc !== undefined ? { pc: e.pc } : {}),
        ...(e.opcode !== undefined ? { opcode: e.opcode } : {}),
        ...(e.stackDepth !== undefined ? { stackDepth: e.stackDepth } : {}) } };
  }
}

function ctxBitAt(init, prime, pos) {
  const m = Math.imul(pos + 1, prime) >>> 0;
  return (((init ^ m) >>> 0) >>> 16) & 1;
}

module.exports = { liftProgram, liftBody, canonChunk, straighten, collectBound, makeNamer, ctxBitAt, remapOps };
