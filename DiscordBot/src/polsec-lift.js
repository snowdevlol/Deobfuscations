'use strict';

// Path lifting for a Fulcrum / Polsec wrapper.
//
// The wrapper has no readable program in it. What it has is a dispatch loop:
//
//   while true do local J = m(U, g); local x = J // 256; local h = J % 256
//     local s = (x // 6 + 416392) % 17
//     if s == 4 then if 1323209 == x then if h <= 28 then … end end … end
//
// `m` is a small generator, so the next state is a number the loop computes, and
// the program is the sequence of branches that number selects. Nothing about the
// original source survives — but the *executed* branches do, and they can be
// read back out of the file: a trace of (s, x, h) plus the branch each triple
// selects gives the statements the wrapper ran, in the order it ran them.
//
// This module does exactly that and nothing more:
//   * it folds pure numeric expressions, so `(125+256-23)-((125+256-23)//256)*256`
//     is reported as `102`;
//   * it writes an else-free chain of tests as one `and` condition, and continues
//     a statement that is too long to read at its own commas;
//   * it resolves a branch only when the condition becomes a known value;
//   * an unresolved branch is kept as one comment line, never as a guess.
// VM registers (`W[...]`) are the wrapper's own state and keep their names.
const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');

// Two sentinels for evidence the trace does carry but that is not a number:
// `NIL` is a name the trace saw hold nil, `NOT_NIL` a name it saw hold something.
// Neither is ever printed as a value; they only answer `== nil` and `~= nil`.
const NIL = Symbol('nil');
const NOT_NIL = Symbol('not-nil');

const BINARY = new Set(['+', '-', '*', '/', '//', '%', '^', '==', '~=', '<', '<=', '>', '>=', 'and', 'or', '..']);
const MAX_LISTED_STATEMENTS = 4000;

// The five constants of a dispatch fetch identify the loop it belongs to:
//   local x = J // 256; local h = J % 256; local s = (x // 6 + 416392) % 17
// The same wrapper ships several such loops (some are decoys that ran), and their
// small state numbers collide, so a step is only ever resolved against the loop
// that produced it.
// A fetch may be written `while true do …` or `repeat …`, and the state group is
// sometimes computed behind an extra gate (`if E then local s = …`). Both shapes
// are the same dispatch, so both are matched — one source string, shared with the
// worker, so the two can never drift apart.
const DISPATCH_FETCH_SOURCE = 'local\\s+([A-Za-z_]\\w*)\\s*=\\s*([A-Za-z_]\\w*)\\s*(\\/\\/|%)\\s*(\\d+)\\s*;'
  + '\\s*local\\s+([A-Za-z_]\\w*)\\s*=\\s*([A-Za-z_]\\w*)\\s*(\\/\\/|%)\\s*(\\d+)\\s*;'
  + '(?:\\s*if\\s+[A-Za-z_]\\w*\\s+then)?'
  + '\\s*local\\s+([A-Za-z_]\\w*)\\s*=\\s*\\(\\s*([A-Za-z_]\\w*)\\s*'
  + '(?:\\/\\/\\s*(\\d+)\\s*)?\\+\\s*(\\d+)\\s*\\)\\s*%\\s*(\\d+)\\s*;';
const DISPATCH_FETCH = new RegExp(DISPATCH_FETCH_SOURCE, 'g');

// What a fetch says, or null when the text only looks like one. The names are the
// wrapper's own choice — a variant may call the word `q` and the state `st` — so
// they are read out of the fetch instead of assumed. The three statements must
// agree: one word, a split of that word into two halves, the state taken from one
// of the halves.
//
// Two shapes occur. `x = J // D; h = J % D` keeps the high part in x, and
// `x = J % D; h = J // D` keeps the low part there; either way the word is
// `x * D + h` or `h * D + x` exactly. The state is either `(x // S + A) % M` or
// `(x + A) % M`, which is the same formula with S = 1.
function parseFetch(match) {
  if (!match) return null;
  const xName = match[1];
  const word = match[2];
  const xOp = match[3];
  const xDiv = Number(match[4]);
  const hName = match[5];
  const wordForH = match[6];
  const hOp = match[7];
  const hMod = Number(match[8]);
  const stateName = match[9];
  const xForState = match[10];
  const sDiv = match[11] === undefined ? 1 : Number(match[11]);
  const sAdd = Number(match[12]);
  const sMod = Number(match[13]);
  if (word !== wordForH || xForState !== xName) return null;
  if (xOp === hOp || xDiv !== hMod) return null;
  if (![xDiv, sDiv, sAdd, sMod].every(Number.isFinite) || !sMod) return null;
  // `x = J // D` means the word is x * D + h; `x = J % D` means it is h * D + x.
  const swapped = xOp === '%';
  return {
    names: { word, x: xName, h: hName, state: stateName },
    divisor: xDiv,
    swapped,
    constants: [xDiv, sDiv, sAdd, sMod],
    // The five numbers the trace carries: the split orientation, then the
    // divisor, the state's divisor, its addend and its modulus.
    wire: [swapped ? 1 : 0, xDiv, sDiv, sAdd, sMod],
    signature: [swapped ? 'mod' : 'div', xDiv, sDiv, sAdd, sMod].join(':'),
  };
}

// `h * D + x` when the split is written the other way round.
function wordOf(loop, x, h) {
  const divisor = loop ? loop.divisor : 256;
  return loop && loop.swapped ? h * divisor + x : x * divisor + h;
}

// A second shape of dispatch: no state at all. The loop splits the word and tests
// the halves themselves — `if 419869 < x then if 1013270 > x then …` — so the
// branch is selected by a range, not by a number the wrapper computed. The fetch
// is the same three-into-two split, minus the state line.
const RANGE_SITE_BASE = 1000;

const RANGE_FETCH_SOURCE = 'local\\s+([A-Za-z_]\\w*)\\s*=\\s*([A-Za-z_]\\w*)\\s*(\\/\\/|%)\\s*(\\d+)\\s*;'
  + '\\s*local\\s+([A-Za-z_]\\w*)\\s*=\\s*([A-Za-z_]\\w*)\\s*(\\/\\/|%)\\s*(\\d+)\\s*;';

function parseRangeFetch(match) {
  if (!match) return null;
  const xName = match[1];
  const word = match[2];
  const xOp = match[3];
  const divisor = Number(match[4]);
  const hName = match[5];
  const wordForH = match[6];
  const hOp = match[7];
  const hMod = Number(match[8]);
  if (word !== wordForH || xOp === hOp || divisor !== hMod) return null;
  if (!Number.isFinite(divisor) || !divisor) return null;
  const swapped = xOp === '%';
  return {
    names: { word, x: xName, h: hName },
    divisor,
    swapped,
    wire: [swapped ? 1 : 0, divisor, 0, 0, 0],
    signature: [swapped ? 'mod' : 'div', divisor, 0, 0, 0].join(':'),
  };
}

// A fetch the state pattern already owns is a state fetch, whatever follows it.
function stateFetchAt(source, index) {
  return new RegExp(`^${DISPATCH_FETCH_SOURCE}`).test(source.slice(index));
}

function loopAt(root, index) {
  let node = root.descendantForIndex(index);
  while (node && node.type !== 'while_statement' && node.type !== 'repeat_statement') {
    node = node.parent;
  }
  return node;
}

// The loops that dispatch on a range instead of a state number.
function rangeLoops(source, root, stateLoops) {
  const owned = new Set((stateLoops || dispatchLoops(source, root)).map(loop => loop.node.id));
  const pattern = new RegExp(RANGE_FETCH_SOURCE, 'g');
  const loops = [];
  const seen = new Set();
  let match;
  while ((match = pattern.exec(source))) {
    if (stateFetchAt(source, match.index)) continue;
    const parsed = parseRangeFetch(match);
    if (!parsed) continue;
    const node = loopAt(root, match.index);
    if (!node || owned.has(node.id) || seen.has(node.id)) continue;
    seen.add(node.id);
    loops.push({
      index: RANGE_SITE_BASE + loops.length,
      node,
      names: parsed.names,
      divisor: parsed.divisor,
      swapped: parsed.swapped,
      signature: parsed.signature,
      range: true,
    });
  }
  return loops;
}

function unwrap(node) {
  let current = node;
  while (current && current.type === 'parenthesized_expression') current = current.namedChildren[0];
  return current;
}

const COMPARISON_OPS = new Set(['<', '<=', '>', '>=', '==', '~=']);

// A condition as a function of the numbers the trace carries, or null when it
// asks about something else — a register, a memo flag, a global. Null is not
// "false": it means this pass cannot answer, and the caller says so.
function predicateOf(condition, known) {
  const node = unwrap(condition);
  if (!node) return null;
  if (node.type === 'unary_expression') {
    const operand = predicateOf(node.namedChildren[0], known);
    return operand ? env => !operand(env) : null;
  }
  if (node.type === 'identifier') {
    if (!known.has(node.text)) return null;
    return env => truthy(env.get(node.text));
  }
  if (node.type !== 'binary_expression') return null;
  const operator = node.children.find(child => !child.isNamed);
  if (!operator) return null;
  const leftNode = node.namedChildren[0];
  const rightNode = node.namedChildren[1];
  if (operator.type === 'and' || operator.type === 'or') {
    const left = predicateOf(leftNode, known);
    const right = predicateOf(rightNode, known);
    if (!left || !right) return null;
    return operator.type === 'and'
      ? env => left(env) && right(env)
      : env => left(env) || right(env);
  }
  if (!COMPARISON_OPS.has(operator.type)) return null;
  const side = value => {
    const clean = unwrap(value);
    if (!clean) return null;
    if (clean.type === 'number') {
      const number = Number(clean.text);
      return Number.isFinite(number) ? { number } : null;
    }
    if (clean.type === 'identifier' && known.has(clean.text)) return { name: clean.text };
    return null;
  };
  const left = side(leftNode);
  const right = side(rightNode);
  if (!left || !right) return null;
  const read = (half, env) => ('number' in half ? half.number : env.get(half.name));
  const op = operator.type;
  return env => {
    const a = read(left, env);
    const b = read(right, env);
    if (typeof a !== 'number' || typeof b !== 'number') return null;
    switch (op) {
      case '<': return a < b;
      case '<=': return a <= b;
      case '>': return a > b;
      case '>=': return a >= b;
      case '==': return a === b;
      default: return a !== b;
    }
  };
}

