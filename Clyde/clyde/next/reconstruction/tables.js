// Clyde Next — Table and object reconstruction.
// Recovers table structures from construction and subsequent mutations.
// Only converts to table literals when identity and execution order are preserved.

'use strict';

const { isLocal, isAssign, isName, isIndex, isTable, isCall, isMethod } = require('../ir/nodes.js');

// Reconstruct tables in the IR.
// Detects sequential field assignments to freshly created tables and merges
// them into table constructors when safe.
function reconstructTables(ir, dataflow) {
  const { copyOps } = dataflow;

  function processBlock(block) {
    if (!block || !Array.isArray(block)) return block;
    const out = [];
    let i = 0;
    while (i < block.length) {
      const s = block[i];

      // Pattern: local t = {}; t.k1 = v1; t.k2 = v2; ... → local t = {k1 = v1, k2 = v2, ...}
      if (s.kind === 'Local' && s.names.length === 1 && s.values && s.values.length === 1 &&
          s.values[0] && s.values[0].kind === 'Table' && s.values[0].items.length === 0) {
        const tableName = s.names[0];
        const fields = [];
        let j = i + 1;
        let merged = false;
        while (j < block.length) {
          const next = block[j];
          if (next.kind === 'Assign' && next.targets.length === 1) {
            const target = next.targets[0];
            if (target && target.kind === 'Index' &&
                target.o && target.o.kind === 'Name' && target.o.n === tableName &&
                target.i && target.i.kind === 'Str' &&
                next.values && next.values.length === 1) {
              // Check that the field value doesn't read the table being built
              if (!referencesName(next.values[0], tableName)) {
                fields.push({ key: target.i, value: next.values[0] });
                merged = true;
                j++;
                continue;
              }
            }
          }
          break;
        }
        if (merged && fields.length > 0) {
          out.push({
            kind: 'Local',
            id: s.id,
            names: [tableName],
            values: [{ kind: 'Table', id: s.values[0].id, items: fields }],
          });
          i = j;
          continue;
        }
      }

      out.push(s);
      i++;
    }
    return out;
  }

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

// Check if expression references a given name
function referencesName(expr, name) {
  if (!expr || typeof expr !== 'object') return false;
  if (expr.kind === 'Name' && expr.n === name) return true;
  for (const key of Object.keys(expr)) {
    const val = expr[key];
    if (Array.isArray(val)) {
      for (const item of val) { if (referencesName(item, name)) return true; }
    } else if (val && typeof val === 'object' && val.kind) {
      if (referencesName(val, name)) return true;
    }
  }
  return false;
}

module.exports = { reconstructTables, referencesName };
