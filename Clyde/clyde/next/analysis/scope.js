// Clyde Next — Lexical scope analysis.
// Resolves variable bindings to their declaring scopes, tracks shadowing,
// and identifies upvalue captures. Every binding has a stable identity.

'use strict';

const {
  isLocal, isLocalFunction, isAssign, isIf, isWhile, isRepeat, isDo,
  isForNum, isForIn, isName, isCall, isTable, isFunc, isBin, isUn,
  isIndex, isMethod, isVararg, Binding,
} = require('../ir/nodes.js');

// Analyze scopes in the IR program.
// Returns { scopes, bindings, rootScope, upvalues } where:
//   scopes — Map from scope id to scope info
//   bindings — Map from binding id to Binding with scope info
//   rootScope — the top-level scope
//   upvalues — list of { binding, depth, kind } for captured variables
function analyzeScopes(program, bindings) {
  const scopes = new Map();
  const bindingScopes = new Map(); // bindingId -> scopeId
  const upvalues = [];
  let scopeCounter = 0;

  const rootScope = {
    id: 'scope-0',
    depth: 0,
    parent: null,
    bindings: new Map(),
    children: [],
    loc: null,
  };
  scopes.set(rootScope.id, rootScope);

  let currentScope = rootScope;

  function enterScope(depth) {
    const id = `scope-${scopeCounter++}`;
    const scope = {
      id, depth, parent: currentScope,
      bindings: new Map(),
      children: [],
      loc: null,
    };
    scopes.set(id, scope);
    currentScope.children.push(scope);
    const prev = currentScope;
    currentScope = scope;
    return { scope, prev };
  }

  function exitScope(prev) {
    currentScope = prev;
  }

  // Walk the IR and register all bindings
  function registerBindings(node, scope) {
    if (!node || typeof node !== 'object') return;

    switch (node.kind) {
      case 'Program':
        for (const s of node.statements || []) registerBindings(s, scope);
        break;

      case 'Local':
        for (const name of node.names) {
          const b = new Binding(name, 'local', scope.depth);
          scope.bindings.set(name, b);
          bindingScopes.set(b.id, scope.id);
        }
        if (node.values) for (const v of node.values) collectReads(v, scope);
        break;

      case 'LocalFunction':
        // The function name is bound in the current scope
        const fb = new Binding(node.name, 'localfunc', scope.depth);
        scope.bindings.set(node.name, fb);
        bindingScopes.set(fb.id, scope.id);
        // Function body is a new scope
        const fScope = enterScope(scope.depth + 1);
        // Parameters are bindings in the function scope
        for (const p of node.params || []) {
          const pb = new Binding(p, 'param', fScope.scope.depth);
          fScope.scope.bindings.set(p, pb);
          bindingScopes.set(pb.id, fScope.scope.id);
        }
        if (node.isVararg) {
          const vb = new Binding('...', 'vararg', fScope.scope.depth);
          fScope.scope.bindings.set('...', vb);
          bindingScopes.set(vb.id, fScope.scope.id);
        }
        for (const s of node.body || []) registerBindings(s, fScope.scope);
        exitScope(fScope.prev);
        break;

      case 'Assign':
        for (const t of node.targets || []) {
          if (t && t.kind === 'Name') {
            const b = resolveBinding(t.n, scope);
            if (b) {
              b.writes++;
              b.assigned = true;
            } else {
              // New binding in current scope
              const nb = new Binding(t.n, 'local', scope.depth);
              scope.bindings.set(t.n, nb);
              bindingScopes.set(nb.id, scope.id);
              nb.assigned = true;
              nb.writes++;
            }
          }
        }
        if (node.values) for (const v of node.values) collectReads(v, scope);
        break;

      case 'CallStat':
        collectReads(node.call, scope);
        break;

      case 'Return':
        if (node.values) for (const v of node.values) collectReads(v, scope);
        break;

      case 'If':
        for (const c of node.clauses || []) {
          collectReads(c.cond, scope);
          const sScope = enterScope(scope.depth + 1);
          for (const s of c.body || []) registerBindings(s, sScope.scope);
          exitScope(sScope.prev);
        }
        if (node.orelse) {
          const oScope = enterScope(scope.depth + 1);
          for (const s of node.orelse) registerBindings(s, oScope.scope);
          exitScope(oScope.prev);
        }
        break;

      case 'While':
        collectReads(node.cond, scope);
        const wScope = enterScope(scope.depth + 1);
        for (const s of node.body || []) registerBindings(s, wScope.scope);
        exitScope(wScope.prev);
        break;

      case 'Repeat':
        const rScope = enterScope(scope.depth + 1);
        for (const s of node.body || []) registerBindings(s, rScope.scope);
        exitScope(rScope.prev);
        collectReads(node.cond, scope);
        break;

      case 'Do':
        const dScope = enterScope(scope.depth + 1);
        for (const s of node.body || []) registerBindings(s, dScope.scope);
        exitScope(dScope.prev);
        break;

      case 'ForNum':
        // Loop variable is bound in the loop body scope
        const fnScope = enterScope(scope.depth + 1);
        const lvb = new Binding(node.var, 'loopvar', fnScope.scope.depth);
        fnScope.scope.bindings.set(node.var, lvb);
        bindingScopes.set(lvb.id, fnScope.scope.id);
        collectReads(node.start, scope);
        collectReads(node.limit, scope);
        if (node.step) collectReads(node.step, scope);
        for (const s of node.body || []) registerBindings(s, fnScope.scope);
        exitScope(fnScope.prev);
        break;

      case 'ForIn':
        const fiScope = enterScope(scope.depth + 1);
        for (const v of node.vars || []) {
          const vbb = new Binding(v, 'loopvar', fiScope.scope.depth);
          fiScope.scope.bindings.set(v, vbb);
          bindingScopes.set(vbb.id, fiScope.scope.id);
        }
        if (node.iters) for (const it of node.iters) collectReads(it, scope);
        for (const s of node.body || []) registerBindings(s, fiScope.scope);
        exitScope(fiScope.prev);
        break;

      case 'Func':
        // Anonymous function — new scope
        const afScope = enterScope(scope.depth + 1);
        for (const p of node.params || []) {
          const pb = new Binding(p, 'param', afScope.scope.depth);
          afScope.scope.bindings.set(p, pb);
          bindingScopes.set(pb.id, afScope.scope.id);
        }
        if (node.isVararg) {
          const vb = new Binding('...', 'vararg', afScope.scope.depth);
          afScope.scope.bindings.set('...', vb);
          bindingScopes.set(vb.id, afScope.scope.id);
        }
        for (const s of node.body || []) registerBindings(s, afScope.scope);
        exitScope(afScope.prev);
        break;

      case 'Table':
        if (node.items) for (const it of node.items) {
          if (it.key) collectReads(it.key, scope);
          collectReads(it.value, scope);
        }
        break;

      default:
        // Generic traversal
        for (const key of Object.keys(node)) {
          const val = node[key];
          if (Array.isArray(val)) for (const item of val) registerBindings(item, scope);
          else if (val && typeof val === 'object' && val.kind) registerBindings(val, scope);
        }
    }
  }

  // Collect read references to bindings
  function collectReads(expr, scope) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.kind === 'Name') {
      const b = resolveBinding(expr.n, scope);
      if (b) {
        b.reads++;
        expr.binding = b;
        // Check if this is an upvalue reference (binding in an enclosing scope)
        let s = scope;
        while (s && s !== rootScope) {
          if (s.bindings.has(expr.n) && s !== scope) {
            // This is an upvalue
            if (!b.captured) {
              b.captured = true;
              upvalues.push({ binding: b, depth: s.depth, kind: 'upvalue' });
            }
            break;
          }
          s = s.parent;
        }
      }
      return;
    }
    for (const key of Object.keys(expr)) {
      const val = expr[key];
      if (Array.isArray(val)) for (const item of val) collectReads(item, scope);
      else if (val && typeof val === 'object' && val.kind) collectReads(val, scope);
    }
  }

  // Resolve a name to a binding, searching current scope and parents
  function resolveBinding(name, scope) {
    let s = scope;
    while (s) {
      if (s.bindings.has(name)) return s.bindings.get(name);
      s = s.parent;
    }
    return null;
  }

  // Also register bindings passed from IR builder
  if (bindings) {
    for (const [id, b] of bindings) {
      if (!bindingScopes.has(id)) {
        // Binding created by IR builder but not yet scoped — add to root
        rootScope.bindings.set(b.name, b);
        bindingScopes.set(id, rootScope.id);
      }
    }
  }

  // Walk the program
  registerBindings(program, rootScope);

  return {
    scopes,
    bindings: bindingScopes,
    rootScope,
    upvalues,
    resolveBinding,
  };
}

// Find the declaring scope of a binding
function bindingScope(binding, scopeInfo) {
  const scopeId = scopeInfo.bindings.get(binding.id);
  return scopeId ? scopeInfo.scopes.get(scopeId) : null;
}

// Check if a name is shadowed in a given scope
function isShadowed(name, scope, scopeInfo) {
  let s = scope;
  while (s) {
    if (s.bindings.has(name)) return s !== scopeInfo.rootScope || s.bindings.get(name) !== name;
    s = s.parent;
  }
  return false;
}

module.exports = { analyzeScopes, bindingScope, isShadowed };