// `if c then … elseif d then … else … end` as a list of branches: each one a
// condition, the block it runs, and — when the block is only another `if` — the
// next fork of the same dispatch.
function branchesOf(ifNode) {
  const branches = [];
  const kids = ifNode.namedChildren;
  if (ifNode.type === 'if_statement') {
    if (kids.length >= 2) branches.push({ condition: kids[0], block: kids[1] });
    for (const kid of kids.slice(2)) {
      if (kid.type === 'elseif_statement') {
        branches.push({ condition: kid.namedChildren[0], block: kid.namedChildren[1] });
      } else if (kid.type === 'else_statement') {
        branches.push({ condition: null, block: kid.namedChildren[0] });
      }
    }
  } else if (kids.length >= 2) {
    branches.push({ condition: kids[0], block: kids[1] });
  }
  return branches;
}

function continuationOf(block) {
  if (!block) return null;
  const named = block.namedChildren;
  return named.length === 1 && named[0].type === 'if_statement' ? named[0] : null;
}

// ---- what a leaf means as a range --------------------------------------
//
// A fork on `x` and `h` is a range test, and a chain of them is an interval: the
// nesting is a conjunction, `or` is a union, `not` is a complement, and the
// `else` of a level is the complement of every branch before it. The halves are
// integers — a word split by `//` and `%` — so `< 5` and `<= 4` are one bound.
const MIRROR_OP = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '==': '==', '~=': '~=' };

function normalise(list) {
  const sorted = list.filter(([lo, hi]) => lo <= hi).sort((left, right) => left[0] - right[0]);
  const out = [];
  for (const [lo, hi] of sorted) {
    const last = out[out.length - 1];
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}

function listIntersect(left, right) {
  const out = [];
  for (const [alo, ahi] of left) {
    for (const [blo, bhi] of right) {
      const lo = Math.max(alo, blo);
      const hi = Math.min(ahi, bhi);
      if (lo <= hi) out.push([lo, hi]);
    }
  }
  return normalise(out);
}

function listUnion(left, right) {
  return normalise([...left, ...right]);
}

function listComplement(list) {
  const out = [];
  let cursor = -Infinity;
  for (const [lo, hi] of list) {
    if (lo > cursor) out.push([cursor, lo - 1]);
    cursor = Math.max(cursor, hi + 1);
  }
  // Nothing is left above an interval that already reached infinity; pushing a
  // `[Infinity, Infinity]` point there would invent a bound that does not exist.
  if (cursor !== Infinity) out.push([cursor, Infinity]);
  return normalise(out);
}

function boundsFor(op, value) {
  switch (op) {
    case '<': return [[-Infinity, value - 1]];
    case '<=': return [[-Infinity, value]];
    case '>': return [[value + 1, Infinity]];
    case '>=': return [[value, Infinity]];
    case '==': return [[value, value]];
    default: return listComplement([[value, value]]);
  }
}

function numberOrName(node, known) {
  const clean = unwrap(node);
  if (!clean) return null;
  if (clean.type === 'number') {
    const number = Number(clean.text);
    return Number.isFinite(number) ? { number } : null;
  }
  if (clean.type === 'identifier' && known.has(clean.text)) return { name: clean.text };
  return null;
}

// What a condition says as bounds: a list of `{ name, list }`, or null when it
// says something bounds cannot hold (a register, a flag, two variables at once).
function constraintOf(condition, known) {
  const node = unwrap(condition);
  if (!node) return null;
  if (node.type === 'unary_expression') {
    const inner = constraintOf(node.namedChildren[0], known);
    if (!inner || inner.length !== 1) return null;
    return [{ name: inner[0].name, list: listComplement(inner[0].list) }];
  }
  if (node.type !== 'binary_expression') return null;
  const operator = node.children.find(child => !child.isNamed);
  if (!operator) return null;
  const leftNode = node.namedChildren[0];
  const rightNode = node.namedChildren[1];
  if (operator.type === 'and') {
    const left = constraintOf(leftNode, known);
    const right = constraintOf(rightNode, known);
    return left && right ? [...left, ...right] : null;
  }
  if (operator.type === 'or') {
    const left = constraintOf(leftNode, known);
    const right = constraintOf(rightNode, known);
    if (!left || !right || left.length !== 1 || right.length !== 1) return null;
    if (left[0].name !== right[0].name) return null;
    return [{ name: left[0].name, list: listUnion(left[0].list, right[0].list) }];
  }
  if (!COMPARISON_OPS.has(operator.type)) return null;
  const left = numberOrName(leftNode, known);
  const right = numberOrName(rightNode, known);
  if (!left || !right) return null;
  const leftIsNumber = 'number' in left;
  if (leftIsNumber === ('number' in right)) return null;
  const name = leftIsNumber ? right.name : left.name;
  const value = leftIsNumber ? left.number : right.number;
  const op = leftIsNumber ? MIRROR_OP[operator.type] : operator.type;
  return [{ name, list: boundsFor(op, value) }];
}

function boundsText(name, list) {
  // An empty list is not "no bound": it is a condition no value can satisfy.
  if (!list.length) return 'unreachable';
  const pieces = list.map(([lo, hi]) => {
    if (lo === -Infinity && hi === Infinity) return 'any';
    if (lo === -Infinity) return `<= ${hi}`;
    if (hi === Infinity) return `>= ${lo}`;
    if (lo === hi) return `== ${lo}`;
    return `in ${lo}..${hi}`;
  });
  return `${name} ${pieces.join(' or ')}`;
}

function forkOf(ifNode, known) {
  const branches = branchesOf(ifNode).map(branch => {
    const next = continuationOf(branch.block);
    return {
      text: branch.condition ? branch.condition.text.trim() : null,
      test: branch.condition ? predicateOf(branch.condition, known) : null,
      bound: branch.condition ? constraintOf(branch.condition, known) : null,
      block: next ? null : branch.block,
      next: next ? forkOf(next, known) : null,
    };
  });
  return { branches };
}

// Descend the fork with the numbers of one step. A branch whose condition this
// pass cannot answer stops the descent: the leaf is reported as unresolved
// rather than guessed.
function leafFor(fork, env) {
  if (!fork) return null;
  for (const branch of fork.branches) {
    if (!branch.text) return branch.next ? leafFor(branch.next, env) : { block: branch.block };
    const value = branch.test ? branch.test(env) : null;
    if (value === null) return null;
    if (!value) continue;
    return branch.next ? leafFor(branch.next, env) : { block: branch.block };
  }
  return null;
}

const MAX_RANGE_LEAVES = 4000;

// Every range-dispatched loop, its fork, and the leaves of that fork with the
// conditions that lead there. Static, like the state table: nothing is decided.
function rangeTrees(source) {
  const tree = parseSource(source);
  const root = tree.rootNode;
  const loops = rangeLoops(source, root);
  const sites = [];
  let leaves = 0;
  let trimmed = 0;
  for (const loop of loops) {
    const known = new Set([loop.names.x, loop.names.h, loop.names.word]);
    const block = loop.node.childForFieldName('body')
      || loop.node.namedChildren.find(child => child.type === 'block');
    const first = block && block.namedChildren.find(child => child.type === 'if_statement');
    const fork = first ? forkOf(first, known) : null;
    const listed = [];
    if (fork) {
      // The context is what the way down has already required: a map of the
      // bounds on each half, or `known: false` once a condition said something
      // bounds cannot hold — a leaf then gets no interval rather than a wrong one.
      const knownBounds = (context, constraints) => {
        const next = { known: context.known, bounds: new Map(context.bounds) };
        if (!constraints) { next.known = false; return next; }
        for (const { name, list } of constraints) {
          const existing = next.bounds.get(name);
          next.bounds.set(name, existing ? listIntersect(existing, list) : list);
        }
        return next;
      };
      const textOf = when => when.filter(text => text !== 'else').join(' and ');
      (function flatten(node, context, when) {
        const previous = [];
        let previousKnown = true;
        for (const branch of node.branches) {
          if (!branch.text) {
            // `else` is the complement of every branch before it at this level.
            let complement = null;
            if (previousKnown && previous.length) {
              const name = previous[0].name;
              if (previous.every(entry => entry.name === name)) {
                let union = [];
                for (const entry of previous) union = listUnion(union, entry.list);
                complement = [{ name, list: listComplement(union) }];
              }
            }
            const next = knownBounds(context, complement);
            const chain = [...when, 'else'];
            if (branch.next) { flatten(branch.next, next, chain); continue; }
            if (branch.block) listed.push(leafOf(branch, next, chain));
            continue;
          }
          if (branch.bound) previous.push(...branch.bound);
          else previousKnown = false;
          const next = knownBounds(context, branch.bound);
          const chain = [...when, branch.text];
          if (branch.next) { flatten(branch.next, next, chain); continue; }
          if (branch.block) listed.push(leafOf(branch, next, chain));
        }
      })(fork, { known: true, bounds: new Map() }, []);

      function leafOf(branch, context, chain) {
        if (leaves >= MAX_RANGE_LEAVES) { trimmed += 1; return null; }
        leaves += 1;
        const when = textOf(chain);
        const entries = context.known ? [...context.bounds] : [];
        const bounds = entries.some(([, list]) => !list.length)
          ? 'unreachable'
          : entries.map(([name, list]) => boundsText(name, list)).join(', ');
        return {
          when: when || 'every step',
          bounds,
          lines: layOut(formatLua(foldNumericConstants(branch.block.text)).map(line => respace(line))),
        };
      }
      for (let index = listed.length - 1; index >= 0; index -= 1) {
        if (!listed[index]) listed.splice(index, 1);
      }
    }
    sites.push({
      index: loop.index,
      names: loop.names,
      divisor: loop.divisor,
      swapped: loop.swapped,
      header: `site ${loop.index}: ${wordFormula(loop)}, no state — branches on a range of `
        + `${loop.names.x} and ${loop.names.h}`,
      fork,
      leaves: listed,
    });
  }
  return { sites, leaves, trimmed };
}

function renderRangeTrees(table) {
  const note = text => `-- ${String(text).replace(/[\r\n\t]+/g, ' ')}`;
  const lines = [];
  lines.push(note('==== range-dispatched loops (no state variable) ===='));
  const total = table.sites.reduce((sum, site) => sum + site.leaves.length, 0);
  const leaves = `${total} ${total === 1 ? 'leaf' : 'leaves'}`;
  const loops = `${table.sites.length} ${table.sites.length === 1 ? 'loop' : 'loops'}`;
  lines.push(note(`${leaves} in ${loops} that branch on the halves themselves`));
  lines.push(note('each leaf is headed by the conditions that lead to it; nothing here was executed'
    + ', only constant arithmetic is folded, and an else-free chain of tests is one condition'));
  if (table.trimmed) lines.push(note(`${table.trimmed} further leaves were not listed (limit ${MAX_RANGE_LEAVES})`));
  for (const site of table.sites) {
    lines.push('');
    lines.push(note(`${site.header}, ${site.leaves.length} ${site.leaves.length === 1 ? 'leaf' : 'leaves'}`));
    if (!site.leaves.length) {
      lines.push(note('(no range test found in this loop)'));
      continue;
    }
    for (const leaf of site.leaves) {
      const when = leaf.when.length > 300 ? `${leaf.when.slice(0, 300)} …` : leaf.when;
      lines.push(note(`when ${when}${leaf.bounds ? ` (${leaf.bounds})` : ''}`));
      // A leaf is a block lifted out of a loop body: it may end in `return`,
      // which Lua allows only as the last statement of a block, and the next
      // leaf's statements follow it. Each leaf is therefore written as its own
      // block, so the table is Lua that parses instead of statements stacked
      // after a return.
      lines.push(...asBlock(leaf.lines, { always: true }));
    }
  }
  return lines.join('\n') + '\n';
}

// The two static sections as one file: a contents list first, then the sections.
// A 15,000-line table is only useful if a reader can find the site they want, so
// every site gets a line number, and the numbers are counted from the file the
// reader has — including the contents list itself.
function renderStaticTables(stateTables, rangeTables, options = {}) {
  const stateLines = renderStateTable(stateTables).split('\n');
  const rangeLines = renderRangeTrees(rangeTables).split('\n');
  const body = [...stateLines, ...rangeLines];
  const headers = [];
  body.forEach((line, position) => {
    const match = /^-- site (\d+): (.*), (\d+) (states?|leaf|leaves)$/.exec(line);
    if (match) headers.push({ position, index: Number(match[1]), formula: match[2], count: match[3], unit: match[4] });
  });
  // Two lines of heading, then one line per site; the width of a line number does
  // not change it, because the numbers are padded.
  const contentsLength = headers.length + 2;
  // The line numbers count from the top of the file this section lands in, so the
  // lines already written above it are part of the arithmetic.
  const offset = Number(options.offset) || 0;
  const contents = ['-- ==== contents ===='];
  contents.push(`-- ${headers.length} sites; a line number points at the line in this file where that site starts`);
  for (const header of headers) {
    const line = String(offset + contentsLength + header.position + 2).padStart(6, '0');
    const kind = /^state/.test(header.unit) ? 'state' : 'range';
    contents.push(`-- site ${String(header.index).padEnd(5)} ${kind.padEnd(6)} `
      + `${String(`${header.count} ${header.unit}`).padEnd(13)} line ${line}  ${header.formula}`);
  }
  return [...contents, '', ...body].join('\n');
}

function fetchSignature(text) {
  const parsed = parseFetch(new RegExp(DISPATCH_FETCH_SOURCE).exec(text));
  return parsed ? parsed.signature : null;
}

let parser = null;
// Parsing a 450 KB payload costs seconds, so the tree is kept for the file it
// came from: the probe scan and the lift are the same parse, not two.
let parsed = { source: null, tree: null };
function parseSource(source) {
  if (parsed.source === source && parsed.tree) return parsed.tree;
  const tree = getParser().parse(source);
  parsed = { source, tree };
  return tree;
}

function getParser() {
  if (!parser) {
    parser = new Parser();
    parser.setLanguage(Luau);
  }
  return parser;
}

function truthy(value) {
  return !(value === false || value === null || value === undefined || value === 0
    || value === NIL || value === NOT_NIL);
}

// `X == nil` / `X ~= nil` where X's nil-ness came from the trace.
function nilnessOf(value) {
  if (value === NIL) return true;
  if (value === NOT_NIL) return false;
  return undefined;
}

function operatorOf(node) {
  for (const child of node.children) {
    if (!child.isNamed && BINARY.has(child.text)) return child.text;
  }
  return null;
}

function evaluate(node, env) {
  if (!node) return null;
  switch (node.type) {
    case 'number': {
      const text = node.text.replace(/_/g, '');
      if (/^0[xX]/.test(text)) return parseInt(text, 16);
      if (/^0[bB]/.test(text)) return parseInt(text.slice(2), 2);
      const value = Number(text);
      return Number.isFinite(value) ? value : null;
    }
    case 'identifier':
      return env.has(node.text) ? env.get(node.text) : null;
    case 'nil':
      return NIL;
    // A register the trace probed is keyed by its written form: `W[202]`.
    case 'bracket_index_expression':
    case 'index_expression':
      return env.has(node.text) ? env.get(node.text) : null;
    case 'parenthesized_expression':
      return evaluate(node.namedChildren[0], env);
    case 'unary_expression': {
      const value = evaluate(node.namedChildren[0], env);
      if (value === null) return null;
      const op = node.children[0].text;
      if (op === '-') return -value;
      if (op === 'not') return !truthy(value);
      return null;
    }
    case 'binary_expression': {
      const [left, right] = node.namedChildren;
      const op = operatorOf(node);
      const a = evaluate(left, env);
      if (op === 'and') return a === null ? null : truthy(a) ? evaluate(right, env) : a;
      if (op === 'or') return a === null ? null : truthy(a) ? a : evaluate(right, env);
      const b = evaluate(right, env);
      if (op === '==' || op === '~=') {
        const na = nilnessOf(a);
        const nb = nilnessOf(b);
        if (na !== undefined || nb !== undefined) {
          let answer;
          if (na !== undefined && nb !== undefined) answer = na === nb;
          else {
            // One side is evidence, the other may be a value this pass does not
            // know. Unknown is never treated as non-nil.
            const other = na !== undefined ? b : a;
            if (other === null) return null;
            answer = (na !== undefined ? na : nb) === true ? false : null;
          }
          if (answer === null) return null;
          return op === '==' ? answer : !answer;
        }
      }
      if (a === null || b === null) return null;
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? null : a / b;
        case '//': return b === 0 ? null : Math.floor(a / b);
        case '%': return b === 0 ? null : ((a % b) + b) % b;
        case '^': return Math.pow(a, b);
        case '==': return a === b;
        case '~=': return a !== b;
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        case '..': return String(a) + String(b);
        default: return null;
      }
    }
    case 'if_expression': {
      const parts = node.namedChildren;
      for (let index = 0; index + 1 < parts.length; index += 2) {
        const condition = evaluate(parts[index], env);
        if (condition === null) return null;
        if (truthy(condition)) return evaluate(parts[index + 1], env);
      }
      return parts.length % 2 ? evaluate(parts[parts.length - 1], env) : null;
    }
    default:
      return null;
  }
}

