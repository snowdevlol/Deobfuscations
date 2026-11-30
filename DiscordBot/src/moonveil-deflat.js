'use strict';
// Structuring pass: the dispatch back into the code it was compiled from.
//
// A MoonVeil 2.x chunk does not keep the original source — there is no
// `loadstring` in it and no bytecode chunk, only the program compiled into a
// table of handlers that jump to each other through one state variable:
// `if b == 615 then … b = 47026 end`. That *is* the program's control flow,
// written as addresses.
//
// So it can be read back. Every `b = N` is an edge, every
// `if cond then b = A else b = B end` is a branch, a jump back to a state that
// is still being emitted is a loop, and the state that tests the loop condition
// is its head. The two graph facts that decide the shape are computed rather
// than guessed: *dominators* say which states a loop body cannot leave, and
// *post-dominators* say where two sides of a branch come back together.
//
// It is strict on purpose. A state reached twice, a terminator it does not
// recognise, a branch whose sides never meet — and that loop is left alone, as
// the chain of state tests it already is. The engine runs the result either
// way, and a file that stopped behaving like the upload is never delivered.

const { structureLayout } = require('./moonveil-v2');
const clean = require('./moonveil-clean');

const { parse, walk, targets, values } = clean;

const debug = (...args) => {
  if (process.env.MV_DEFLAT_DEBUG === '1') console.error('deflat:', ...args);
};

/** The number a literal node stands for, `(41068)` and `0x1ac4` included. */
const literal = node => {
  if (!node) return null;
  if (node.type === 'parenthesized_expression') return literal(node.namedChildren[0]);
  if (node.type === 'number') {
    const text = node.text.replace(/_/g, '');
    const value = /^0[xX]/.test(text) ? parseInt(text.slice(2), 16) : Number(text);
    return Number.isFinite(value) ? value : null;
  }
  return null;
};

const indent = (text, depth) => text.split('\n')
  .map(line => (line.trim() ? '  '.repeat(depth) + line.trim() : ''))
  .join('\n');

const isStateWrite = (statement, name) => {
  if (statement?.type !== 'assignment_statement') return null;
  const target = targets(statement);
  if (target.length !== 1 || target[0].text !== name) return null;
  const value = values(statement)[0];
  return value ? literal(value) : null;
};

/** One leaf of the dispatch chain: the state it answers and what it runs. */
function chainLeaves(node) {
  const out = [];
  const visit = current => {
    if (current.type === 'else_statement') {
      out.push({ cond: null, block: current.namedChildren.find(child => child.type === 'block') });
      return;
    }
    out.push({
      cond: current.namedChildren[0],
      block: current.namedChildren.find(child => child.type === 'block'),
    });
    for (const child of current.children) {
      if (child.type === 'elseif_statement' || child.type === 'else_statement') visit(child);
    }
  };
  visit(node);
  return out;
}

/** The dispatched loop this statement is, if it is one. */
function dispatchOf(statement) {
  if (statement?.type !== 'while_statement' && statement?.type !== 'repeat_statement') return null;
  const body = statement.children.find(child => child.type === 'block');
  const head = body?.namedChildren?.[0];
  if (!head || head.type !== 'if_statement') return null;
  const leaves = chainLeaves(head);
  if (leaves.length < 2) return null;
  const states = [];
  let name = null;
  for (const leaf of leaves) {
    if (!leaf.cond) continue;
    // `b == 9004` is an identifier and a number; the operator is a token, so it
    // is in `children` but not in `namedChildren`.
    if (!leaf.cond.children.some(child => child.type === '==')) return null;
    const [left, right] = leaf.cond.namedChildren;
    const value = literal(right);
    if (left?.type !== 'identifier' || value === null) return null;
    if (name && name !== left.text) return null;
    name = left.text;
    states.push(value);
  }
  if (!name || states.length < 2) return null;
  return { statement, body, head, leaves, name, states };
}

/** Every block of a dispatch, keyed by the state that lands on it. */
function blocksOf(dispatch) {
  const blocks = new Map();
  for (const leaf of dispatch.leaves) {
    if (!leaf.cond) {
      // The `else` is where an unmatched state goes; a chain this pass can read
      // has every state covered, so it has to be empty.
      if ((leaf.block?.namedChildren ?? []).length) return null;
      continue;
    }
    const statements = leaf.block?.namedChildren ?? [];
    if (!statements.length) return null;
    const key = `${literal(leaf.cond.namedChildren[1])}`;
    if (blocks.has(key)) return null;
    blocks.set(key, statements);
  }
  return blocks.size ? blocks : null;
}

