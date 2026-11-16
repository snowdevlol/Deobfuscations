// hey yall :3 (jesus loves u)
'use strict';

const { E } = require('./luaemit.js');
const { dominators, findLoops } = require('./cfg.js');
const { execBlock } = require('./symexec.js');

function compact(blocks) {
  const map = new Map();
  const live = [];
  for (const b of blocks) if (b) { map.set(b.id, live.length); live.push(b); }
  const out = live.map((b, i) => ({ id: i, instrs: b.instrs, kind: b.kind, succs: [], preds: [] }));
  for (let i = 0; i < live.length; i++) {
    for (const s of live[i].succs) {
      const t = map.get(s);
      if (t === undefined) throw new Error('structure: edge to a removed block');
      out[i].succs.push(t);
    }
  }
  for (const b of out) for (const s of b.succs) out[s].preds.push(b.id);
  return out;
}

function reachable(blocks, start, terminal) {
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const n = q.pop();
    if (terminal.has(n)) continue;
    for (const s of blocks[n].succs) if (!seen.has(s)) { seen.add(s); q.push(s); }
  }
  return seen;
}

function withAdded(set, x) { const s = new Set(set); s.add(x); return s; }

function mkIf(cond, thenS, elseS) {
  if (!thenS.length && elseS.length) {
    return { k: 'if', clauses: [{ cond: E.un('not', cond), body: elseS }], orelse: null };
  }
  return { k: 'if', clauses: [{ cond, body: thenS }], orelse: elseS.length ? elseS : null };
}