// A number as Lua source, or `null` when Lua would not read it back the same.
// `String(1e21)` is `1e+21`, which is not a Lua numeral, so those are left alone.
const EMPTY_ENV = new Map();
function numericText(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const text = String(value);
  return /e/i.test(text) ? null : text;
}

/**
 * Fold constant arithmetic in a piece of code, leaving everything else as it is.
 *
 * A byte table is data, but the wrapper writes it as arithmetic: 118 arrives as
 * `(88 + 30) - 30`, and a masked byte as `x - (x // 256) * 256`. Constant
 * arithmetic is decidable without running anything, so the static sections get
 * the numbers a reader wants — and no branch is decided by doing it.
 */
function foldNumericConstants(text) {
  let root;
  try {
    root = getParser().parse(text).rootNode;
  } catch {
    return text;
  }
  const edits = [];
  (function visit(node) {
    if (node.type === 'binary_expression' || node.type === 'unary_expression'
        || node.type === 'parenthesized_expression') {
      const folded = numericText(evaluate(node, EMPTY_ENV));
      // The outermost foldable node wins: `((1 + 2) * 3)` becomes `9`, not `(3 * 3)`.
      if (folded !== null && folded !== node.text) edits.push({ start: node.startIndex, end: node.endIndex, replacement: folded });
      if (folded !== null) return;
    }
    for (const child of node.namedChildren) visit(child);
  })(root);
  if (!edits.length) return text;
  // A value dropped into a spot the obfuscator left tight — `then(199+1)else` — would
  // read `then200else`, which is not Luau. A space goes in wherever a digit now
  // meets a word character.
  for (const edit of edits) {
    const before = text[edit.start - 1] || '';
    const after = text[edit.end] || '';
    if (/[A-Za-z0-9_]/.test(before) && /^[0-9]/.test(edit.replacement)) edit.replacement = ` ${edit.replacement}`;
    if (/[A-Za-z0-9_]/.test(after) && /[0-9]$/.test(edit.replacement)) edit.replacement = `${edit.replacement} `;
  }
  let out = text;
  for (const edit of edits.reverse()) out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
  return out;
}

// Rebuild an expression with every pure constant replaced by its value.
function foldExpression(node, env) {
  if (!node) return '';
  const value = evaluate(node, env);
  if (value === NIL) return 'nil';
  if (value === NOT_NIL) return node.text;
  if (value !== null) return typeof value === 'string' ? JSON.stringify(value) : String(value);
  switch (node.type) {
    case 'parenthesized_expression':
      return `(${foldExpression(node.namedChildren[0], env)})`;
    case 'unary_expression':
      return `${node.children[0].text}${foldExpression(node.namedChildren[0], env)}`;
    case 'binary_expression': {
      const [left, right] = node.namedChildren;
      return `${foldExpression(left, env)} ${operatorOf(node)} ${foldExpression(right, env)}`;
    }
    case 'if_expression': {
      const parts = node.namedChildren;
      let text = 'if ';
      for (let index = 0; index + 1 < parts.length; index += 2) {
        if (index) text += 'elseif ';
        text += `${foldExpression(parts[index], env)} then ${foldExpression(parts[index + 1], env)} `;
      }
      return `${text}else ${foldExpression(parts[parts.length - 1], env)}`;
    }
    case 'field': {
      const parts = node.namedChildren;
      if (parts.length > 1) return `${foldExpression(parts[0], env)} = ${foldExpression(parts[1], env)}`;
      return foldExpression(parts[0], env);
    }
    case 'table_constructor': {
      // A byte table is data, and a reader wants the bytes: fold every entry.
      // Long tables are laid out one entry per line by `layOut` afterwards.
      return `{${node.namedChildren.map(item => foldExpression(item, env)).join(',')}}`;
    }
    case 'expression_list':
    case 'variable_list':
    case 'arguments':
    case 'function_call':
    case 'bracket_index_expression':
    case 'index_expression':
      return foldChildren(node, env);
    default:
      // Anything else — a function body, a name, a string — is reported exactly
      // as the file writes it.
      return node.text;
  }
}

