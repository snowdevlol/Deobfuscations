'use strict';

// Scope resolution for the quality gate.
//
// luaparse only tags *declaration* identifiers with `isLocal`; plain reads carry
// no flag. Deciding whether a read is bound, and therefore whether an output is
// correct, needs a real scope walk: Lua binds a name at the point of declaration,
// so a read that appears before a later `local` in the same block is NOT bound by
// it -- it refers to an outer local or a global.
//
// This resolver records, for every read, which declaration (if any) it resolves
// to, plus enough position information to prove definition-before-use.

function isNode(x) {
  return x && typeof x === 'object' && typeof x.type === 'string';
}

function children(node) {
  const out = [];
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'range' || k === 'type') continue;
    const v = node[k];
    if (Array.isArray(v)) {
      for (const item of v) if (isNode(item)) out.push(item);
    } else if (isNode(v)) out.push(v);
  }
  return out;
}

class Scope {
  constructor(parent, kind) {
    this.parent = parent;
    this.kind = kind; // 'chunk' | 'function' | 'block'
    this.names = new Map(); // name -> { kind, node, order }
  }
  lookup(name) {
    let s = this;
    while (s) {
      if (s.names.has(name)) return s.names.get(name);
      s = s.parent;
    }
    return null;
  }
}

// A monotonic counter gives every declaration and every read a global order so
// "declared after this read" can be decided without relying on line numbers.
let seq = 0;

function analyze(ast) {
  const reads = [];   // { name, scopePath, order, bound: {...} | null }
  const decls = [];   // { name, kind, order, valueOrder, valueKind }
  const chunk = new Scope(null, 'chunk');

  const declare = (scope, name, kind, order, extra = {}) => {
    scope.names.set(name, Object.assign({ kind, order }, extra));
    decls.push(Object.assign({ name, kind, order, scope: scope.kind }, extra));
  };

  const evalExpr = (node, scope) => {
    if (!isNode(node)) return;
    switch (node.type) {
      case 'Identifier': {
        const order = ++seq;
        reads.push({ name: node.name, order, bound: scope.lookup(node.name) });
        return;
      }
      // `a.b` reads only `a`: `b` is a field name, never a variable.
      case 'MemberExpression': {
        evalExpr(node.base || node.indexer, scope);
        if (node.index && node.index.type !== 'StringLiteral') evalExpr(node.index, scope);
        return;
      }
      case 'TableKeyString':
        evalExpr(node.value, scope);
        return;
      case 'TableKey':
        evalExpr(node.key, scope);
        evalExpr(node.value, scope);
        return;
      // `f{...}` / `f"..."` sugar: the string/table is a literal argument.
      case 'StringLiteral':
      case 'NumericLiteral':
      case 'BooleanLiteral':
      case 'NilLiteral':
      case 'VarargLiteral':
        return;
      case 'FunctionDeclaration': {
        // Lua: `function a.b.c() end` assigns to the path, it does not declare.
        if (node.isLocal && node.identifier) {
          declare(scope, node.identifier.name, 'local-function', ++seq, { fnNode: node });
        }
        enterFunction(node, scope);
        return;
      }
      default:
        for (const c of children(node)) evalExpr(c, scope);
    }
  };

  const enterFunction = (node, outerScope) => {
    const fnScope = new Scope(outerScope, 'function');
    for (const p of node.parameters || []) {
      if (p && p.type === 'Identifier') declare(fnScope, p.name, 'parameter', ++seq);
      if (p && p.type === 'VarargLiteral') declare(fnScope, '...', 'vararg', ++seq);
    }
    runBlock(node.body || [], fnScope, true);
  };

  const runBlock = (body, scope, reuse) => {
    const block = reuse ? scope : new Scope(scope, 'block');
    for (const stmt of body) runStmt(stmt, block);
  };

  const runStmt = (stmt, scope) => {
    if (!isNode(stmt)) return;
    switch (stmt.type) {
      case 'LocalStatement': {
        // Initializer expressions are evaluated before the names come into scope.
        for (const v of stmt.init || []) evalExpr(v, scope);
        for (let i = 0; i < stmt.variables.length; i++) {
          const v = stmt.variables[i];
          const initIdx = i < (stmt.init || []).length ? stmt.init[i] : null;
          declare(scope, v.name, 'local', ++seq, {
            hasInit: !!initIdx,
            initKind: initIdx && initIdx.type === 'FunctionDeclaration' ? 'function' : 'expression',
            initNode: initIdx,
          });
        }
        return;
      }
      case 'AssignmentStatement': {
        for (const v of stmt.init || []) evalExpr(v, scope);
        for (const t of stmt.variables || []) evalExpr(t, scope);
        return;
      }
      case 'FunctionDeclaration': {
        // `local function f` declares f *before* the body, which is what makes
        // recursion work.
        if (stmt.isLocal && stmt.identifier) {
          declare(scope, stmt.identifier.name, 'local-function', ++seq, { fnNode: stmt });
        } else if (stmt.identifier) {
          // global function: resolve the target path as a write, not a new local
          evalExpr(stmt.identifier, scope);
        }
        enterFunction(stmt, scope);
        return;
      }
      case 'CallStatement':
      case 'ReturnStatement':
      case 'IfStatement':
      case 'WhileStatement':
      case 'RepeatStatement':
      case 'DoStatement':
      case 'ForNumericStatement':
      case 'ForGenericStatement':
        runControl(stmt, scope);
        return;
      default:
        for (const c of children(stmt)) evalExpr(c, scope);
    }
  };

  const runControl = (stmt, scope) => {
    switch (stmt.type) {
      case 'CallStatement': return evalExpr(stmt.expression, scope);
      case 'ReturnStatement': for (const v of stmt.arguments || []) evalExpr(v, scope); return;
      case 'IfStatement': {
        const bodies = [];
        for (const clause of stmt.clauses || []) {
          evalExpr(clause.condition, scope);
          bodies.push(clause.body || []);
        }
        for (const b of bodies) runBlock(b, scope, false);
        return;
      }
      case 'WhileStatement': {
        evalExpr(stmt.condition, scope);
        runBlock(stmt.body || [], scope, false);
        return;
      }
      case 'RepeatStatement': {
        // The `until` condition can see locals declared in the body.
        const inner = new Scope(scope, 'block');
        // Locals in the body must be declared before the condition is evaluated,
        // so evaluate the body first, then the condition in the same scope.
        for (const s of stmt.body || []) runStmt(s, inner);
        evalExpr(stmt.condition, inner);
        return;
      }
      case 'DoStatement': return runBlock(stmt.body || [], scope, false);
      case 'ForNumericStatement': {
        evalExpr(stmt.start, scope);
        evalExpr(stmt.end, scope);
        if (stmt.step) evalExpr(stmt.step, scope);
        const inner = new Scope(scope, 'block');
        declare(inner, stmt.variable.name, 'loop-variable', ++seq);
        runBlock(stmt.body || [], inner, true);
        return;
      }
      case 'ForGenericStatement': {
        for (const v of stmt.iterators || []) evalExpr(v, scope);
        const inner = new Scope(scope, 'block');
        for (const v of stmt.variables || []) declare(inner, v.name, 'loop-variable', ++seq);
        runBlock(stmt.body || [], inner, true);
        return;
      }
      default:
        for (const c of children(stmt)) evalExpr(c, scope);
    }
  };

  for (const stmt of ast.body || []) runStmt(stmt, chunk);
  return { reads, decls, chunk };
}

module.exports = { analyze, Scope };
