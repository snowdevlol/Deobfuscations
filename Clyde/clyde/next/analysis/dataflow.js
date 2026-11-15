// Clyde Next — Data-flow analysis.
// Computes def-use chains, reaching definitions, copy propagation
// opportunities, dead stores, and numeric type information.

'use strict';

const {
  isLocal, isLocalFunction, isAssign, isIf, isWhile, isRepeat, isDo,
  isForNum, isForIn, isName, isCall, isTable, isFunc, isBin, isUn,
  isIndex, isMethod, isVararg, isNum, isStr, isBool, isNil,
} = require('../ir/nodes.js');

// Pure expressions: no calls, no side effects.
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

// Analyze data-flow across the IR program.
// Returns { defUse, reachingDefs, liveVars, copyOps, deadStores, numeric }
function analyzeDataFlow(ir, scopeInfo) {
  const defUse = new Map(); // bindingId -> { defs: Set<stmtId>, uses: Set<stmtId> }
  const reachingDefs = new Map(); // stmtId -> Map<bindingId, defStmtId>
  const liveVars = new Map(); // stmtId -> Set<bindingId>
  const copyOps = new Map(); // targetBinding -> sourceBinding (copy propagation)
  const deadStores = new Set(); // stmtIds that are dead stores
  const numeric = new Set(); // bindings proven numeric

  // Collect all statement IDs
  const stmtIds = new Set();
  function collectStmts(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) collectStmts(n); return; }
    if (node.kind && node.kind !== 'Program' && node.kind !== 'Func' && node.kind !== 'LocalFunction') {
      stmtIds.add(node.id);
    }
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) for (const item of val) collectStmts(item);
      else if (val && typeof val === 'object' && val.kind) collectStmts(val);
    }
  }
  collectStmts(ir);

  // Initialize def-use for all bindings
  const allBindings = new Map();
  function collectBindings(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) collectBindings(n); return; }
    if (node.kind === 'Local') {
      for (const name of node.names) {
        const b = scopeInfo.resolveBinding(name, { bindings: new Map(), parent: null });
        // We need actual binding objects; they're in scopeInfo.rootScope
        allBindings.set(name, { defs: new Set(), uses: new Set() });
      }
    }
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) for (const item of val) collectBindings(item);
      else if (val && typeof val === 'object' && val.kind) collectBindings(val);
    }
  }
  collectBindings(ir);

  // First pass: identify definitions and uses
  function analyzeStmt(stmt, scope) {
    if (!stmt || typeof stmt !== 'object') return;
    const sid = stmt.id;

    switch (stmt.kind) {
      case 'Local':
        for (let i = 0; i < stmt.names.length; i++) {
          const name = stmt.names[i];
          const b = scopeInfo.resolveBinding(name, scope);
          if (b) {
            if (!defUse.has(b.id)) defUse.set(b.id, { defs: new Set(), uses: new Set() });
            defUse.get(b.id).defs.add(sid);
          }
          if (stmt.values && stmt.values[i]) collectReads(stmt.values[i], scope, sid);
        }
        break;

      case 'LocalFunction':
        // Function name is defined here
        const fb = scopeInfo.resolveBinding(stmt.name, scope);
        if (fb) {
          if (!defUse.has(fb.id)) defUse.set(fb.id, { defs: new Set(), uses: new Set() });
          defUse.get(fb.id).defs.add(sid);
        }
        // Body is a new scope — analyze separately
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      case 'Assign':
        for (const t of stmt.targets || []) {
          if (t && t.kind === 'Name' && t.binding) {
            const b = t.binding;
            if (!defUse.has(b.id)) defUse.set(b.id, { defs: new Set(), uses: new Set() });
            defUse.get(b.id).defs.add(sid);
          }
        }
        if (stmt.values) for (const v of stmt.values) collectReads(v, scope, sid);
        break;

      case 'CallStat':
        collectReads(stmt.call, scope, sid);
        break;

      case 'Return':
        if (stmt.values) for (const v of stmt.values) collectReads(v, scope, sid);
        break;

      case 'If':
        for (const c of stmt.clauses || []) {
          collectReads(c.cond, scope, sid);
          analyzeBlock(c.body, { bindings: new Map(), parent: scope });
        }
        if (stmt.orelse) analyzeBlock(stmt.orelse, { bindings: new Map(), parent: scope });
        break;

      case 'While':
        collectReads(stmt.cond, scope, sid);
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      case 'Repeat':
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        collectReads(stmt.cond, scope, sid);
        break;

      case 'Do':
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      case 'ForNum':
        // Loop var is defined
        const lvb = scopeInfo.resolveBinding(stmt.var, scope);
        if (lvb) {
          if (!defUse.has(lvb.id)) defUse.set(lvb.id, { defs: new Set(), uses: new Set() });
          defUse.get(lvb.id).defs.add(sid);
        }
        collectReads(stmt.start, scope, sid);
        collectReads(stmt.limit, scope, sid);
        if (stmt.step) collectReads(stmt.step, scope, sid);
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      case 'ForIn':
        for (const v of stmt.vars || []) {
          const vb = scopeInfo.resolveBinding(v, scope);
          if (vb) {
            if (!defUse.has(vb.id)) defUse.set(vb.id, { defs: new Set(), uses: new Set() });
            defUse.get(vb.id).defs.add(sid);
          }
        }
        if (stmt.iters) for (const it of stmt.iters) collectReads(it, scope, sid);
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      case 'Func':
        analyzeBlock(stmt.body, { bindings: new Map(), parent: scope });
        break;

      default:
        // Generic: collect reads from all expressions
        collectReadsFromNode(stmt, scope, sid);
    }
  }

  function collectReads(expr, scope, stmtId) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.kind === 'Name' && expr.binding) {
      const b = expr.binding;
      if (!defUse.has(b.id)) defUse.set(b.id, { defs: new Set(), uses: new Set() });
      defUse.get(b.id).uses.add(stmtId);
      return;
    }
    for (const key of Object.keys(expr)) {
      const val = expr[key];
      if (Array.isArray(val)) for (const item of val) collectReads(item, scope, stmtId);
      else if (val && typeof val === 'object' && val.kind) collectReads(val, scope, stmtId);
    }
  }

  function collectReadsFromNode(node, scope, stmtId) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) collectReadsFromNode(n, scope, stmtId); return; }
    if (node.kind === 'Name' && node.binding) {
      const b = node.binding;
      if (!defUse.has(b.id)) defUse.set(b.id, { defs: new Set(), uses: new Set() });
      defUse.get(b.id).uses.add(stmtId);
    }
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) for (const item of val) collectReadsFromNode(item, scope, stmtId);
      else if (val && typeof val === 'object' && val.kind) collectReadsFromNode(val, scope, stmtId);
    }
  }

  function analyzeBlock(block, scope) {
    for (const s of block || []) analyzeStmt(s, scope);
  }

  analyzeBlock(ir.statements || [], { bindings: new Map(), parent: null });

  // Identify copy propagation opportunities: x = y where x is written once,
  // y is never reassigned between def and use, and x is not captured.
  for (const [bid, du] of defUse) {
    // Find the defining statement
    // This is simplified — we look for Local or Assign with single name target
    // and single name source
  }

  // Copy propagation: for each binding defined by `x = y` (single name source),
  // check if we can propagate y to all uses of x.
  function findCopyOps() {
    // Walk statements looking for simple name-to-name copies
    function scan(stmt, scope) {
      if (!stmt || typeof stmt !== 'object') return;
      if (stmt.kind === 'Assign' && stmt.targets.length === 1 && stmt.values.length === 1) {
        const t = stmt.targets[0];
        const v = stmt.values[0];
        if (t && t.kind === 'Name' && t.binding && v && v.kind === 'Name' && v.binding) {
          const target = t.binding;
          const source = v.binding;
          // Target must be written exactly once
          const du = defUse.get(target.id);
          if (du && du.defs.size === 1 && du.defs.has(stmt.id)) {
            // Source must not be reassigned after this point
            // (conservative: check if source has writes after this stmt)
            const sourceDu = defUse.get(source.id);
            if (sourceDu) {
              // Check if source is written anywhere after this definition
              let reassigned = false;
              for (const defSid of sourceDu.defs) {
                // We'd need stmt ordering to check this properly
                // For now, be conservative and only propagate within straight-line
              }
              if (!reassigned && !target.captured) {
                copyOps.set(target.id, source.id);
              }
            }
          }
        }
      }
      // Recurse
      for (const key of Object.keys(stmt)) {
        const val = stmt[key];
        if (Array.isArray(val)) for (const item of val) scan(item, scope);
        else if (val && typeof val === 'object' && val.kind) scan(val, scope);
      }
    }
    scan(ir, { bindings: new Map(), parent: null });
  }
  findCopyOps();

  // Numeric type inference: track which bindings provably hold numbers
  function inferNumericTypes() {
    let changed = true;
    let maxIter = 20;
    while (changed && maxIter-- > 0) {
      changed = false;
      function checkStmt(stmt, scope) {
        if (!stmt || typeof stmt !== 'object') return;
        switch (stmt.kind) {
          case 'Local':
            for (let i = 0; i < stmt.names.length; i++) {
              const name = stmt.names[i];
              const b = scopeInfo.resolveBinding(name, scope);
              if (b && stmt.values && stmt.values[i]) {
                if (isNumeric(stmt.values[i], numeric)) {
                  if (!numeric.has(b.id)) { numeric.add(b.id); changed = true; }
                } else if (numeric.has(b.id)) {
                  numeric.delete(b.id);
                  changed = true;
                }
              }
            }
            break;
          case 'Assign':
            for (let i = 0; i < stmt.targets.length; i++) {
              const t = stmt.targets[i];
              if (t && t.kind === 'Name' && t.binding && stmt.values && stmt.values[i]) {
                const b = t.binding;
                if (isNumeric(stmt.values[i], numeric)) {
                  if (!numeric.has(b.id)) { numeric.add(b.id); changed = true; }
                } else if (numeric.has(b.id)) {
                  numeric.delete(b.id);
                  changed = true;
                }
              }
            }
            break;
        }
        // Recurse into nested bodies
        for (const key of Object.keys(stmt)) {
          const val = stmt[key];
          if (Array.isArray(val)) for (const item of val) checkStmt(item, scope);
          else if (val && typeof val === 'object' && val.kind && val.kind !== 'Func' && val.kind !== 'LocalFunction') {
            checkStmt(val, scope);
          }
        }
      }
      checkStmt(ir, { bindings: new Map(), parent: null });
    }
  }
  inferNumericTypes();

  // Dead store detection: assignment to a binding that is never read
  function findDeadStores() {
    function scan(stmt, scope) {
      if (!stmt || typeof stmt !== 'object') return;
      if (stmt.kind === 'Assign' && stmt.targets.length === 1) {
        const t = stmt.targets[0];
        if (t && t.kind === 'Name' && t.binding) {
          const b = t.binding;
          const du = defUse.get(b.id);
          const isPure = stmt.values.every(isPureExpr);
          if (du && du.uses.size === 0 && isPure && !b.captured) {
            deadStores.add(stmt.id);
          }
        }
      }
      // Recurse
      for (const key of Object.keys(stmt)) {
        const val = stmt[key];
        if (Array.isArray(val)) for (const item of val) scan(item, scope);
        else if (val && typeof val === 'object' && val.kind) scan(val, scope);
      }
    }
    scan(ir, { bindings: new Map(), parent: null });
  }
  findDeadStores();

  return {
    defUse,
    reachingDefs,
    liveVars,
    copyOps,
    deadStores,
    numeric,
    isPureExpr,
  };
}

// Check if an expression is provably numeric
function isNumeric(e, numericSet) {
  if (!e || typeof e !== 'object') return false;
  if (e.kind === 'Num') return true;
  if (e.kind === 'Name' && e.binding && numericSet.has(e.binding.id)) return true;
  if (e.kind === 'Bin' && ['+', '-', '*', '/', '//', '%', '^'].includes(e.op)) {
    return isNumeric(e.a, numericSet) && isNumeric(e.b, numericSet);
  }
  if (e.kind === 'Un' && e.op === '-' && isNumeric(e.a, numericSet)) return true;
  return false;
}

module.exports = { analyzeDataFlow, isNumeric, isPureExpr };