/** What a block does when it ends: where it goes, or why it stops. */
function terminatorOf(statements, name) {
  const last = statements[statements.length - 1];
  if (!last) return null;
  if (last.type === 'return_statement') return { kind: 'exit', statement: last };
  const jump = isStateWrite(last, name);
  if (jump !== null) return { kind: 'jump', to: jump };
  if (last.type !== 'if_statement') return null;
  const thenBlock = last.namedChildren.find(child => child.type === 'block');
  const thenStatements = thenBlock?.namedChildren ?? [];
  if (thenStatements.length !== 1) return null;
  const thenTo = isStateWrite(thenStatements[0], name);
  if (thenTo === null) return null;
  const elseBlock = last.children.find(child => child.type === 'else_statement')
    ?.namedChildren.find(child => child.type === 'block');
  if (!elseBlock) return { kind: 'branch', cond: last.namedChildren[0], then: thenTo, otherwise: null };
  const elseStatements = elseBlock.namedChildren ?? [];
  if (elseStatements.length !== 1) return null;
  const elseTo = isStateWrite(elseStatements[0], name);
  if (elseTo === null) return null;
  return { kind: 'branch', cond: last.namedChildren[0], then: thenTo, otherwise: elseTo };
}

const bodyText = statements => statements.slice(0, -1).map(statement => statement.text).join('\n');

/** Which states a state can go to next. */
function successorsOf(blocks, name) {
  const out = new Map();
  for (const [key, statements] of blocks) {
    const term = terminatorOf(statements, name);
    if (!term) { out.set(key, null); continue; }
    if (term.kind === 'jump') out.set(key, [`${term.to}`]);
    else if (term.kind === 'branch') out.set(key, term.otherwise === null
      ? [`${term.then}`]
      : [`${term.then}`, `${term.otherwise}`]);
    else out.set(key, []);
  }
  return out;
}

/** Predecessors, the other half of every graph walk below. */
function predecessorsOf(successors, keys) {
  const out = new Map(keys.map(key => [key, []]));
  for (const [key, next] of successors) {
    for (const target of next ?? []) {
      if (out.has(target)) out.get(target).push(key);
    }
  }
  return out;
}

/** Dominators: the states every path from the entry has to pass through. */
function dominatorsOf(successors, keys, entry) {
  const all = new Set(keys);
  const dom = new Map();
  for (const key of keys) dom.set(key, key === entry ? new Set([key]) : new Set(all));
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of keys) {
      if (key === entry) continue;
      const incoming = [...successors].filter(([, next]) => (next ?? []).includes(key)).map(([from]) => from);
      let next = new Set(all);
      for (const from of incoming) {
        const theirs = dom.get(from);
        if (!theirs) continue;
        next = new Set([...next].filter(state => theirs.has(state)));
      }
      next.add(key);
      if (next.size !== dom.get(key).size || [...next].some(state => !dom.get(key).has(state))) {
        dom.set(key, next);
        changed = true;
      }
    }
  }
  return dom;
}

/**
 * Post-dominators: the states every path out of a state has to pass through.
 * Their nearest member is where the two sides of a branch come back together.
 */
function postDominatorsOf(successors, keys) {
  // Every `return` leaves through one virtual exit, so two sides that both
  // return share it — otherwise they would look like they merge nowhere and a
  // side would keep walking into code that belongs after the branch.
  const EXIT = 'exit';
  const edges = new Map();
  for (const key of keys) edges.set(key, (successors.get(key) ?? []).slice());
  for (const key of keys) if (!edges.get(key).length) edges.set(key, [EXIT]);
  edges.set(EXIT, []);
  const all = new Set([...keys, EXIT]);
  const post = new Map();
  for (const key of [...keys, EXIT]) {
    const next = edges.get(key) ?? [];
    post.set(key, next.length ? new Set(all) : new Set([key]));
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of [...keys, EXIT]) {
      const next = edges.get(key) ?? [];
      if (!next.length) continue;
      let shared = null;
      for (const target of next) {
        const theirs = post.get(target) ?? new Set([target]);
        shared = shared ? new Set([...shared].filter(state => theirs.has(state))) : new Set(theirs);
      }
      if (!shared) continue;
      shared.add(key);
      const current = post.get(key);
      if (shared.size !== current.size || [...shared].some(state => !current.has(state))) {
        post.set(key, shared);
        changed = true;
      }
    }
  }
  return post;
}