// Anything else — calls, indexes, arguments — is rebuilt from its own children
// so that the numbers inside it are folded too.
function foldChildren(node, env) {
  let out = '';
  for (const child of node.children) {
    if (child.isNamed) {
      const piece = foldExpression(child, env);
      if (out && /[A-Za-z0-9_]$/.test(out) && /^[A-Za-z0-9_]/.test(piece)) out += ' ';
      out += piece;
      continue;
    }
    if (BINARY.has(child.text)) {
      out = `${out.replace(/\s+$/, '')} ${child.text} `;
      continue;
    }
    out += child.text;
  }
  return out;
}

function foldStatement(node, env) {
  switch (node.type) {
    case 'assignment_statement': {
      const variables = node.childForFieldName('variables') || node.namedChildren[0];
      const values = node.childForFieldName('values') || node.namedChildren[1];
      if (values && values.namedChildren.some(item => item.type === 'function_definition')) return node.text;
      return `${variables.text} = ${values ? values.namedChildren.map(item => foldExpression(item, env)).join(', ') : ''}`;
    }
    case 'return_statement': {
      const values = node.namedChildren[0];
      return `return ${values ? values.namedChildren.map(item => foldExpression(item, env)).join(', ') : ''}`;
    }
    case 'function_declaration':
    case 'function_definition':
    case 'local_function':
      // A helper the wrapper needs is reported in full: it is real code, and it
      // is usually the decoder a reader wants to see.
      return node.text;
    default:
      return node.text;
  }
}

// The wrapper writes every statement on one line, and a decoder is a single
// 3 KB line. Printing the lifted statements back out is mechanical — statements
// on their own lines, blocks indented — and it never touches expression text,
// which is already folded. Nothing is reordered and nothing is added.
const NO_SEMICOLON = new Set(['if_statement', 'while_statement', 'for_statement', 'repeat_statement',
  'do_statement', 'function_declaration', 'function_definition', 'local_function', 'comment',
  'empty_statement', 'elseif_statement', 'else_statement']);

function indentOf(depth) {
  return '  '.repeat(depth);
}

function blockOf(node) {
  return node.namedChildren.find(child => child.type === 'block') || null;
}

function printBlock(node, depth, out) {
  if (!node) return;
  for (const child of node.namedChildren) printStatement(child, depth, out);
}

// The next sibling that is a real node, skipping the punctuation tree-sitter
// also lists (`elseif`, `then`, `end` tokens sit between the branches).
function nextBranch(node) {
  let sibling = node.nextSibling;
  while (sibling && !sibling.isNamed) sibling = sibling.nextSibling;
  return sibling;
}

/**
 * Merge `if a then if b then … end end` into `if a and b then … end`.
 *
 * The obfuscator nests its dispatch tests one inside the other, up to 70 levels
 * in the Polsec sample, and two thirds of the file's lines were indentation. The
 * merge is exact — `a and b` short-circuits in the same order, and it is only
 * done when the outer body holds nothing but the inner test and neither has an
 * `else` — so the table reads as the conditions it tests instead of as a
 * staircase.
 */
function mergedCondition(condition) {
  const text = condition ? condition.text.trim() : '';
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(text) || /^(?:not\s+)?[A-Za-z_][A-Za-z0-9_.]*$/.test(text)) return text;
  if (/^[A-Za-z_][A-Za-z0-9_]*\s*(?:==|~=|<|<=|>|>=)\s*[A-Za-z_0-9'".-]+$/.test(text)) return text;
  return `(${text})`;
}

function printIf(node, depth, out) {
  let current = node;
  const chain = [];
  for (;;) {
    const condition = current.childForFieldName('condition') || current.namedChildren[0];
    const block = current.childForFieldName('consequence') || blockOf(current);
    const next = nextBranch(current);
    const alternative = next && (next.type === 'elseif_statement' || next.type === 'else_statement')
      ? next : current.childForFieldName('alternative');
    const body = block ? block.namedChildren : [];
    // Only a chain with no `else` anywhere can be merged: an inner `else` would
    // become the else of a condition it never belonged to (`if a then if b then
    // x else y end end` is not `if a and b then x else y end`).
    const inner = body.length === 1 && body[0].type === 'if_statement' ? body[0] : null;
    if (!alternative && inner && !nextBranch(inner)
        && !inner.childForFieldName('alternative')) {
      chain.push(mergedCondition(condition));
      current = body[0];
      continue;
    }
    if (chain.length) {
      chain.push(mergedCondition(condition));
      out.push(`${indentOf(depth)}if ${chain.join(' and ')} then`);
    } else {
      out.push(`${indentOf(depth)}if ${condition ? condition.text.trim() : ''} then`);
    }
    printBlock(block, depth + 1, out);
    break;
  }
  printIfRest(current, depth, out);
}

// Every `elseif` is a sibling of the `if` in this grammar, not a nested
// alternative. Following the `alternative` field reached only the first one and
// then printed `end`, which silently dropped every later branch — 407 KB of the
// Polsec sample. The chain is walked by sibling, and the field is kept as a
// fallback for the nested shape.
function printIfRest(node, depth, out) {
  let current = node;
  let keyword = 'elseif';
  for (;;) {
    let next = nextBranch(current);
    if (!next || (next.type !== 'elseif_statement' && next.type !== 'else_statement')) {
      const alternative = current.childForFieldName('alternative');
      next = alternative && alternative !== next ? alternative : null;
    }
    if (!next) break;
    if (next.type === 'else_statement') {
      out.push(`${indentOf(depth)}else`);
      printBlock(next.childForFieldName('body') || blockOf(next), depth + 1, out);
      break;
    }
    if (next.type !== 'elseif_statement') break;
    const condition = next.childForFieldName('condition') || next.namedChildren[0];
    const block = next.childForFieldName('consequence') || blockOf(next);
    out.push(`${indentOf(depth)}${keyword} ${condition ? condition.text.trim() : ''} then`);
    printBlock(block, depth + 1, out);
    current = next;
  }
  out.push(`${indentOf(depth)}end`);
}

// `do local P; a = b; b = P end` is the VM's shuffle: one temporary and a list of
// cell copies. When no copy reads a cell an earlier copy wrote, those same copies
// are one parallel assignment — every right side is read before anything is
// written — so the temporary, the `do`, and the `end` all disappear and a reader
// sees `a, b = b, a` instead of three lines and a hidden register.
const SIMPLE_TARGET = /^[A-Za-z_][A-Za-z0-9_]*(?:\[[^\]]+\])*$/;

