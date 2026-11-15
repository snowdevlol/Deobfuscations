// Clyde Next — Function and closure reconstruction.
// Recovers named local functions, anonymous functions, closures, captures,
// and preserves execution order.

'use strict';

const {
  isLocalFunction, isFunc, isName, isCall, isTable,
} = require('../ir/nodes.js');

// Reconstruct functions and closures in the IR.
// Identifies closure captures, preserves upvalue bindings, and recovers
// function roles from usage patterns.
function reconstructFunctions(ir, scopeInfo) {
  const capturedBindings = new Set();
  const closures = [];

  // Find all function nodes and their captured variables
  function findFunctions(node, depth = 0) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) findFunctions(n, depth); return; }

    if (node.kind === 'LocalFunction' || node.kind === 'Func') {
      const funcInfo = {
        node,
        name: node.kind === 'LocalFunction' ? node.name : null,
        params: node.params || [],
        isVararg: node.isVararg || false,
        depth,
        captures: [],
        calledBy: [],
      };

      // Find variables captured from enclosing scopes
      function findCaptures(expr, currentScope) {
        if (!expr || typeof expr !== 'object') return;
        if (expr.kind === 'Name' && expr.binding) {
          const b = expr.binding;
          // If binding is in an enclosing scope, it's captured
          let scope = currentScope;
          while (scope && scope.parent) {
            if (scope.bindings && scope.bindings.has(b.name)) {
              // Found binding in enclosing scope
              if (!capturedBindings.has(b.id)) {
                capturedBindings.add(b.id);
                funcInfo.captures.push(b);
                b.captured = true;
              }
              return;
            }
            scope = scope.parent;
          }
        }
        for (const key of Object.keys(expr)) {
          const val = expr[key];
          if (Array.isArray(val)) for (const item of val) findCaptures(item, currentScope);
          else if (val && typeof val === 'object' && val.kind) findCaptures(val, currentScope);
        }
      }

      // Scan function body for captures
      if (node.body) {
        for (const s of node.body) scanStmtForCaptures(s);
      }

      closures.push(funcInfo);
    }

    // Recurse into nested bodies
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) for (const item of val) findFunctions(item, depth + 1);
      else if (val && typeof val === 'object' && val.kind) findFunctions(val, depth + 1);
    }
  }

  function scanStmtForCaptures(stmt) {
    if (!stmt || typeof stmt !== 'object') return;
    if (Array.isArray(stmt)) { for (const s of stmt) scanStmtForCaptures(s); return; }
    // Collect all name reads in this statement
    function collectNames(node) {
      if (!node || typeof node !== 'object') return;
      if (node.kind === 'Name' && node.binding) {
        capturedBindings.add(node.binding.id);
        node.binding.captured = true;
      }
      for (const key of Object.keys(node)) {
        const val = node[key];
        if (Array.isArray(val)) for (const item of val) collectNames(item);
        else if (val && typeof val === 'object' && val.kind) collectNames(val);
      }
    }
    collectNames(stmt);
  }

  findFunctions(ir);

  // Annotate functions with capture info
  for (const closure of closures) {
    closure.node._captures = closure.captures;
    closure.node._capturedBindingIds = closure.captures.map(c => c.id);
  }

  return {
    ir,
    closures,
    capturedBindings: Array.from(capturedBindings),
  };
}

module.exports = { reconstructFunctions };