/** The nearest strict post-dominator of a state, or `null` if it has none. */
function mergeOf(post, key) {
  const mine = post.get(key);
  if (!mine) return null;
  const strict = [...mine].filter(state => state !== key && state !== 'exit');
  if (!strict.length) return null;
  let best = null;
  for (const candidate of strict) {
    const theirs = post.get(candidate);
    if (!theirs) continue;
    if (!best || theirs.size < post.get(best).size) best = candidate;
  }
  return best;
}

class Deflat {
  constructor(blocks, name, entry) {
    this.blocks = blocks;
    this.name = name;
    this.entry = entry;
    this.successors = successorsOf(blocks, name);
    this.keys = [...blocks.keys()];
    this.dominators = dominatorsOf(this.successors, this.keys, entry);
    this.post = postDominatorsOf(this.successors, this.keys);
    this.emitted = new Set();
    this.duplicated = 0;
    this.bail = null;
    this.depth = 0;
  }

  fail(reason) {
    if (!this.bail) this.bail = reason;
    return '';
  }

  /** Can `from` reach `target` at all? Used to spot the loop side of a branch. */
  reaches(from, target) {
    const seen = new Set();
    const stack = [from];
    while (stack.length) {
      const state = stack.pop();
      if (state === target) return true;
      if (seen.has(state)) continue;
      seen.add(state);
      for (const next of this.successors.get(state) ?? []) stack.push(next);
    }
    return false;
  }

  /**
   * Emit from `start` until a state in `stop` (which maps a state to what to
   * write there: nothing, or `break`), or until the region ends.
   */
  emit(start, stop, depth) {
    if (depth > (Number(process.env.MV_DEFLAT_DEPTH) || 200)) return this.fail('nesting too deep');
    const lines = [];
    let state = `${start}`;
    let steps = 0;
    while (true) {
      if (this.bail) return '';
      if (stop.has(state)) {
        const action = stop.get(state);
        if (action) lines.push(indent(action, depth));
        return lines.join('\n');
      }
      // A state another path already wrote is shared code, not an error: the
      // compiler reused one block for both approaches. It is written again where
      // it is arrived at, which is what a reader would have written too.
      if (this.emitted.has(state)) {
        this.duplicated += 1;
        if (process.env.MV_DEFLAT_DEBUG === '1' && this.duplicated <= 5) {
          console.error('deflat: duplicate', state, 'depth', depth, 'stop', [...stop.keys()].slice(0, 6));
        }
        const cap = Number(process.env.MV_DEFLAT_DUP) || 2;
        if (this.duplicated > this.blocks.size * cap) return this.fail('too much shared code');
      }
      if (steps > this.blocks.size + 2) return this.fail('loop without progress');
      steps += 1;
      const statements = this.blocks.get(state);
      if (!statements) return this.fail(`state ${state} is not a block`);
      this.emitted.add(state);
      const term = terminatorOf(statements, this.name);
      if (!term) return this.fail(`state ${state} ends in something unknown`);
      const head = bodyText(statements);
      if (head) lines.push(indent(head, depth));
      if (term.kind === 'exit') {
        lines.push(indent(term.statement.text, depth));
        return lines.join('\n');
      }
      if (term.kind === 'jump') {
        const next = `${term.to}`;
        if (stop.has(next)) {
          const action = stop.get(next);
          if (action) lines.push(indent(action, depth));
          return lines.join('\n');
        }
        state = next;
        continue;
      }
      if (term.otherwise === null) return this.fail(`state ${state} branches to nowhere`);
      const here = state;
      const thenKey = `${term.then}`;
      const elseKey = `${term.otherwise}`;
      // A loop: one side cannot be reached without passing this state, and it
      // comes back to it. That side is the body, the other side leaves.
      const bodyIs = side => this.reaches(side, here) && (this.dominators.get(side)?.has(here) ?? false);
      const thenLoop = bodyIs(thenKey);
      const elseLoop = bodyIs(elseKey);
      const merge = mergeOf(this.post, here);
      if (thenLoop && !elseLoop) {
        const inner = new Map(stop);
        inner.set(here, null);
        if (merge) inner.set(merge, 'break');
        const bodyLines = this.emit(thenKey, inner, depth + 1);
        if (bodyLines === '') return this.fail(`loop body at ${state} unfolded`);
        lines.push(indent(`while ${term.cond.text} do`, depth));
        lines.push(bodyLines);
        lines.push(indent('end', depth));
        if (merge) { state = merge; continue; }
        return lines.join('\n');
      }
      if (elseLoop && !thenLoop) {
        const inner = new Map(stop);
        inner.set(here, null);
        if (merge) inner.set(merge, 'break');
        const bodyLines = this.emit(elseKey, inner, depth + 1);
        if (bodyLines === '') return this.fail(`loop body at ${state} unfolded`);
        lines.push(indent(`while not (${term.cond.text}) do`, depth));
        lines.push(bodyLines);
        lines.push(indent('end', depth));
        if (merge) { state = merge; continue; }
        return lines.join('\n');
      }
      // A branch: both sides meet again at the nearest post-dominator.
      const inner = new Map(stop);
      if (merge && merge !== here) inner.set(merge, null);
      const thenLines = this.emit(thenKey, inner, depth + 1);
      if (this.bail) return '';
      const elseLines = this.emit(elseKey, inner, depth + 1);
      if (this.bail) return '';
      lines.push(indent(`if ${term.cond.text} then`, depth));
      if (thenLines) lines.push(thenLines);
      if (elseLines) {
        lines.push(indent('else', depth));
        lines.push(elseLines);
      }
      lines.push(indent('end', depth));
      if (!merge || merge === here) return lines.join('\n');
      state = merge;
    }
  }
}