function structureCore(rawBlocks, ctx) {
  const blocks = compact(rawBlocks);
  const dom = dominators(blocks, 0);
  const rpoNum = dom.rpoNum;
  const loops = findLoops(blocks, dom);

  for (const L of loops.values()) {
    const ex = [...L.exits].filter(e => rpoNum[e] !== -1);
    if (!ex.length) { L.follow = null; continue; }
    if (ex.length === 1) { L.follow = ex[0]; continue; }
    let pick = null;
    for (const c of ex) {
      let all = true;
      for (const x of ex) if (x !== c && !reachable(blocks, x, new Set()).has(c)) { all = false; break; }
      if (all) { pick = c; break; }
    }
    if (pick === null) { ex.sort((a, b) => rpoNum[a] - rpoNum[b]); pick = ex[ex.length - 1]; }
    L.follow = pick;
  }

  const emitted = new Set();
  const active = new Set();
  const stack = [];

  function findJoin(T, F, stops) {
    const L = stack[stack.length - 1];
    const terminal = new Set(stops);
    if (L) { terminal.add(L.header); if (L.follow !== null) terminal.add(L.follow); }
    const rT = reachable(blocks, T, terminal);
    const rF = reachable(blocks, F, terminal);
    // Merely being reachable from both sides does not make a block a
    // suitable join: one branch can bypass it and reach a later shared tail.
    // Emit a join only if removing it separates the two remaining regions.
    // Limit candidate probes; complicated graphs can use the dispatcher.
    const candidates = [...rT].filter(x => rF.has(x) && !terminal.has(x) && rpoNum[x] !== -1)
      .sort((a, b) => rpoNum[a] - rpoNum[b]);
    for (const candidate of candidates.slice(0, 32)) {
      const boundary = withAdded(terminal, candidate);
      const left = reachable(blocks, T, boundary), right = reachable(blocks, F, boundary);
      let overlap = false;
      for (const x of left) {
        if (x !== candidate && !terminal.has(x) && rF.has(x)) { overlap = true; break; }
      }
      if (!overlap) for (const x of right) {
        if (x !== candidate && !terminal.has(x) && rT.has(x)) { overlap = true; break; }
      }
      if (!overlap) return candidate;
    }
    return null;
  }

  function edgeTo(target, stops) {
    if (stops.has(target)) return { stmts: [], exit: target, fall: false };
    const L = stack[stack.length - 1];
    if (L) {
      if (target === L.header) return { stmts: [{ k: 'continue' }], exit: null, fall: false };
      if (target === L.follow) return { stmts: [{ k: 'break' }], exit: null, fall: false };
    }
    for (let i = stack.length - 2; i >= 0; i--) {
      if (target === stack[i].header || target === stack[i].follow) {
        throw new Error('structure: jump out of a nested loop to block ' + target);
      }
    }
    return { stmts: [], exit: null, fall: true };
  }

  function branchInto(target, stops) {
    const e = edgeTo(target, stops);
    if (!e.fall) return { stmts: e.stmts, exit: e.exit };
    return region(target, stops);
  }

  function loopStmt(L) {
    active.add(L.header);
    stack.push(L);
    const r = region(L.header, new Set());
    stack.pop();
    active.delete(L.header);
    if (r.exit !== null) throw new Error('structure: loop body fell out to block ' + r.exit);
    return { k: 'while', cond: E.bool(true), body: r.stmts, loopHeader: L.header };
  }

  function region(start, stops) {
    const stmts = [];
    let cur = start;
    let exit = null;
    for (;;) {
      if (cur === null || cur === undefined) { exit = null; break; }
      if (stops.has(cur)) { exit = cur; break; }
      if (loops.has(cur) && !active.has(cur)) {
        const L = loops.get(cur);
        stmts.push(loopStmt(L));
        if (L.follow === null) { exit = null; break; }
        const e = edgeTo(L.follow, stops);
        for (const s of e.stmts) stmts.push(s);
        if (e.fall) { cur = L.follow; continue; }
        exit = e.exit;
        break;
      }
      if (emitted.has(cur)) throw new Error('structure: block ' + cur + ' would have to be emitted twice');
      emitted.add(cur);
      const b = blocks[cur];

      let r;
      let stackIn = [];
      for (let attempt = 0; attempt < 8; attempt++) {
        try {
          r = (ctx.exec || execBlock)(b.instrs, stackIn.length ? { ...ctx, stackIn } : ctx, false);
          break;
        } catch (error) {
          // A successor block may begin with values left by a predecessor.
          // Grow the symbolic incoming stack only for non-entry blocks and
          // only for a concrete stack underflow; pure logical subexpressions
          // remain independent and still fail closed.
          const m = String(error && error.message || '').match(/POP\s+(\d+)\s+with depth\s+(\d+)/);
          if ((!m && !/symexec:\s+stack underflow/.test(String(error && error.message || '')))
              || error.pure || !b.preds.length || !ctx.fresh) throw error;
          const missing = m ? Math.max(0, Number(m[1]) - Number(m[2])) : Math.max(1, Number(error.need) || 1);
          if (!missing) throw error;
          ctx.missingStack = (ctx.missingStack || 0) + missing;
          for (let i = 0; i < missing; i++) {
            const name = ctx.fresh('__stack');
            // Keep recovered stack placeholders local and initialized. This
            // is a conservative Luau value for a carried VM slot and avoids
            // emitting undeclared globals into otherwise valid output.
            stmts.push({ k: 'local', names: [name], values: [E.nil()] });
            stackIn.unshift({
              e: E.name(name),
              safe: false,
              multi: false,
              self: null,
            });
          }
        }
      }
      if (!r) throw new Error('structure: unable to recover block stack shape');
      // The returned stack may refer to temporaries declared by this block.
      for (const s of r.stmts) stmts.push(s);
      if (r.stack.length) {
        // A block that leaves values on the stack is malformed for this
        // lifter: every value it pushed should have been consumed by the
        // instruction that used it. Bailing out here threw away the entire
        // prototype, which is the harshest possible response — the strings a
        // user already saw in the error proved the rest had lifted fine.
        //
        // Recover instead: capture the leftovers into named locals so the
        // emitted Lua still models the instructions that ran. Execution only
        // diverges if a later block reads that stack position, and because
        // blocks do not share a stack in this model, it cannot.
        for (const v of r.stack) {
          if (!v || v.self || v.multi || !v.e) continue;
          const name = ctx.fresh('stack');
          stmts.push({ k: 'local', names: [name], values: [v.e] });
        }
        ctx.leakedStack = (ctx.leakedStack || 0) + r.stack.length;
        b.leaked = r.stack.length;
      }

      if (b.kind === 'ret') { exit = null; break; }
      if (b.kind === 'cond') {
        if (r.cond === null) throw new Error('structure: conditional block ' + cur + ' produced no test');
        const T = b.succs[0], F = b.succs[1];
        if (T === undefined || F === undefined) {
          throw new Error('structure: conditional block ' + cur + ' has ' + b.succs.length + ' successor(s)');
        }
        const join = findJoin(T, F, stops);
        const inner = join === null ? stops : withAdded(stops, join);
        const a = branchInto(T, inner);
        const c = branchInto(F, inner);
        stmts.push(mkIf(r.cond, a.stmts, c.stmts));
        if (a.exit !== null && c.exit !== null && a.exit !== c.exit) {
          throw new Error('structure: branches of block ' + cur + ' fell out to ' + a.exit + ' and ' + c.exit);
        }
        const ex = a.exit !== null ? a.exit : c.exit;
        if (ex === null) { exit = null; break; }
        if (stops.has(ex)) { exit = ex; break; }
        cur = ex;
        continue;
      }
      const nxt = b.succs[0];
      if (nxt === undefined) { exit = null; break; }
      const e = edgeTo(nxt, stops);
      for (const s of e.stmts) stmts.push(s);
      if (e.fall) { cur = nxt; continue; }
      exit = e.exit;
      break;
    }
    return { stmts, exit };
  }

  const r = region(0, new Set());
  for (let i = 0; i < blocks.length; i++) {
    if (!emitted.has(i) && rpoNum[i] !== -1) {
      throw new Error('structure: block ' + i + ' is reachable but was never emitted');
    }
  }
  return r.stmts;
}