function mentions(text, name) {
  return new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9_]|$)`).test(text);
}

// `do local P; … end` where `P` is never read again: the declaration is dead and
// the `do` around it scopes nothing. The statements inside are printed as they
// are, one level out.
function deadTemporary(node) {
  if (node.type !== 'do_statement') return null;
  const block = blockOf(node);
  if (!block) return null;
  const statements = block.namedChildren.filter(child => child.type !== 'empty_statement');
  if (!statements.length || statements[0].type !== 'variable_declaration') return null;
  const declared = statements[0].namedChildren.flatMap(child => (child.type === 'variable_list'
    ? child.namedChildren.map(item => item.text) : []));
  if (!declared.length) return null;
  const rest = statements.slice(1);
  if (!rest.length) return null;
  // Any other declaration keeps the block: dropping `do` would move a local into
  // the enclosing scope.
  if (rest.some(statement => statement.type === 'variable_declaration')) return null;
  const body = rest.map(statement => statement.text).join('\n');
  if (declared.some(name => mentions(body, name))) return null;
  return rest;
}

function swapAssignment(node) {
  if (node.type !== 'do_statement') return null;
  const block = blockOf(node);
  if (!block) return null;
  const statements = block.namedChildren.filter(child => child.type !== 'empty_statement');
  if (statements.length < 3) return null;
  const declaration = statements[0];
  if (declaration.type !== 'variable_declaration') return null;
  const declared = declaration.namedChildren.flatMap(child => (child.type === 'variable_list'
    ? child.namedChildren.map(item => item.text) : []));
  if (declared.length !== 1) return null;
  const temporary = declared[0];

  const targets = [];
  const values = [];
  const written = new Set();
  let temporaryValue = null;
  let temporaryRead = false;
  for (const statement of statements.slice(1)) {
    if (statement.type !== 'assignment_statement') return null;
    const targetList = (statement.namedChildren.find(child => child.type === 'variable_list') || { namedChildren: [] }).namedChildren;
    const valueList = (statement.namedChildren.find(child => child.type === 'expression_list') || { namedChildren: [] }).namedChildren;
    if (targetList.length !== 1 || valueList.length !== 1) return null;
    const target = targetList[0].text.trim();
    const value = valueList[0].text.trim();
    if (!SIMPLE_TARGET.test(target)) return null;
    if (!/^[A-Za-z_][A-Za-z0-9_]*(?:\[[^\]]+\])*$|^-?\d+(?:\.\d+)?$|^'.*'$|^".*"$/.test(value)) return null;
    if (target === temporary) {
      // A capture: it holds a value the copies need after they overwrite the cell
      // it came from. It is only worth rewriting if that value is still the one
      // the block started with.
      for (const earlier of written) {
        if (mentions(value, earlier)) return null;
      }
      temporaryValue = value;
      continue;
    }
    if (value !== temporary && mentions(value, temporary)) return null;
    const resolved = value === temporary ? temporaryValue : value;
    if (resolved === null) return null;
    if (value === temporary) temporaryRead = true;
    // Sequential and parallel agree only while no copy reads a cell an earlier
    // copy already wrote. The check is on what the file wrote: a read of the
    // temporary is a read of the value it captured, and that is the older one.
    if (written.has(target)) return null;
    for (const earlier of written) {
      if (mentions(value, earlier)) return null;
    }
    written.add(target);
    targets.push(target);
    values.push(resolved);
  }
  if (!temporaryRead || !targets.length) return null;
  return `${targets.join(', ')} = ${values.join(', ')}`;
}

function printStatement(node, depth, out) {
  const pad = indentOf(depth);
  const shuffle = swapAssignment(node);
  if (shuffle) {
    out.push(`${pad}${shuffle};`);
    return;
  }
  const flattened = deadTemporary(node);
  if (flattened) {
    for (const statement of flattened) printStatement(statement, depth, out);
    return;
  }
  switch (node.type) {
    case 'if_statement':
      printIf(node, depth, out);
      return;
    case 'while_statement':
    case 'do_statement':
    case 'function_declaration':
    case 'function_definition':
    case 'local_function': {
      const block = blockOf(node);
      const header = block ? node.text.slice(0, block.startIndex - node.startIndex).trim() : node.text.trim();
      out.push(`${pad}${header}`);
      printBlock(block, depth + 1, out);
      out.push(`${pad}end`);
      return;
    }
    case 'for_statement': {
      const block = blockOf(node);
      const header = block ? node.text.slice(0, block.startIndex - node.startIndex).trim() : node.text.trim();
      out.push(`${pad}${header}`);
      printBlock(block, depth + 1, out);
      out.push(`${pad}end`);
      return;
    }
    case 'repeat_statement': {
      const block = blockOf(node);
      out.push(`${pad}repeat`);
      printBlock(block, depth + 1, out);
      const tail = block ? node.text.slice(block.endIndex - node.startIndex).trim() : 'until true';
      out.push(`${pad}${tail}`);
      return;
    }
    case 'elseif_statement':
    case 'else_statement':
      // Reached directly only if a branch was not consumed by its `if`. Printing
      // it keeps the code; dropping it would lose a whole branch silently, and a
      // table that does not parse is at least visible.
      out.push(`${pad}${node.text.trim()}`);
      return;
    default: {
      if (node.type === 'empty_statement') return;
      // A decoder is an assignment whose value is a whole function; it is laid
      // out like one instead of staying a 3 KB line. `local x = …` reaches this
      // point as a declaration that wraps the assignment, so the declaration's
      // own children never hold the function value: one 21 KB decoder in the
      // Polsec sample stayed a single line because of that wrapper.
      const value = node.type === 'variable_declaration'
        ? node.namedChildren.find(child => child.type === 'assignment_statement') || node
        : node;
      const block = firstFunctionBody(value);
      if (block) {
        // Everything up to the body is the header (`x = function(a)` or
        // `H[1] = (function(...)`), and everything after it is the tail that
        // closes the function and finishes the statement (`end)(u, S, X, b);`).
        out.push(`${pad}${node.text.slice(0, block.startIndex - node.startIndex).trim()}`);
        printBlock(block, depth + 1, out);
        const tail = node.text.slice(block.endIndex - node.startIndex).trim();
        out.push(`${pad}${tail.endsWith(';') ? tail : `${tail};`}`);
        return;
      }
      const text = node.text.trim();
      if (!text) return;
      if (NO_SEMICOLON.has(node.type) || text.startsWith('--')) { out.push(`${pad}${text}`); return; }
      out.push(`${pad}${text.endsWith(';') ? text : `${text};`}`);
    }
  }
}

/**
 * The body of the first function a statement contains, outermost first.
 *
 * A decoder is not always `x = function() end`. It can be an immediately
 * invoked function — `H[1] = (function(...) ... end)(u, S, X, b)` — or a value
 * inside a call, a table or a `return`. The old rule only recognised a function
 * that was the statement's whole value, so the Polsec sample carried a
 * 415,965-character line. Any function body a statement contains is worth
 * laying out; nothing is rewritten but whitespace.
 */
function firstFunctionBody(node) {
  let found = null;
  (function scan(current) {
    if (found || !current) return;
    if (current.type === 'function_definition' || current.type === 'function_declaration') {
      const body = blockOf(current);
      if (body && body.namedChildren.length) found = body;
      return;
    }
    for (const child of current.namedChildren) scan(child);
  })(node);
  return found;
}

/**
 * Re-print Lua text with one statement per line and indented blocks.
 * @param {string} text Lua source of one or more statements
 * @returns {string[]} lines, or `[text]` when it cannot be parsed
 */
// Two statements the wrapper emits that a reader can drop without losing a
// single value: an `if` whose two sides are the same expression (`(if f then W
// else W)` is `W`), and a write to a plain register that the very next statement
// overwrites (`i = A; i = B` keeps only `B`) — as long as `A` cannot call
// anything and `B` does not read the register it is about to replace.
function pureExpression(node) {
  return !/[A-Za-z_]\w*\s*[(:]/.test(node.text);
}

function simpleTarget(node) {
  if (node.type !== 'assignment_statement') return null;
  const targets = (node.namedChildren.find(child => child.type === 'variable_list') || { namedChildren: [] }).namedChildren;
  const values = (node.namedChildren.find(child => child.type === 'expression_list') || { namedChildren: [] }).namedChildren;
  if (targets.length !== 1 || values.length !== 1) return null;
  if (targets[0].type !== 'identifier') return null;
  return { name: targets[0].text, value: values[0] };
}

// Two shuffles in a row move the same registers twice, and the pair is worth
// reading as one: `a, b = b, a; b, c = c, b` is `a, b, c = b, c, b`, and a pair
// that ends where it started (`a, b = b, a` twice) is not a statement at all.
// Only plain names are composed — an index expression can read a table the other
// statement writes — and only when the two share a register.
function parallelParts(node) {
  if (node.type !== 'assignment_statement') return null;
  const targets = (node.namedChildren.find(child => child.type === 'variable_list') || { namedChildren: [] }).namedChildren;
  const values = (node.namedChildren.find(child => child.type === 'expression_list') || { namedChildren: [] }).namedChildren;
  if (targets.length !== values.length || targets.length < 2) return null;
  if (!targets.every(child => child.type === 'identifier')) return null;
  if (!values.every(child => child.type === 'identifier')) return null;
  return {
    targets: targets.map(child => child.text),
    values: values.map(child => child.text),
    start: node.startIndex,
    end: node.endIndex,
  };
}

function composeShuffles(block, edits) {
  const statements = block.namedChildren.filter(child => child.type !== 'empty_statement' && child.type !== 'comment');
  for (let index = 0; index + 1 < statements.length; index += 1) {
    const first = parallelParts(statements[index]);
    const second = parallelParts(statements[index + 1]);
    if (!first || !second) continue;
    if (!second.targets.some(target => first.targets.includes(target))) continue;
    const carried = new Map();
    first.targets.forEach((target, at) => carried.set(target, first.values[at]));
    const final = new Map(carried);
    second.targets.forEach((target, at) => {
      const value = second.values[at];
      final.set(target, carried.has(value) ? carried.get(value) : value);
    });
    const targets = [...final.keys()];
    const values = targets.map(target => final.get(target));
    const same = targets.every((target, at) => values[at] === target);
    edits.push([first.start, second.end, same ? '' : `${targets.join(', ')} = ${values.join(', ')}`]);
  }
}

function deadWritesIn(block, edits) {
  // `;` parses as its own statement, and it must not hide the write right after
  // the one it separates.
  const statements = block.namedChildren.filter(child => child.type !== 'empty_statement' && child.type !== 'comment');
  for (let index = 0; index + 1 < statements.length; index += 1) {
    const first = simpleTarget(statements[index]);
    const second = simpleTarget(statements[index + 1]);
    if (!first || !second || first.name !== second.name) continue;
    if (!pureExpression(first.value)) continue;
    if (mentions(second.value.text, first.name)) continue;
    edits.push([statements[index].startIndex, statements[index + 1].startIndex, '']);
  }
}

function normaliseStatements(text) {
  let current = text;
  for (let pass = 0; pass < 4; pass += 1) {
    let root;
    try {
      root = getParser().parse(current).rootNode;
    } catch (error) {
      return current;
    }
    if (root.hasError) return current;
    const edits = [];
    (function walk(node) {
      if (node.type === 'if_expression') {
        const parts = node.namedChildren;
        const alternative = parts.length === 3 && parts[2].namedChildren[0];
        // The test itself must be free of calls: dropping it drops them too.
        if (alternative && parts[1].text === alternative.text && pureExpression(parts[0])) {
          // `(if c then W else W)` is `(W)` and then `W`: the parentheses around a
          // single name carry nothing, so they go too.
          const parent = node.parent;
          const wrapped = parent && parent.type === 'parenthesized_expression' && parent.namedChildren.length === 1;
          edits.push([wrapped ? parent.startIndex : node.startIndex, wrapped ? parent.endIndex : node.endIndex, parts[1].text]);
        }
      }
      if (node.type === 'block' || node.type === 'chunk') {
        deadWritesIn(node, edits);
        composeShuffles(node, edits);
      }
      for (const child of node.namedChildren) walk(child);
    })(root);
    if (!edits.length) return current;
    // A statement that is dropped can hold a test that is also collapsed: only
    // the outermost edit of each stretch is applied, and the next pass sees what
    // is left.
    edits.sort((left, right) => left[0] - right[0]);
    const kept = [];
    let reached = -1;
    for (const edit of edits) {
      if (edit[0] < reached) continue;
      kept.push(edit);
      reached = edit[1];
    }
    let next = current;
    for (const [start, end, replacement] of kept.reverse()) {
      next = next.slice(0, start) + replacement + next.slice(end);
    }
    current = next;
  }
  return current;
}

function formatLua(source) {
  let text = normaliseStatements(source);
  // A shuffle pair that cancels leaves nothing behind, and nothing is not a line.
  if (!text.trim()) return [];
  const lines = [];
  try {
    let root = getParser().parse(text).rootNode;
    // A rewrite that does not parse is not a rewrite: the block is printed as it
    // came in rather than as something broken.
    if (root.hasError && text !== source) {
      text = source;
      root = getParser().parse(text).rootNode;
    }
    if (root.hasError) return [text];
    printBlock(root, 0, lines);
  } catch (error) {
    return [text];
  }
  return lines.length ? lines : [text];
}

// Lua allows `return` only as the last statement of a block, and `break` only
// inside a loop. A block lifted out of a branch can contain either, and the next
// block's statements follow it in this file — which made the 15,000-line table
// source that does not parse. A block that returns is written as `do ... end`,
// one that breaks as `while true do ... end` (the loop the break came from). A
// block with neither is left untouched, so the common case does not pay for it.
function asBlock(lines, options = {}) {
  const breaks = lines.some(line => /^break\b/.test(line));
  const returns = lines.some(line => /^return\b/.test(line));
  if (!options.always && !breaks && !returns) return lines;
  const opener = breaks ? 'while true do' : 'do';
  return [opener, ...lines.map(line => (line ? `  ${line}` : line)), 'end'];
}

// A folded byte table is one long line, and a long multi-assignment is one long
// line too. Laying it out changes nothing but whitespace: every split point is a
// comma, an `=` or an `and` at bracket depth zero, found by a scanner that steps
// over quoted strings, long brackets and comments, so a comma inside `'a,b'` is
// never a split point.
const LAYOUT_LIMIT = 140;

function skipQuoted(text, start) {
  const quote = text[start];
  for (let index = start + 1; index < text.length; index += 1) {
    if (text[index] === '\\') { index += 1; continue; }
    if (text[index] === quote) return index;
  }
  return text.length - 1;
}

// `[[…]]` and `[=[…]=]`: the index of the closing bracket, or -1 when the `[`
// opens an index (`t[1]`).
function skipLongBracket(text, start) {
  const open = /^\[(=*)\[/.exec(text.slice(start));
  if (!open) return -1;
  const close = text.indexOf(`]${open[1]}]`, start + open[0].length);
  return close === -1 ? text.length - 1 : close + open[1].length + 1;
}

// Positions in `text` where `test` holds, ignoring anything nested in brackets or
// inside a string, and stopping at a comment.
function scanBreaks(text, test) {
  const breaks = [];
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '-' && text[index + 1] === '-') break;
    if (char === "'" || char === '"') { index = skipQuoted(text, index); continue; }
    if (char === '[') {
      const long = skipLongBracket(text, index);
      if (long !== -1) { index = long; continue; }
      depth += 1;
      continue;
    }
    if (char === '(' || char === '{') { depth += 1; continue; }
    if (char === ')' || char === '}' || char === ']') { depth -= 1; continue; }
    if (depth === 0 && test(text, index)) breaks.push(index);
  }
  return breaks;
}

function splitParts(text, test, width = 1) {
  const breaks = scanBreaks(text, test);
  if (!breaks.length) return [text];
  const parts = [];
  let from = 0;
  for (const at of breaks) { parts.push(text.slice(from, at)); from = at + width; }
  parts.push(text.slice(from));
  return parts;
}

// The index that closes the bracket opened at `start`, or -1.
function closingBracket(text, start) {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === "'" || char === '"') { index = skipQuoted(text, index); continue; }
    if (char === '[') {
      const long = skipLongBracket(text, index);
      if (long !== -1) { index = long; continue; }
    }
    if (char === '{' || char === '(' || char === '[') depth += 1;
    else if (char === '}' || char === ')' || char === ']') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

// The fields of a table literal that is the whole expression, or `null`.
function tableFields(text) {
  if (text[0] !== '{' || closingBracket(text, 0) !== text.length - 1) return null;
  const fields = splitParts(text.slice(1, -1), (value, at) => value[at] === ',');
  return fields.length > 1 ? fields : null;
}

// Greedy packing: as many entries per line as fit, every line prefixed, every
// entry but the last followed by the separator.
function wrapList(firstPrefix, restPrefix, parts, separator, limit) {
  const out = [];
  let current = '';
  parts.forEach((part, index) => {
    const piece = `${part.trim()}${index === parts.length - 1 ? '' : separator}`;
    const prefix = out.length === 0 ? firstPrefix : restPrefix;
    if (!current) { current = piece; return; }
    if (prefix.length + current.length + 1 + piece.length <= limit) { current += ` ${piece}`; return; }
    out.push(prefix + current);
    current = piece;
  });
  if (current) out.push((out.length === 0 ? firstPrefix : restPrefix) + current);
  return out;
}

// The fields of a table that already has its `{` printed: a big table (a byte
// table, the obfuscator's data) goes one field per line, a small one is packed so
// two or three fields share a line instead of a statement growing a tail of
// closing braces.
function layOutFields(indent, fields, limit, semi) {
  const packed = wrapList(`${indent}  `, `${indent}  `, fields, ',', limit);
  const last = packed[packed.length - 1];
  if (last.length + 2 <= limit) packed[packed.length - 1] = `${last}}${semi}`;
  else packed.push(`${indent}}${semi}`);
  return packed;
}

function layOutLine(line, limit, budget) {
  const indent = /^ */.exec(line)[0];
  const body = line.slice(indent.length);
  if (indent.length + body.length <= limit || budget <= 0) return [line];
  const again = produced => produced.flatMap(entry => (entry === line ? [entry] : layOutLine(entry, limit, budget - 1)));

  // `if a and b and c then`, `while a and b do`.
  const head = /^(if|elseif|while) ([\s\S]+) (then|do)$/.exec(body);
  if (head) {
    const parts = splitParts(head[2], (text, at) => /\s/.test(text[at - 1] || ' ')
      && text.startsWith('and ', at), 'and '.length);
    if (parts.length > 1) {
      const produced = [`${indent}${head[1]} ${parts[0].trim()}`];
      parts.slice(1).forEach((part, index) => {
        const last = index === parts.length - 2;
        produced.push(`${indent}  and ${part.trim()}${last ? ` ${head[3]}` : ''}`);
      });
      return again(produced);
    }
  }

  // `lhs = rhs`, one `=` at depth zero.
  // A `for i = 1, 10 do` header has an `=` that is not an assignment.
  const equals = /^for\b/.test(body) ? [] : scanBreaks(body, (text, at) => text[at] === '='
    && text[at + 1] !== '=' && text[at - 1] !== '=' && text[at - 1] !== '~'
    && text[at - 1] !== '<' && text[at - 1] !== '>');
  if (equals.length === 1) {
    const at = equals[0];
    const left = splitParts(body.slice(0, at).trim(), (text, index) => text[index] === ',');
    const tail = body.slice(at + 1);
    const semi = /;\s*$/.test(tail) ? ';' : '';
    const right = splitParts(tail.replace(/;\s*$/, '').trim(), (text, index) => text[index] === ',');
    const fields = right.length === 1 ? tableFields(right[0].trim()) : null;
    const lhsText = left.map(part => part.trim()).join(', ');
    const produced = [];
    if (indent.length + lhsText.length + 2 <= limit) produced.push(`${indent}${lhsText}`);
    else produced.push(...wrapList(indent, `${indent}  `, left, ',', limit));
    produced[produced.length - 1] += ' =';
    if (fields) {
      produced[produced.length - 1] += ' {';
      produced.push(...layOutFields(indent, fields, limit, semi));
    } else if (right.length > 1) {
      const wrapped = wrapList(`${indent}  `, `${indent}  `, right, ',', limit);
      wrapped[wrapped.length - 1] += semi;
      produced.push(...wrapped);
    } else {
      produced.push(`${indent}  ${right[0].trim()}${semi}`);
    }
    const flat = produced.flatMap(entry => (entry === line ? [entry] : layOutLine(entry, limit, budget - 1)));
    if (flat.join('\n').replace(/\s+/g, '') !== body.replace(/\s+/g, '')) return [line];
    return flat;
  }

  // A list of names and nothing else: `local a, b, c` with no values.
  if (/^(local\s+)?[A-Za-z_][A-Za-z0-9_.]*(?:\[[^\]]*\])?(?:\s*,\s*[A-Za-z_][A-Za-z0-9_.]*(?:\[[^\]]*\])?)+$/.test(body)) {
    return again(wrapList(indent, `${indent}  `, splitParts(body, (text, at) => text[at] === ','), ',', limit));
  }

  // A bare table literal that is the whole statement (`return {…}` has no `=`).
  const fields = tableFields(body.replace(/;\s*$/, '').trim());
  if (fields) {
    const semi = /;\s*$/.test(body) ? ';' : '';
    return again([`${indent}{`, ...layOutFields(indent, fields, limit, semi)]);
  }
  return [line];
}