/** Rewrite one dispatch loop, or `null` if its graph is not one this can read. */
function structureLoop(loop, entry) {
  const dispatch = dispatchOf(loop);
  if (!dispatch) return null;
  if (dispatch.body.namedChildren.length !== 1) return null;
  const blocks = blocksOf(dispatch);
  if (!blocks) return null;
  const start = entry ?? dispatch.states[0];
  if (!blocks.has(`${start}`)) {
    debug(`entry ${start} is not a state of this chain`);
    return null;
  }
  const deflat = new Deflat(blocks, dispatch.name, `${start}`);
  const text = deflat.emit(`${start}`, new Map(), 0);
  if (deflat.bail || !text) {
    debug(deflat.bail || 'empty');
    return null;
  }
  if (deflat.emitted.size !== blocks.size) {
    debug(`${deflat.emitted.size} of ${blocks.size} states reached`);
    return null;
  }
  return { text, states: blocks.size };
}

/** The state a loop is entered with: the last `name = N` before it. */
function entryOf(loop, name) {
  const siblings = loop.parent?.namedChildren ?? [];
  const index = siblings.findIndex(child => child.startIndex === loop.startIndex);
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const value = isStateWrite(siblings[cursor], name);
    if (value !== null) return value;
  }
  return null;
}

/** Structure every dispatch loop in the chunk that can be proved. */
function deflatten(source) {
  let out = String(source ?? '');
  let structured = 0;
  let states = 0;
  for (let round = 0; round < 64; round += 1) {
    const tree = parse(out);
    if (!tree) break;
    const loops = [];
    walk(tree.rootNode, node => {
      if (node.type === 'while_statement' || node.type === 'repeat_statement') loops.push(node);
    });
    let changed = false;
    for (const loop of loops) {
      const dispatch = dispatchOf(loop);
      if (!dispatch) continue;
      const result = structureLoop(loop, entryOf(loop, dispatch.name));
      if (!result) continue;
      out = `${out.slice(0, loop.startIndex).replace(/\s*$/, '')}\n${result.text}${out.slice(loop.endIndex)}`;
      structured += 1;
      states += result.states;
      changed = true;
      break;
    }
    if (!changed) break;
  }
  return { code: structureLayout(out) || out, structured, states };
}

module.exports = { deflatten, dispatchOf, blocksOf, terminatorOf, structureLoop, mergeOf };
