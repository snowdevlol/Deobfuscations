'use strict';

// The instruction set of a Fulcrum VM, read out of the wrapper itself.
//
// The wrapper is an interpreter. The state branches the dispatch selects are its
// instruction implementations: one branch loads a constant, another copies a
// cell, another calls a value, another advances the program counter. Nothing in
// the file names those operations — the names were stripped before it shipped —
// so any attempt to write the protected program back out as source has to start
// by naming them again.
//
// This module does that one step, and only that step: it reads every state
// branch, says which operation the statements in it perform on the register
// file, and counts them. It does not run anything, and it does not decide what a
// branch is for beyond what its own statements show.
//
// What the counts are good for: they size the job. A branch that is only
// `move`/`swap` is the VM shuffling registers, and a lifter can delete it; a
// branch that is `call` or `arith` is real work that has to be rebuilt as an
// expression. The ratio decides how much of the interpreter has to be modelled
// before the output can read like source.
//
// Nothing here recovers an author's identifiers: a compiled chunk has none. What
// can be restored is what the code still shows — the operation, the registers it
// touches, and, once a body is decoded, the constants and library names it uses.

const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const { stateTable } = require('./polsec-lift');

let parser = null;
function getParser() {
  if (!parser) {
    parser = new Parser();
    parser.setLanguage(Luau);
  }
  return parser;
}

// `W[476][1][1]` — one cell of the wrapper's register file. `W[107]` is the same
// file addressed by a plain index; both are VM state, not the program's tables.
const CELL = /^W\[[^\]]+\](?:\[[^\]]+\])*$/;
// `c[1]` — a local that holds a cell's value for the length of one branch.
const LOCAL_CELL = /^(?!W\b)[A-Za-z_][A-Za-z0-9_]*\[1\]$/;

const ARITHMETIC = new Set(['+', '-', '*', '/', '//', '%', '^']);
const COMPARISON = new Set(['==', '~=', '<', '<=', '>', '>=']);
// The wrapper's own helpers: the generator and the string decoders.
const HELPERS = /^(?:m|ad|ae|af|ah|ag)$/;
// Globals a wrapper reaches for: the host, the standard library, the loader.
const HOST_CALL = /^(?:getfenv|setfenv|print|warn|require|load|loadstring|pcall|select|type|typeof|rawget|rawset|next|pairs|ipairs|tostring|tonumber|string|table|math|os|bit32|utf8|coroutine|debug)$/;

function isCell(text) {
  return CELL.test(text) || LOCAL_CELL.test(text);
}

// `assignment_statement` has no named fields in this grammar: its two halves are
// plain children.
function listOf(node, type) {
  const child = node.namedChildren.find(entry => entry.type === type);
  return child ? child.namedChildren : [];
}

function calleeName(call) {
  const callee = call.childForFieldName('name') || call.namedChildren[0];
  return callee ? callee.text : '';
}

// `do local P; a = b; b = P end` — one temporary and a permutation of cells.
function isSwap(node) {
  if (node.type !== 'do_statement') return false;
  const body = node.childForFieldName('body') || node.namedChildren[0];
  if (!body) return false;
  const declarations = body.namedChildren.filter(child => child.type === 'variable_declaration');
  const assignments = body.namedChildren.filter(child => child.type === 'assignment_statement');
  if (declarations.length !== 1 || assignments.length < 2) return false;
  const temporary = declarations[0].namedChildren.map(child => child.text);
  const names = new Set(assignments.flatMap(assignment => listOf(assignment, 'variable_list').map(target => target.text)));
  return temporary.length === 1 && names.has(temporary[0]);
}

function unwrap(value) {
  let node = value;
  while (node && (node.type === 'parenthesized_expression' || node.type === 'expression')) {
    const inner = node.namedChildren[0];
    if (!inner) break;
    node = inner;
  }
  return node;
}

