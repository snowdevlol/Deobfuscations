// Clyde Next — IR-level optimizations.
// Removes redundant and dead stores, consolidates declarations, and
// cleans up the IR before emission. These passes operate on the IR after
// it has been built from bytecode, using data-flow analysis where needed.

'use strict';

const {
  isAssign, isLocal, isName, isIndex,
} = require('./nodes.js');

// Check if two expressions are structurally equal.
function exprEqual(a, b) {
  if (!a || !b) return a === b;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'Name') return a.n === b.n;
  if (a.kind === 'Num') return a.v === b.v;
  if (a.kind === 'Str') return a.v === b.v;
  if (a.kind === 'Nil') return true;
  if (a.kind === 'Bool') return a.v === b.v;
  if (a.kind === 'Index') {
    return exprEqual(a.o, b.o) && exprEqual(a.i, b.i);
  }
  if (a.kind === 'Bin') {
    return a.op === b.op && exprEqual(a.a, b.a) && exprEqual(a.b, b.b);
  }
  if (a.kind === 'Un') {
    return a.op === b.op && exprEqual(a.a, b.a);
  }
  if (a.kind === 'Call') {
    if (a.f.kind !== b.f.kind) return false;
    if (a.kind === 'Call' && b.kind === 'Call') {
      if (a.f.n !== b.f.n) return false;
      if ((a.args || []).length !== (b.args || []).length) return false;
      for (let i = 0; i < (a.args || []).length; i++) {
        if (!exprEqual(a.args[i], b.args[i])) return false;
      }
      return true;
    }
    return false;
  }
  return false;
}

// Check if two statements are identical assignments.
function isSameAssign(a, b) {
  if (!isAssign(a) || !isAssign(b)) return false;
  if (a.targets.length !== b.targets.length || a.values.length !== b.values.length) return false;
  for (let i = 0; i < a.targets.length; i++) {
    if (!exprEqual(a.targets[i], b.targets[i])) return false;
  }
  for (let i = 0; i < a.values.length; i++) {
    if (!exprEqual(a.values[i], b.values[i])) return false;
  }
  return true;
}

// Collect all names READ by a statement (not written).
// For Assign statements, targets are written not read, so only values are scanned.
function collectReadNames(stmt, names) {
  if (!stmt || typeof stmt !== 'object') return;
  if (Array.isArray(stmt)) { for (const s of stmt) collectReadNames(s, names); return; }

  // For Assign: targets are written, values are read
  if (stmt.kind === 'Assign') {
    if (stmt.values) for (const v of stmt.values) collectReadNames(v, names);
    return;
  }

  // For Local: names are declared (written), values are read
  if (stmt.kind === 'Local') {
    if (stmt.values) for (const v of stmt.values) collectReadNames(v, names);
    return;
  }

  // For LocalFunction: name is declared, body contains reads
  if (stmt.kind === 'LocalFunction') {
    if (stmt.body) for (const b of stmt.body) collectReadNames(b, names);
    return;
  }

  // For Index used as expression: object and key are read
  if (stmt.kind === 'Index') {
    collectReadNames(stmt.o, names);
    collectReadNames(stmt.i, names);
    return;
  }

  // For CallStat: the call expression is read
  if (stmt.kind === 'CallStat') {
    collectReadNames(stmt.call, names);
    return;
  }

  // For Return: values are read
  if (stmt.kind === 'Return') {
    if (stmt.values) for (const v of stmt.values) collectReadNames(v, names);
    return;
  }

  // For If/While/Repeat: conditions and bodies contain reads
  if (stmt.kind === 'If') {
    collectReadNames(stmt.cond, names);
    for (const c of stmt.clauses || []) {
      collectReadNames(c.cond, names);
      if (c.body) for (const b of c.body) collectReadNames(b, names);
    }
    if (stmt.orelse) for (const b of stmt.orelse) collectReadNames(b, names);
    return;
  }
  if (stmt.kind === 'While' || stmt.kind === 'Repeat') {
    collectReadNames(stmt.cond, names);
    if (stmt.body) for (const b of stmt.body) collectReadNames(b, names);
    return;
  }

  // A bare Name expression is a read
  if (stmt.kind === 'Name') {
    names.add(stmt.n);
    return;
  }

  // Generic traversal for other expression types
  for (const key of Object.keys(stmt)) {
    const val = stmt[key];
    if (key === 'targets' || key === 'names' || key === 'params' || key === 'vars') continue; // written positions
    if (Array.isArray(val)) for (const item of val) collectReadNames(item, names);
    else if (val && typeof val === 'object' && val.kind) collectReadNames(val, names);
  }
}

