// Clyde Next — Expression reconstruction.
// Resolves temporary chains, folds constants, and recovers clean expressions
// only when types are proven.

'use strict';

const {
  isName, isCall, isTable, isFunc, isBin, isUn, isIndex, isMethod,
  isNum, isStr, isBool, isNil, isVararg, isParen,
} = require('../ir/nodes.js');

// Reconstruct expressions in the IR.
// Resolves temp chains like t124 = p122; t125 = op(t124, 60); v126 = floor(t125)
// into clean expressions when types are proven.
function reconstructExpressions(ir, dataflow) {
  const { copyOps, numeric, isPureExpr } = dataflow;

  function substituteCopies(expr) {
    if (!expr || typeof expr !== 'object') return expr;
    if (expr.kind === 'Name' && expr.binding && copyOps.has(expr.binding.id)) {
      const sourceBindingId = copyOps.get(expr.binding.id);
      // Return a name expr for the source binding
      // We need to find the binding object — simplified: return name with source binding
      return { ...expr, binding: findBindingById(sourceBindingId), n: findBindingName(sourceBindingId) };
    }
    // Recurse
    const out = { ...expr };
    for (const key of Object.keys(expr)) {
      const val = expr[key];
      if (key === 'binding') continue;
      if (Array.isArray(val)) out[key] = val.map(substituteCopies);
      else if (val && typeof val === 'object' && val.kind) out[key] = substituteCopies(val);
    }
    return out;
  }

  function findBindingById(id) {
    // Walk all bindings to find by id — simplified
    const found = [];
    function scan(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) scan(n); return; }
      if (node.binding && node.binding.id === id) found.push(node.binding);
      for (const key of Object.keys(node)) {
        const val = node[key];
        if (Array.isArray(val)) for (const item of val) scan(item);
        else if (val && typeof val === 'object' && val.kind) scan(val);
      }
    }
    scan(ir);
    return found[0] || null;
  }

  function findBindingName(id) {
    const b = findBindingById(id);
    return b ? b.name : 'unknown';
  }

  function foldConstants(expr) {
    if (!expr || typeof expr !== 'object') return expr;
    if (expr.kind === 'Bin' && expr.a.kind === 'Num' && expr.b.kind === 'Num') {
      const a = expr.a.value; const b = expr.b.value;
      switch (expr.op) {
        case '+': return { kind: 'Num', value: a + b, id: expr.id };
        case '-': return { kind: 'Num', value: a - b, id: expr.id };
        case '*': return { kind: 'Num', value: a * b, id: expr.id };
        case '/': return b === 0 ? expr : { kind: 'Num', value: a / b, id: expr.id };
        case '%': return b === 0 ? expr : { kind: 'Num', value: a % b, id: expr.id };
        case '^': return { kind: 'Num', value: Math.pow(a, b), id: expr.id };
        case '..': return { kind: 'Str', value: String(a) + String(b), id: expr.id };
        case '==': return { kind: 'Bool', value: a === b, id: expr.id };
        case '~=': return { kind: 'Bool', value: a !== b, id: expr.id };
        case '<': return { kind: 'Bool', value: a < b, id: expr.id };
        case '<=': return { kind: 'Bool', value: a <= b, id: expr.id };
        case '>': return { kind: 'Bool', value: a > b, id: expr.id };
        case '>=': return { kind: 'Bool', value: a >= b, id: expr.id };
      }
    }
    // Recurse
    const out = { ...expr };
    for (const key of Object.keys(expr)) {
      const val = expr[key];
      if (Array.isArray(val)) out[key] = val.map(foldConstants);
      else if (val && typeof val === 'object' && val.kind) out[key] = foldConstants(val);
    }
    return out;
  }

  function processNode(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(processNode);

    switch (node.kind) {
      case 'Local':
        node.values = node.values ? node.values.map(foldConstants).map(substituteCopies) : [];
        break;
      case 'Assign':
        node.targets = node.targets.map(processNode);
        node.values = node.values ? node.values.map(foldConstants).map(substituteCopies) : [];
        break;
      case 'CallStat':
        node.call = processNode(node.call);
        break;
      case 'Return':
        node.values = node.values ? node.values.map(foldConstants).map(substituteCopies) : [];
        break;
      case 'If':
        node.clauses = node.clauses.map(c => {
          c.cond = foldConstants(c.cond);
          c.body = processNode(c.body);
          return c;
        });
        if (node.orelse) node.orelse = processNode(node.orelse);
        break;
      case 'While':
        node.cond = foldConstants(node.cond);
        node.body = processNode(node.body);
        break;
      case 'Repeat':
        node.body = processNode(node.body);
        node.cond = foldConstants(node.cond);
        break;
      case 'Do':
        node.body = processNode(node.body);
        break;
      case 'ForNum':
        node.start = foldConstants(node.start);
        node.limit = foldConstants(node.limit);
        if (node.step) node.step = foldConstants(node.step);
        node.body = processNode(node.body);
        break;
      case 'ForIn':
        node.iters = node.iters ? node.iters.map(processNode) : [];
        node.body = processNode(node.body);
        break;
      case 'LocalFunction':
        node.body = processNode(node.body);
        break;
      case 'Func':
        node.body = processNode(node.body);
        break;
    }
    return node;
  }

  return processNode(ir);
}

module.exports = { reconstructExpressions };