// One statement per line, and a statement too long to read on one line is broken
// at its own commas and `=`. Whitespace only: every character of the line is
// still there, in the same order.
function layOut(lines, limit = LAYOUT_LIMIT) {
  const out = [];
  for (const line of lines) {
    // A flat table with many fields is laid out even when it is short: that is
    // data a reader scans, not a statement.
    const flat = /^([\s\S]*?\{)([^{}]*)(\}[^{}]*)$/.exec(line);
    const manyFields = flat && (flat[2].match(/,/g) || []).length >= 12;
    out.push(...layOutLine(line, limit, 4, manyFields && line.length <= limit));
  }
  return out;
}

// The wrapper writes `if aW==0 then` and `local bl=bit32.bxor` with no spaces at
// all. Reprinting the same tokens with normal spacing makes the lifted code
// readable; the token sequence is untouched, and a test checks that.
const TIGHT_BEFORE = new Set([',', ';', ')', ']', '}', '.', ':', '[']);
const LUA_KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
  'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true',
  'until', 'while', 'continue']);
const TIGHT_AFTER = new Set(['(', '[', '{', '.', ':']);
const UNARY_CONTEXT = new Set(['(', '[', '{', ',', ';', '=', '+', '-', '*', '/', '//',
  '%', '^', '..', '<', '<=', '>', '>=', '==', '~=', 'and', 'or', 'not', 'return',
  'then', 'else', 'do', 'in', 'until', 'local']);

function tokenize(source, root = getParser().parse(source).rootNode) {
  const tokens = [];
  (function collect(node) {
    // A string is one token: its spaces are content, not layout.
    if (!node.childCount || node.type === 'string' || node.type === 'comment') {
      tokens.push({ text: node.text, start: node.startIndex, end: node.endIndex });
      return;
    }
    for (let index = 0; index < node.childCount; index += 1) collect(node.child(index));
  })(root);
  return tokens;
}


