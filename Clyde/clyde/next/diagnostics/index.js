// Clyde Next — Diagnostics.
// Reports undefined references, unassigned declarations, and other semantic
// issues without failing the pipeline. Distinguishes globals from missing locals.

'use strict';

const { isLegitimateGlobal } = require('../validation/semantic.js');

// Diagnose an IR program.
// Returns { undeclared: string[], unassigned: string[], warnings: string[] }.
function diagnose(ir, scopeInfo, dataflow) {
  const undeclared = [];
  const unassigned = [];
  const warnings = [];

  const declared = new Set();
  const assigned = new Set();

  function scan(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }

    switch (node.kind) {
      case 'Local':
        for (const n of node.names) declared.add(n);
        if (node.values) for (const v of node.values) collectReads(v);
        break;
      case 'LocalFunction':
        declared.add(node.name);
        if (node.body) scan(node.body);
        break;
      case 'Assign':
        for (const t of node.targets || []) {
          if (t && t.kind === 'Name') assigned.add(t.n);
        }
        if (node.values) for (const v of node.values) collectReads(v);
        break;
      case 'CallStat':
        collectReads(node.call);
        break;
      case 'Return':
        if (node.values) for (const v of node.values) collectReads(v);
        break;
      case 'If':
        for (const c of node.clauses || []) {
          collectReads(c.cond);
          scan(c.body);
        }
        if (node.orelse) scan(node.orelse);
        break;
      case 'While':
      case 'Repeat':
        collectReads(node.cond);
        scan(node.body);
        break;
      case 'Do':
        scan(node.body);
        break;
      case 'ForNum':
        declared.add(node.var);
        assigned.add(node.var);
        collectReads(node.start);
        collectReads(node.limit);
        if (node.step) collectReads(node.step);
        scan(node.body);
        break;
      case 'ForIn':
        for (const v of node.vars || []) { declared.add(v); assigned.add(v); }
        if (node.iters) for (const it of node.iters) collectReads(it);
        scan(node.body);
        break;
      case 'Func':
        if (node.body) scan(node.body);
        break;
      default:
        for (const key of Object.keys(node)) {
          const val = node[key];
          if (Array.isArray(val)) for (const item of val) scan(item);
          else if (val && typeof val === 'object' && val.kind) scan(val);
        }
    }
  }

  function collectReads(expr) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.kind === 'Name') {
      if (!declared.has(expr.n) && !assigned.has(expr.n) && !isLegitimateGlobal(expr.n)) {
        if (!undeclared.includes(expr.n)) undeclared.push(expr.n);
      }
      return;
    }
    for (const key of Object.keys(expr)) {
      const val = expr[key];
      if (Array.isArray(val)) for (const item of val) collectReads(item);
      else if (val && typeof val === 'object' && val.kind) collectReads(val);
    }
  }

  scan(ir.statements || []);

  // Find declared-but-unassigned names
  for (const name of declared) {
    if (!assigned.has(name)) {
      unassigned.push(name);
    }
  }

  return {
    undeclared,
    unassigned,
    warnings,
    hasIssues: undeclared.length > 0 || unassigned.length > 0,
  };
}

module.exports = { diagnose };