// Which operation a value is, as the value itself shows it.
function valueKind(raw) {
  const value = unwrap(raw);
  if (!value) return null;
  if (isCell(value.text)) return 'move';
  if (value.type === 'function_call') {
    const name = calleeName(value).split(/[.:[(]/)[0];
    if (HOST_CALL.test(name)) return 'host';
    if (HELPERS.test(calleeName(value))) return 'advance';
    return 'call';
  }
  if (value.type === 'binary_expression') {
    const operator = value.childForFieldName('operator');
    const op = operator ? operator.text : '';
    if (ARITHMETIC.has(op)) return 'arith';
    if (COMPARISON.has(op)) return 'compare';
    if (op === '..') return 'concat';
    if (op === 'and' || op === 'or') return 'compare';
    return 'arith';
  }
  if (value.type === 'unary_expression') {
    const operator = value.childForFieldName('operator');
    return operator && operator.text === 'not' ? 'compare' : 'arith';
  }
  if (value.type === 'if_expression') return 'select';
  if (value.type === 'table_constructor') return 'newtable';
  if (value.type === 'bracket_index_expression' || value.type === 'dot_index_expression') return 'gettable';
  if (value.type === 'string' || value.type === 'number' || value.type === 'nil'
      || value.type === 'boolean') return 'loadk';
  if (value.type === 'identifier') return 'move';
  return null;
}

function collectCells(node, into) {
  if (isCell(node.text)) {
    into.add(node.text);
    return;
  }
  for (const child of node.namedChildren) collectCells(child, into);
}

/**
 * Classify one state branch.
 *
 * Returns the operations its statements perform, the cells it reads and writes,
 * and a signature: the sorted set of operations, which is what a lifter matches
 * on. The branch's own nested tests are walked, because in this VM one state
 * branch holds several instruction variants that the range tests on `x` and `h`
 * pick between.
 */
function classifyBlock(text) {
  const root = getParser().parse(text).rootNode;
  const ops = new Map();
  const reads = new Set();
  const writes = new Set();
  const add = op => ops.set(op, (ops.get(op) || 0) + 1);

  (function walk(node) {
    if (isSwap(node)) {
      // The shuffle is one instruction, not one per assignment inside it.
      add('swap');
      collectCells(node, reads);
      collectCells(node, writes);
      return;
    }
    if (node.type === 'if_statement' || node.type === 'elseif_statement') {
      const condition = node.childForFieldName('condition') || node.namedChildren[0];
      if (condition) {
        const cells = new Set();
        collectCells(condition, cells);
        // The dispatch tests compare the fetch's own numbers; a test that names a
        // cell is the program branching on a register.
        if (cells.size) {
          for (const entry of cells) reads.add(entry);
          add('test');
        }
      }
    } else if (node.type === 'assignment_statement') {
      const targets = listOf(node, 'variable_list');
      const values = listOf(node, 'expression_list');
      for (const target of targets) collectCells(target, writes);
      for (const value of values) collectCells(value, reads);
      // A boolean written to a plain local is the VM's own condition cell.
      if (targets.length === 1 && targets[0].type === 'identifier' && values.length === 1
          && /^(?:true|false)$/.test(unwrap(values[0]).text)) {
        add('flag');
      } else if (targets.length > 1) {
        add('multimove');
      } else {
        const kind = valueKind(values[0]);
        add(kind || 'move');
        // Writing a cell of a local table (not the VM's own file) is a store.
        if (targets[0] && targets[0].type === 'bracket_index_expression'
            && !isCell(targets[0].text) && targets[0].childForFieldName('table')
            && !/^W$/.test(targets[0].childForFieldName('table').text)) {
          add('store');
        }
      }
    } else if (node.type === 'function_call' && (!node.parent || node.parent.type !== 'expression_list')) {
      const name = calleeName(node).split(/[.:[(]/)[0];
      if (HOST_CALL.test(name)) add('host');
      else if (HELPERS.test(calleeName(node))) add('advance');
      else add('call');
    } else if (node.type === 'return_statement') {
      add('return');
    } else if (node.type === 'while_statement' || node.type === 'repeat_statement'
        || node.type === 'for_statement') {
      add('loop');
    }
    for (const child of node.namedChildren) walk(child);
  })(root);

  return {
    ops,
    reads: [...reads].sort(),
    writes: [...writes].sort(),
    signature: [...ops.keys()].sort(),
  };
}

function bump(map, key, by = 1) {
  map.set(key, (map.get(key) || 0) + by);
}

/**
 * The instruction set, as the file writes it.
 *
 * `sites[].states[]` is one entry per state branch, `vocabulary` is how often each
 * operation appears across the whole file, and `shapes` groups the branches by
 * signature: two branches with the same signature do the same kind of work, which
 * is what an instruction set looks like before it has names.
 */
function vmOps(source) {
  const table = stateTable(source);
  const vocabulary = new Map();
  const shapeCounts = new Map();
  const cells = new Set();
  const sites = table.sites.map(site => ({
    index: site.index,
    states: site.blocks.map(block => {
      const classified = classifyBlock(block.text);
      for (const [op, count] of classified.ops) bump(vocabulary, op, count);
      bump(shapeCounts, classified.signature.join('+') || 'empty');
      for (const text of classified.reads) cells.add(text);
      for (const text of classified.writes) cells.add(text);
      return {
        state: block.state,
        signature: classified.signature,
        ops: Object.fromEntries(classified.ops),
        reads: classified.reads,
        writes: classified.writes,
      };
    }),
  }));
  const shapes = [...shapeCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([signature, states]) => ({ signature, states }));
  const ops = [...vocabulary.values()].reduce((total, count) => total + count, 0);
  const bookkeeping = ['move', 'swap', 'multimove', 'advance', 'flag']
    .reduce((total, op) => total + (vocabulary.get(op) || 0), 0);
  return {
    sites,
    vocabulary: Object.fromEntries([...vocabulary.entries()].sort((left, right) => right[1] - left[1])),
    shapes,
    states: sites.reduce((total, site) => total + site.states.length, 0),
    cells: cells.size,
    ops,
    bookkeeping,
  };
}

const MEANING = {
  move: 'copy a value between cells',
  swap: 'permute cells through a temporary (VM bookkeeping)',
  multimove: 'write several cells in one step',
  loadk: 'load a constant',
  arith: 'arithmetic on values',
  compare: 'comparison, or `and`/`or`/`not` on values',
  select: 'conditional move, written as an `if … then … else` expression',
  concat: 'string concatenation',
  newtable: 'build a table',
  gettable: 'read `t[k]`',
  store: 'write a cell of a local table',
  call: 'call a value',
  advance: 'advance the program counter (`m` is the generator)',
  return: 'return',
  loop: 'loop inside one branch',
  test: 'branch on a register',
  flag: 'set the VM condition cell',
  host: 'reach a host or standard-library global',
};

function renderVmOps(table) {
  const lines = [];
  lines.push('-- ==== instruction shapes ====');
  lines.push(`-- ${table.states} state branches in ${table.sites.length} sites, ${table.shapes.length} distinct shapes, ${table.cells} cells touched`);
  lines.push(`-- ${table.ops} operations, of which ${table.bookkeeping} (${Math.round(100 * table.bookkeeping / (table.ops || 1))}%) are VM bookkeeping: a lifter deletes them, it does not translate them`);
  lines.push('');
  lines.push('-- operations, by how often the file performs them');
  for (const [op, count] of Object.entries(table.vocabulary)) {
    lines.push(`--   ${op.padEnd(10)} ${String(count).padStart(6)}  ${MEANING[op] || ''}`);
  }
  lines.push('');
  lines.push('-- shapes, by how many branches have them');
  for (const shape of table.shapes) {
    lines.push(`--   ${String(shape.states).padStart(4)}  ${shape.signature || 'empty'}`);
  }
  lines.push('');
  lines.push('-- per site');
  for (const site of table.sites) {
    lines.push(`-- site ${site.index}`);
    for (const state of site.states) {
      lines.push(`--   s=${state.state}  ${state.signature.join('+') || 'empty'}`);
    }
  }
  return lines.join('\n');
}

module.exports = { classifyBlock, vmOps, renderVmOps, MEANING };
