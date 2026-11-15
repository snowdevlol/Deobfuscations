// hey yall :3 (jesus loves u)
'use strict';

const { E, render, isIdent } = require('./luaemit.js');
const { decode, buildCFG, relinearize, dropRedundantJumps } = require('./cfg.js');
const { rewrite, stripDead, expandSuperops, decodeJumpTargets, JUMP_ARG } = require('./canon.js');
const { toWorking, simplify } = require('./collapse.js');
const { structure } = require('./structure.js');
const { resugar, nameCensus, isLocalName, renameAll, mapStmts } = require('./resugar.js');
const { ARGCNT } = require('./vmspec.js');
const { MAX_INTERNAL } = require('./inner_vm/arithmetic.js');
const { lowerNumericLoops } = require('./numeric-loops.js');
const { lowerGenericLoops } = require('./generic-loops.js');
const { improve } = require('./quality.js');

const MAX_CLOSURES = 512;
const MAX_DEPTH = 6;

function remapOps(code, shufMap) {
  const out = [];
  const ctxPositions = [];
  let w = 0, p = 0;
  while (p < code.length) {
    const word = p;
    const sOp = code[p++];
    // Only use an explicit mapping. An unknown shuffled value may happen to
    // equal a canonical opcode, but treating it as one changes semantics.
    const base = shufMap === null ? sOp : shufMap[sOp];
    if (base === undefined) throw Object.assign(new Error('lift2: proto op ' + sOp + ' not in map at word ' + word), { stage: 'opcode-mapping', pc: word, opcode: sOp });
    if (base === 67) ctxPositions.push(w);
    const argc = ARGCNT[base] || 0;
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

function resolveCtx(code, bits) {
  let seen = false;
  for (let i = 0; i < code.length; i += 1 + (ARGCNT[code[i]] || 0)) if (code[i] === 67) { seen = true; break; }
  if (!seen) return code;
  if (!bits) return null;
  let missing = false;
  const out = rewrite(code, (op, args, pos) => {
    if (op !== 67) return null;
    const b = bits.get(pos);
    if (b === undefined) { missing = true; return null; }
    return [b === 0 ? 5 : 4, args[0]];
  });
  return missing ? null : out;
}

function bitsByOffset(code, bits) {
  if (!bits) return null;
  const m = new Map();
  let i = 0, w = 0;
  while (i < code.length) {
    if (bits.has(w)) m.set(i, bits.get(w));
    const op = code[i];
    i += 1 + (ARGCNT[op] || 0);
    w++;
  }
  return m;
}

// Validate the decoded stream before any optimizer is allowed to discard
// instructions or rewrite jump offsets. This applies to Normal as well as Max.
function validateInstructions(code) {
  if (!Array.isArray(code) || !code.length) throw new Error('lift2: empty or invalid bytecode');
  const boundaries = new Set();
  const jumps = [];
  for (let pos = 0; pos < code.length;) {
    const at = pos, op = code[pos++];
    if (!Number.isInteger(op) || op < 0 || op > MAX_INTERNAL) throw new Error('lift2: invalid opcode ' + op + ' at word ' + at);
    boundaries.add(at);
    const n = ARGCNT[op] || 0;
    if (pos + n > code.length) throw new Error('lift2: truncated opcode ' + op + ' at word ' + at);
    for (let i = 0; i < n; i++) {
      const value = code[pos++];
      if (!Number.isSafeInteger(value)) throw new Error('lift2: invalid operand at word ' + (pos - 1));
      if (JUMP_ARG[op] === i) jumps.push({ target: value, at });
    }
  }
  boundaries.add(code.length);
  for (const jump of jumps) if (!boundaries.has(jump.target))
    throw new Error('lift2: jump target ' + jump.target + ' at word ' + jump.at + ' is not an instruction boundary');
}

function canonChunk(code, jumpKey, bits, nK) {
  let c = code;
  if (jumpKey) c = decodeJumpTargets(c, jumpKey);
  validateInstructions(c);
  const r = resolveCtx(c, bitsByOffset(c, bits));
  // Index-range guessing is unsound: a previously unseen local can be nil,
  // even when the same numeric index is also a valid constant-pool index.
  if (r === null) throw new Error('lift2: CTX_LOAD could not be resolved');
  c = stripDead(r);
  c = expandSuperops(c);
  return c;
}

function straighten(code) {
  const dec = decode(code);
  if (!dec) throw new Error('lift2: bytecode did not decode');
  const cfg = buildCFG(dec);
  const lin = relinearize(cfg);
  return dropRedundantJumps(lin);
}

// Closing a captured VM local detaches its box. In a straight-line region,
// model this by creating a new lexical local for all later accesses while old
// closures retain the original binding. A close inside a branch or loop needs
// path-sensitive box identity, so reject it rather than silently miscompile.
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
  // If no reachable closure captures a slot, closing its box has no effect.
  // Remove such closes at any nesting depth before checking path sensitivity.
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
  let canon = canonChunk(code, env.jumpKey, env.bits, env.K.length);
  let K = env.K;
  const numeric = lowerNumericLoops(canon, K, env.protos);
  if (numeric) { canon = numeric.code; K = numeric.K; }
  const generic = lowerGenericLoops(canon, env.protos);
  if (generic) canon = generic.code;
  const straight = straighten(canon);
  const dec = decode(straight);
  if (!dec) throw new Error('lift2: canonical bytecode did not decode');
  const cfg = buildCFG(dec);
  const blocks = simplify(toWorking(cfg));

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
  const body = resugar(lowerStraightCloses(stmts, ctx), ctx);

  const cen = nameCensus(body);
  const bound = new Set();
  for (const name of env.params) bound.add(name);
  collectBound(body, bound);
  const decl = [];
  for (const n of slots.values()) {
    if (bound.has(n) || decl.includes(n)) continue;
    if (cen.reads.has(n) || cen.writes.has(n)) decl.push(n);
  }

  const declared = decl.length ? [{ k: 'local', names: decl, values: [] }].concat(body) : body;
  return improve(declared);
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
      // Canonical child instructions must not be mapped through the parent's
      // shuffled handler table, even when both use the same numeric opcode.
      const mapping = P.opEncoding === 'canonical'
        ? Object.fromEntries(Array.from({ length: 68 }, (_, op) => [op, op]))
        : inv.shufMap;
      let rm;
      try { rm = remapOps(code, mapping); }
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
    // A child parameter must never shadow a captured ancestor binding.
    const params = Array.from({ length: nParams }, () => fresh('p'));
    const env = {
      K, arithmeticMode: inv.arithmeticMode, arithmeticUsed, jumpKey: inv.prepareProto || P.opEncoding === 'canonical' ? 0 : inv.jumpKey, bits, nParams, params, fresh, upNames, protos: P.P || [],
      closure: (childPi, childCtx) =>
        liftClosure({ protos: P.P || [], K, ctx: childCtx }, childPi, depth + 1),
    };
    let body;
    try { body = liftBody(code, env); }
    catch (e) { if (e.prototype === undefined) e.prototype = pi; throw e; }
    return E.func(params, true, body);
  }

  try {
    if (inv.ctxInit !== null && inv.ctxInit !== undefined && inv.ctxBits && inv.ctxBits.size)
      throw new Error('lift2: hashed CTX position semantics are not verified for this dispatcher');
    const env = {
      K: inv.K, arithmeticMode: inv.arithmeticMode, arithmeticUsed, jumpKey: inv.jumpKey, bits: inv.ctxBits, nParams: 0, params: [], fresh, upNames: [], protos: inv.protos || [],
      closure: (pi, ctx) => liftClosure({ protos: inv.protos || [], K: inv.K, ctx }, pi, 1),
    };
    const body = liftBody(inv.code, env);
    const preamble = arithmeticUsed.size ? require('./inner_vm/arithmetic.js').renderHelpers(arithmeticUsed, inv.arithmeticMode, strings) : '';
    return { out: preamble + render(body), bad: null, strings };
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