function respace(source) {
  const lead = /^[ \t]*/.exec(source)[0];
  const text = source.trim();
  if (!text || text.startsWith('--')) return source;
  const tokenNodes = tokenize(text);
  if (!tokenNodes.length) return source;
  // The tokens must cover the text with nothing but whitespace between them;
  // if they do not, the source is returned exactly as it was.
  let cursor = 0;
  for (const token of tokenNodes) {
    if (token.start < cursor || /\S/.test(text.slice(cursor, token.start))) return source;
    cursor = token.end;
  }
  if (/\S/.test(text.slice(cursor))) return source;
  // A leaf of a line that is only a fragment (an `if` without its `end`) can
  // carry the space that followed it; the space is layout, so it is dropped here
  // and put back by the rules below.
  const tokens = tokenNodes.map(token => token.text.trim()).filter(token => token !== '');
  let out = '';
  let previous = null;
  let previousUnary = false;
  for (const token of tokens) {
    if (previous === null) {
      out = token;
    } else {
      const callOrIndex = token === '(' && (previous === 'function'
        || (!LUA_KEYWORDS.has(previous)
          && (/^[A-Za-z_][A-Za-z0-9_]*$/.test(previous) || /^[)\]}]$/.test(previous) || /^['"]/.test(previous))));
      const tight = TIGHT_BEFORE.has(token) || callOrIndex || TIGHT_AFTER.has(previous) || previousUnary;
      out += `${tight ? '' : ' '}${token}`;
    }
    previousUnary = (token === '-' || token === '#')
      && (previous === null || UNARY_CONTEXT.has(previous));
    previous = token;
  }
  return lead + out;
}

// The branch tests inside a dispatch loop ask two kinds of question about state
// the step itself does not carry: whether a memo flag is still nil, and what a
// register holds. Both can be read at the fetch, so the worker records them with
// each distinct step and this pass answers the question from that record instead
// of leaving it unresolved.
//
// The scan is the single source of truth for the order: the worker and the lift
// both call this function on the same file, so probe index i is the same name in
// both. Names are collected per site, because only that site's own names are in
// scope at its fetch — reading any other name there would look like a global read
// to the wrapper's environment proxy and pollute the report.
const FUNCTION_NODES = new Set(['function_definition', 'function_declaration', 'local_function', 'function_statement']);

// The function a node lives in. A test only shares the fetch's locals when it is
// in the same function: a test inside a nested function names its own variables,
// and reading those names at the fetch would answer for a different one.
function scopeIdOf(node) {
  let current = node.parent;
  while (current) {
    if (FUNCTION_NODES.has(current.type)) return current.id;
    current = current.parent;
  }
  return 0;
}

function dispatchProbes(source, tree) {
  const root = tree || parseSource(source);
  const stateLoops = dispatchLoops(source, root.rootNode);
  // A loop that dispatches on a range is a site too: if it ever runs, its leaf
  // asks the same questions about memo flags and registers.
  const loops = [...stateLoops, ...rangeLoops(source, root.rootNode, stateLoops)];
  // Every conditional in the file, collected by the parser in one pass: walking
  // the 450 KB of branch bodies node by node from JavaScript costs seconds, this
  // costs milliseconds.
  const statements = root.rootNode.descendantsOfType(['if_statement', 'elseif_statement'])
    .map(node => ({ node, scope: scopeIdOf(node) }));
  const probes = [];
  for (const loop of loops) {
    const scope = scopeIdOf(loop.node);
    const flags = [];
    const cells = [];
    const seenFlag = new Set();
    const seenCell = new Set();
    const from = loop.node.startIndex;
    const to = loop.node.endIndex;
    for (const entry of statements) {
      const node = entry.node;
      if (node.startIndex < from || node.endIndex > to) continue;
      if (entry.scope !== scope) continue;
      const condition = node.childForFieldName('condition') || node.namedChildren[0];
      if (!condition) continue;
      const text = condition.text;
      if (text.indexOf('nil') >= 0) {
        for (const match of text.matchAll(/([A-Za-z_]\w*)\s*(?:==|~=)\s*nil\b/g)) {
          if (!seenFlag.has(match[1])) { seenFlag.add(match[1]); flags.push(match[1]); }
        }
      }
      if (text.indexOf('W[') >= 0) {
        for (const match of text.matchAll(/\bW\[(\d+)\]/g)) {
          const index = Number(match[1]);
          if (!seenCell.has(index)) { seenCell.add(index); cells.push(index); }
        }
      }
    }
    probes[loop.index] = { flags, cells };
  }
  return probes;
}

function cellValue(text) {
  if (text === undefined) return null;
  if (text === 'n') return NIL;
  if (text === 't') return NOT_NIL;
  if (text === 's') return NOT_NIL;
  if (text === 'b') return true;
  if (text === 'f') return false;
  const value = Number(text);
  return Number.isFinite(value) ? value : NOT_NIL;
}

function chainLinks(node) {
  const links = [];
  let current = node;
  while (current && (current.type === 'if_statement' || current.type === 'elseif_statement')) {
    const condition = current.childForFieldName('condition') || current.namedChildren[0];
    const block = current.childForFieldName('consequence') || current.namedChildren.find(child => child.type === 'block');
    links.push({ condition, block });
    const alternative = current.childForFieldName('alternative');
    if (!alternative) break;
    if (alternative.type === 'else_statement') {
      links.push({ condition: null, block: alternative.childForFieldName('body') || alternative.namedChildren.find(child => child.type === 'block') });
      break;
    }
    current = alternative;
  }
  return links;
}

// A conditional this pass cannot decide is kept as the file writes it — every
// link, both sides, folded — under one comment that says why. No side is picked.
function foldConditional(node, env) {
  const lines = [];
  for (const link of chainLinks(node)) {
    if (!link.condition) {
      lines.push('else');
    } else {
      lines.push(`${lines.length ? 'elseif' : 'if'} ${foldExpression(link.condition, env)} then`);
    }
    for (const statement of link.block.namedChildren) {
      const inner = [];
      walk(statement, env, inner);
      for (const item of inner) lines.push(item.text);
    }
  }
  lines.push('end');
  return lines.join('\n');
}

// A probe is read at the fetch, but a branch may write the same name before it
// reads it. Every assignment this pass walks therefore updates what it knows:
// a constant is folded in, anything else becomes "known to be set, value
// unknown", which stops a stale probe from answering a later test.
function noteAssignment(node, env) {
  if (node.type !== 'assignment_statement') return;
  const variables = node.childForFieldName('variables') || node.namedChildren[0];
  const values = node.childForFieldName('values') || node.namedChildren[1];
  if (!variables) return;
  const targets = variables.namedChildren;
  const sources = values ? values.namedChildren : [];
  targets.forEach((target, index) => {
    const key = target.text;
    if (!env.has(key)) return;
    const value = sources[index] ? evaluate(sources[index], env) : null;
    env.set(key, value === null || value === NIL ? NOT_NIL : value);
  });
}

function walk(node, env, out) {
  if (!node) return;
  if (node.type === 'block') {
    for (const statement of node.namedChildren) walk(statement, env, out);
    return;
  }
  if (node.type === 'if_statement') {
    for (const link of chainLinks(node)) {
      if (!link.condition) { walk(link.block, env, out); return; }
      const value = evaluate(link.condition, env);
      if (value === null) {
        // The branch depends on wrapper state that this pass does not model, so
        // the condition is not answered here. The file's own statement is kept
        // (with its numbers folded) and labelled; nothing is guessed.
        const condition = foldExpression(link.condition, env);
        out.push({
          text: `-- unresolved: \`${condition}\` is not decidable from this step; both sides are kept as written\n${foldConditional(node, env)}`,
          unresolved: true,
        });
        return;
      }
      if (truthy(value)) { walk(link.block, env, out); return; }
    }
    return;
  }
  if (['for_statement', 'while_statement', 'repeat_statement'].includes(node.type)) {
    out.push({ text: `-- [${node.type} inside a branch was not entered by this pass]`, unresolved: true });
    return;
  }
  const text = foldStatement(node, env);
  noteAssignment(node, env);
  out.push({ text, unresolved: false });
}

// Every dispatch loop in the file, in document order — the same order the traced
// fetches were rewritten in, so a step's site index names exactly one loop. A
// wrapper repeats one fetch inside generated functions; the constants alone
// cannot tell those copies apart, which is why the index exists.
function dispatchLoops(source, root) {
  const loops = [];
  const all = new RegExp(DISPATCH_FETCH_SOURCE, 'g');
  // A loop is a dispatch loop only if its own body tests the state it computes:
  // `if s == 4 then …`. Without that test the state selects nothing, so tracing
  // the loop would only add events, never a statement.
  const statements = root.descendantsOfType(['if_statement', 'elseif_statement']);
  let match;
  while ((match = all.exec(source))) {
    const parsed = parseFetch(match);
    if (!parsed) continue;
    // The loop the fetch is written in — `while true do …`, or `repeat … until`:
    // walking past a `repeat` would credit the fetch to an enclosing loop, or to
    // no loop at all.
    let node = root.descendantForIndex(match.index);
    while (node && node.type !== 'while_statement' && node.type !== 'repeat_statement') {
      node = node.parent;
    }
    if (!node) continue;
    const stateTest = new RegExp(`^${parsed.names.state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
      + '\\s*==\\s*\\d+$');
    const testsState = statements.some(statement => {
      if (statement.startIndex < node.startIndex || statement.endIndex > node.endIndex) return false;
      const condition = statement.childForFieldName('condition') || statement.namedChildren[0];
      return Boolean(condition) && stateTest.test(condition.text.trim());
    });
    if (!testsState) continue;
    // The split is exact arithmetic either way round, so the word itself is
    // `x * D + h` or `h * D + x` — the divisor and the orientation are all a
    // reader needs to get it back.
    loops.push({
      index: loops.length,
      node,
      names: parsed.names,
      divisor: parsed.divisor,
      swapped: parsed.swapped,
      constants: parsed.constants,
      signature: parsed.signature,
    });
  }
  return loops;
}

/**
 * Turn a dispatch trace into readable Lua.
 *
 * @param {string} source the file that ran
 * @param {Array<{s: number, x: number, h: number, signature: string}>} steps
 * @returns {{path: string, steps: number, resolved: number, unresolved: number, states: number, loops: number}}
 */
function liftDispatchPath(source, steps) {
  const tree = parseSource(source);
  const stateLoops = dispatchLoops(source, tree.rootNode);
  const loopList = [...stateLoops, ...rangeLoops(source, tree.rootNode, stateLoops)];
  if (!loopList.length) {
    return { path: '', steps: steps.length, resolved: 0, unresolved: steps.length, states: 0, sites: 0 };
  }
  const loops = stateLoops;
  const byIndex = new Map(loopList.map(loop => [loop.index, loop]));
  // A loop with no state is resolved by descending its fork with the step's own
  // numbers, so the leaf it reached is decided from the trace like any branch.
  const forkCache = new Map();
  function forkFor(site) {
    if (forkCache.has(site)) return forkCache.get(site);
    const loop = byIndex.get(site);
    let fork = null;
    if (loop && loop.range) {
      const known = new Set([loop.names.x, loop.names.h, loop.names.word]);
      const body = loop.node.childForFieldName('body')
        || loop.node.namedChildren.find(child => child.type === 'block');
      const first = body && body.namedChildren.find(child => child.type === 'if_statement');
      if (first) fork = forkOf(first, known);
    }
    forkCache.set(site, fork);
    return fork;
  }
  const probes = dispatchProbes(source, tree);

  // `s == N` may be the head of a chain or its fourth elseif, so links are
  // collected by their value rather than by where they sit — per site.
  const branchCache = new Map();
  function branchesFor(site) {
    if (branchCache.has(site)) return branchCache.get(site);
    const branches = new Map();
    const loop = byIndex.get(site);
    const stateName = loop ? loop.names.state : 's';
    if (loop) {
      (function scan(node) {
        if (node.type === 'if_statement' || node.type === 'elseif_statement') {
                const condition = node.childForFieldName('condition') || node.namedChildren[0];
          const match = condition && new RegExp(`^${stateName}\\s*==\\s*(\\d+)$`).exec(condition.text.trim());
          if (match) {
            const block = node.childForFieldName('consequence') || node.namedChildren.find(child => child.type === 'block');
            const value = Number(match[1]);
            if (!branches.has(value)) branches.set(value, []);
            branches.get(value).push(block);
          }
        }
        for (const child of node.namedChildren) scan(child);
      })(loop.node);
    }
    branchCache.set(site, branches);
    return branches;
  }

  const lines = [];
  const seen = new Set();
  let resolved = 0;
  let unresolved = 0;
  let noOp = 0;
  let states = 0;
  const unresolvedSteps = [];
  const probedTriples = new Set();
  for (const [stepIndex, step] of steps.entries()) {
    const { s, x, h } = step;
    // The tracer stops reading probes once it has covered the path, and a step it
    // has already seen then arrives without them. Such a step selects the branch
    // its earlier, probed copy already lifted, so it is a repeat, not a new
    // question — skipping it adds no statement that was not already listed.
    const triple = `${step.site}:${s}:${x}:${h}`;
    const hasProbe = Boolean(step.flags || step.cells);
    if (!hasProbe && probedTriples.has(triple)) continue;
    if (hasProbe) probedTriples.add(triple);
    // A step is resolved only against the loop that ran it.
    const site = Number.isInteger(step.site) ? step.site : guessSite(step, loops);
    // The dispatch word the generator produced is `J = x * D + h` exactly, so
    // it is restored as a number instead of left as an unknown name: every
    // expression built from it folds to the value the wrapper really used.
    const loop = byIndex.get(site);
    // The names are the wrapper's, not ours: a variant may call the word `q`.
    const names = loop ? loop.names : { word: 'J', x: 'x', h: 'h', state: 's' };
    const word = wordOf(loop, x, h);
    const env = new Map([[names.x, x], [names.h, h], [names.word, word]]);
    if (names.state) env.set(names.state, s);
    // A loop with a state number has its branch chosen by that number; a loop
    // with none has it chosen by a range, and the fork is descended with the
    // step's own numbers. Both end as a list of blocks for this step.
    let candidates;
    if (byIndex.get(site) && byIndex.get(site).range) {
      const leaf = leafFor(forkFor(site), env);
      candidates = leaf ? [leaf.block] : [];
    } else {
      const branches = branchesFor(site);
      candidates = branches.get(s) || [];
      states = Math.max(states, branches.size);
    }
    // Probe records travel with the step (they were read at the fetch, in the
    // same scope as the branch tests), so a memo test or a register read can be
    // answered instead of guessed. A trace without them keeps the old behaviour.
    const siteProbes = probes[site] || { flags: [], cells: [] };
    if (typeof step.flags === 'string' && step.flags.length) {
      siteProbes.flags.forEach((name, position) => {
        const bit = step.flags[position];
        if (bit === '1') env.set(name, NIL);
        else if (bit === '0') env.set(name, NOT_NIL);
      });
    }
    if (typeof step.cells === 'string' && step.cells.length) {
      const values = step.cells.split(',');
      siteProbes.cells.forEach((index, position) => {
        const value = cellValue(values[position]);
        if (value !== null) env.set(`W[${index}]`, value);
      });
    }
    const collected = [];
    let fallback = null;
    for (const block of candidates) {
      const local = [];
      walk(block, env, local);
      if (!local.length) continue;
      // A branch that only produced "unresolved" markers did not match this
      // step; keep looking for the branch that actually resolves, and use the
      // markers only if nothing better turns up.
      if (local.some(item => !item.unresolved)) { collected.push(...local); break; }
      if (!fallback) fallback = local;
    }
    if (!collected.length && fallback) collected.push(...fallback);
    if (!collected.length) {
      // No branch of this state matched the step: the generator advanced and no
      // statement ran. That is a fact about the wrapper, not a failure of the
      // pass, so it is counted separately from an unresolved condition.
      noOp += 1;
      continue;
    }
    const fresh = [];
    for (const item of collected) {
      const text = item.text.trim();
      if (!text || text === ';') continue;
      // The wrapper repeats the same block thousands of times while it holds
      // its caller in a loop; the listing keeps the first occurrence.
      if (seen.has(text)) continue;
      seen.add(text);
      fresh.push({ item, text });
    }
    if (!fresh.length) continue;
    // Each step is labelled with the triple that selected it and with the word
    // the generator produced, so a line of lifted code can be checked against
    // the trace rather than taken on trust.
    // The label uses the wrapper's own names for the triple and the word.
    lines.push(names.state
      ? `-- step ${stepIndex + 1}: ${names.state}=${s} ${names.x}=${x} ${names.h}=${h} ${names.word}=${word}`
      : `-- step ${stepIndex + 1}: range ${names.x}=${x} ${names.h}=${h} ${names.word}=${word}`);
    for (const { item, text } of fresh) {
      if (item.unresolved) unresolved += 1; else resolved += 1;
      lines.push(...asBlock(layOut(formatLua(text).map(line => respace(line)))));
      if (lines.length >= MAX_LISTED_STATEMENTS) break;
    }
    if (lines.length >= MAX_LISTED_STATEMENTS) break;
  }
  return { path: lines.join('\n'), steps: steps.length, resolved, unresolved, noOp, states,
    sites: loopList.length, unresolvedSteps };
}

// A step that arrived without a site index (an older trace) is matched to the
// first loop whose fetch constants agree with it.
// What a site's own header line says: the word it rebuilds, and how it gets its
// state out of the half it keeps.
function stateFormula(loop) {
  const { x, state } = loop.names;
  const [, sDiv, sAdd, sMod] = loop.constants;
  const scaled = sDiv === 1 ? x : `${x} // ${sDiv}`;
  return `${state} = (${scaled} + ${sAdd}) % ${sMod}`;
}

function wordFormula(loop) {
  const { word, x, h } = loop.names;
  return loop.swapped
    ? `${word} = ${h} * ${loop.divisor} + ${x}`
    : `${word} = ${x} * ${loop.divisor} + ${h}`;
}

// Every state block of every fetch site, printed as the file writes it. Nothing
// here is a path: no step ran for this table, so a condition inside a block keeps
// the code the file has, and a branch is listed because it exists, not because it
// was taken. The executed path is the other half of the picture.
const MAX_STATE_BLOCKS = 4000;

function stateTable(source) {
  const tree = parseSource(source);
  const loops = dispatchLoops(source, tree.rootNode);
  const sites = [];
  let blocks = 0;
  let trimmed = 0;
  for (const loop of loops) {
    const stateName = loop.names.state;
    const scope = scopeIdOf(loop.node);
    const test = new RegExp(`^${stateName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*==\\s*(\\d+)$`);
    const found = [];
    (function scan(node) {
      if (node.type === 'if_statement' || node.type === 'elseif_statement') {
        const condition = node.childForFieldName('condition') || node.namedChildren[0];
        const match = condition && test.exec(condition.text.trim());
        // Only the loop's own dispatch counts: a test inside a nested function is
        // that function's dispatch, and is listed under the site it belongs to.
        if (match && scopeIdOf(node) === scope) {
          const body = node.childForFieldName('consequence')
            || node.namedChildren.find(child => child.type === 'block');
          if (body) found.push({ state: Number(match[1]), text: body.text });
        }
      }
      for (const child of node.namedChildren) scan(child);
    })(loop.node);
    found.sort((left, right) => left.state - right.state);
    const listed = [];
    for (const entry of found) {
      if (blocks >= MAX_STATE_BLOCKS) { trimmed += 1; continue; }
      blocks += 1;
      listed.push({
        state: entry.state,
        // The branch body as the file writes it: a lifter reads this, not the
        // printed lines, because folding and layout are for a reader.
        text: entry.text,
        lines: layOut(formatLua(foldNumericConstants(entry.text)).map(line => respace(line))),
      });
    }
    sites.push({
      index: loop.index,
      names: loop.names,
      header: `site ${loop.index}: ${wordFormula(loop)}, ${stateFormula(loop)}`,
      blocks: listed,
    });
  }
  return { sites, blocks, trimmed };
}

function renderStateTable(table) {
  // One line per remark: a comment that wrapped would read as two statements.
  const note = text => `-- ${String(text).replace(/[\r\n\t]+/g, ' ')}`;
  const lines = [];
  lines.push(note('==== every state block (static, not a path) ===='));
  const total = table.sites.reduce((sum, site) => sum + site.blocks.length, 0);
  lines.push(note(`${total} ${total === 1 ? 'state block' : 'state blocks'} in `
    + `${table.sites.length} ${table.sites.length === 1 ? 'fetch site' : 'fetch sites'}, as the file writes them`));
  lines.push(note('no step ran for this table: a condition inside a block keeps the code the file has, '
    + 'and a branch is listed because it exists, not because it was taken'));
  lines.push(note('only constant arithmetic is folded: it cannot depend on a run'));
  lines.push(note('an if whose whole body is another test is written as one condition'));
  if (table.trimmed) lines.push(note(`${table.trimmed} further blocks were not listed (limit ${MAX_STATE_BLOCKS})`));
  for (const site of table.sites) {
    lines.push('');
    lines.push(note(`${site.header}, ${site.blocks.length} ${site.blocks.length === 1 ? 'state' : 'states'}`));
    if (!site.blocks.length) {
      lines.push(note('(no state test in this loop)'));
      continue;
    }
    for (const block of site.blocks) {
      lines.push(note(`[${site.names.state}=${block.state}]`));
      lines.push(...asBlock(block.lines));
    }
  }
  return lines.join('\n') + '\n';
}

function guessSite(step, loops) {
  if (!step.signature) return loops[0] ? loops[0].index : 0;
  const found = loops.find(loop => loop.signature === step.signature);
  return found ? found.index : loops[0] ? loops[0].index : 0;
}

module.exports = {
  splitParts, wrapList, scanBreaks,
  stateTable, renderStateTable, rangeTrees, renderRangeTrees, renderStaticTables, rangeLoops, parseRangeFetch, RANGE_SITE_BASE, RANGE_FETCH_SOURCE, liftDispatchPath, evaluate, foldExpression, foldNumericConstants, formatLua, layOut, respace, dispatchProbes,
  dispatchLoops, fetchSignature, parseFetch, DISPATCH_FETCH_SOURCE };