// A dispatcher is a conservative representation for overlapping or
// irreducible regions: each basic block is emitted once and control-flow
// edges become assignments to a private program counter. It is deliberately
// used only when the structured form cannot be built. Unlike the legacy stack
// recovery, this path refuses cross-block stack values instead of inventing
// nils or silently changing their order.
const MAX_DISPATCH_BLOCKS = 2048;
const MAX_STRUCTURED_BLOCKS = 256;
function structureDispatcher(rawBlocks, ctx) {
  if (!ctx.fresh) throw new Error('structure: dispatcher requires fresh local names');
  const blocks = compact(rawBlocks);
  const dom = dominators(blocks, 0);
  const live = dom.rpo.slice().sort((a, b) => a - b);
  if (live.length > MAX_DISPATCH_BLOCKS) throw new Error('structure: dispatcher exceeds ' + MAX_DISPATCH_BLOCKS + ' reachable blocks');
  const pc = ctx.fresh('t');
  if (ctx.capturedNames) ctx.capturedNames.add(pc);
  const clauses = [];
  const jump = target => ({ k: 'assign', targets: [E.name(pc)], values: [E.num(target)] });
  for (const id of live) {
    const b = blocks[id];
    let r;
    try { r = (ctx.exec || execBlock)(b.instrs, ctx, false); }
    catch (error) {
      if (/symexec:\s+stack underflow|POP\s+\d+\s+with depth|RETURN\s+\d+\s+with depth/.test(String(error && error.message || ''))) {
        throw Object.assign(new Error('structure: dispatcher block ' + id + ' needs values carried on the VM stack; safe lifting is unavailable'),
          { stage: 'symbolic-execution', ...(error.pc !== undefined ? { pc: error.pc } : {}), ...(error.opcode !== undefined ? { opcode: error.opcode } : {}) });
      }
      throw error;
    }
    if (r.stack.length) throw new Error('structure: dispatcher block ' + id + ' leaves ' + r.stack.length + ' VM stack value(s); safe cross-block lifting is unavailable');
    const body = r.stmts.slice();
    if (b.kind === 'cond') {
      if (!r.cond || b.succs.length !== 2) throw new Error('structure: dispatcher conditional block ' + id + ' is incomplete');
      body.push(mkIf(r.cond, [jump(b.succs[0])], [jump(b.succs[1])]));
    } else if (b.kind === 'ret') {
      if (!body.length || body[body.length - 1].k !== 'return')
        throw new Error('structure: dispatcher return block ' + id + ' produced no return');
    } else if (b.succs.length === 1) body.push(jump(b.succs[0]));
    else if (b.succs.length === 0 && b.kind === 'fall') body.push({ k: 'return', values: [] });
    else throw new Error('structure: dispatcher block ' + id + ' has unexpected successors');
    clauses.push({ cond: E.bin('==', E.name(pc), E.num(id)), body });
  }
  // Luau limits the compiler's nesting depth for long elseif chains. Partition
  // them into small ordered groups to keep even a large dispatcher compilable.
  const groupSize = 128;
  let dispatch = { k: 'if', clauses, orelse: [{ k: 'break' }] };
  if (clauses.length > groupSize) {
    const groups = [];
    for (let i = 0; i < clauses.length; i += groupSize) {
      const end = Math.min(i + groupSize, clauses.length);
      groups.push({ cond: E.bin('<=', E.name(pc), E.num(live[end - 1])), body: [
        { k: 'if', clauses: clauses.slice(i, end), orelse: [{ k: 'break' }] },
      ] });
    }
    dispatch = { k: 'if', clauses: groups, orelse: [{ k: 'break' }] };
  }
  ctx.dispatchFallback = true;
  return [
    { k: 'local', names: [pc], values: [E.num(0)] },
    { k: 'while', cond: E.bool(true), body: [dispatch] },
  ];
}

function structure(rawBlocks, ctx) {
  const blocks = compact(rawBlocks);
  if (blocks.length > MAX_STRUCTURED_BLOCKS) return structureDispatcher(rawBlocks, ctx);
  // Probe only the graph, without executing bytecode or allocating closures.
  // Retrying after a real symbolic lift would otherwise mutate slot names,
  // closure counts, and other shared state before switching strategies.
  try {
    structureCore(rawBlocks, { fresh: (() => { let n = 0; return p => p + n++; })(),
      exec: () => ({ stmts: [], stack: [], cond: E.bool(true) }) });
  } catch (error) {
    const message = String(error && error.message || '');
    if (/would have to be emitted twice|branches of block .* fell out|jump out of a nested loop|loop body fell out|reachable but was never emitted/.test(message))
      return structureDispatcher(rawBlocks, ctx);
    throw error;
  }
  return structureCore(rawBlocks, ctx);
}

module.exports = { compact, reachable, withAdded, mkIf, structure };