// Check if a name is read anywhere in the IR after a given position.
function isReadAfter(name, stmts, startIdx) {
  for (let i = startIdx; i < stmts.length; i++) {
    const names = new Set();
    collectReadNames(stmts[i], names);
    if (names.has(name)) return true;
  }
  return false;
}

// Eliminate redundant consecutive stores: x = v; x = v → x = v
function eliminateRedundantStores(stmts) {
  const out = [];
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i];
    const prev = out[out.length - 1];
    if (prev && isSameAssign(prev, s)) continue; // skip redundant store
    out.push(s);
  }
  return out;
}

// Eliminate dead stores: x = v where x is never read afterwards.
// Only removes pure expressions (no side effects) to be safe.
function eliminateDeadStores(stmts) {
  const out = [];
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i];
    if (isAssign(s) && s.targets.length === 1 && s.values.length === 1) {
      const t = s.targets[0];
      if (t && t.kind === 'Name') {
        const name = t.n;
        const value = s.values[0];
        // Check if the name is read anywhere after this statement
        const readAfter = isReadAfter(name, stmts, i + 1);
        // Check if the value is pure (no side effects)
        const isPure = isPureExpr(value);
        if (!readAfter && isPure) {
          // Dead store — skip it
          continue;
        }
      }
    }
    out.push(s);
  }
  return out;
}

// Pure expression check (simple, side-effect free).
function isPureExpr(e) {
  if (!e || typeof e !== 'object') return false;
  switch (e.kind) {
    case 'Nil': case 'Bool': case 'Num': case 'Str': case 'Name': case 'Vararg':
      return true;
    case 'Paren': return isPureExpr(e.e);
    case 'Un': return e.op === 'not' && isPureExpr(e.a);
    case 'Bin': return (e.op === 'and' || e.op === 'or') && isPureExpr(e.a) && isPureExpr(e.b);
    case 'Index': return isPureExpr(e.o) && isPureExpr(e.i);
    default: return false;
  }
}

// Consolidate consecutive Local declarations into a single Local.
function consolidateLocals(stmts) {
  const out = [];
  let i = 0;
  while (i < stmts.length) {
    const s = stmts[i];
    if (isLocal(s) && s.values && s.values.length === s.names.length) {
      // Try to merge with following Locals
      const mergedNames = [...s.names];
      const mergedValues = [...s.values];
      let j = i + 1;
      while (j < stmts.length && isLocal(stmts[j]) && stmts[j].values && stmts[j].values.length === stmts[j].names.length) {
        // Check for duplicate names
        const dup = stmts[j].names.some(n => mergedNames.includes(n));
        if (dup) break;
        mergedNames.push(...stmts[j].names);
        mergedValues.push(...stmts[j].values);
        j++;
      }
      out.push({
        kind: 'Local',
        id: s.id,
        names: mergedNames,
        values: mergedValues,
      });
      i = j;
    } else {
      out.push(s);
      i++;
    }
  }
  return out;
}

// Run all IR optimizations.
// Returns optimized statements.
function optimizeIR(stmts) {
  let result = [...stmts];
  result = eliminateRedundantStores(result);
  result = consolidateLocals(result);
  result = eliminateDeadStores(result);
  return result;
}

module.exports = { optimizeIR, isSameAssign, exprEqual };
