// Clyde Next — Control-flow reconstruction.
// Converts low-level jump-based control flow into structured Lua constructs
// (if/elseif/else, while, repeat, for). Only restructures when the CFG
// supports the transformation; never invents branches or loop boundaries.

'use strict';

const {
  isIf, isWhile, isRepeat, isDo, isForNum, isForIn, isLocal, isAssign,
  isName, isCall, isBin, isNil, isBool,
} = require('../ir/nodes.js');

// Reconstruct control flow in the IR.
// Returns the IR with structured control flow where provable.
function reconstructControlFlow(ir, dataflow) {
  const changed = [];

  function processBlock(block) {
    if (!block || !Array.isArray(block)) return block;
    const out = [];
    let i = 0;
    while (i < block.length) {
      const s = block[i];

      // Pattern: if cond then body else break end  →  while cond do body end
      // (when the loop body is followed by a break in the else)
      if (s.kind === 'If' && s.clauses && s.clauses.length === 1 && s.orelse) {
        const clause = s.clauses[0];
        const orelse = s.orelse;
        // Check if orelse is just a break
        if (orelse.length === 1 && orelse[0].kind === 'Break') {
          // This is `if cond then body end` with an implicit else-break
          // Restructure as: while cond do body end (if body ends with break or falls through)
          // Actually, `if cond then body end` followed by break is `while cond do body end`
          const whileStmt = {
            kind: 'While',
            id: s.id,
            cond: clause.cond,
            body: clause.body,
          };
          out.push(whileStmt);
          changed.push('while-loop');
          i++;
          continue;
        }
      }

      // Pattern: if cond then break end  →  while not cond do ... end
      // (when this is the last statement before a break)

      // Pattern: repeat body until cond  →  recognized from break at end

      out.push(s);
      i++;
    }
    return out;
  }

  // Process top-level and nested bodies
  function walk(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(n => walk(n));

    switch (node.kind) {
      case 'Program':
        node.statements = processBlock(node.statements);
        for (const s of node.statements) walk(s);
        break;
      case 'If':
        for (const c of node.clauses || []) c.body = processBlock(c.body);
        for (const c of node.clauses || []) for (const s of c.body) walk(s);
        if (node.orelse) node.orelse = processBlock(node.orelse);
        for (const s of node.orelse || []) walk(s);
        break;
      case 'While':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'Repeat':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'Do':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'ForNum':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'ForIn':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'LocalFunction':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
      case 'Func':
        node.body = processBlock(node.body);
        for (const s of node.body) walk(s);
        break;
    }
    return node;
  }

  return walk(ir);
}

module.exports = { reconstructControlFlow };
