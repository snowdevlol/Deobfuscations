'use strict';

// Conservative data-flow analysis for Clyde's structured AST.
//
// Provides safe temporary elimination:
//   - Dead store elimination: remove assignments to never-read variables
//   - Copy propagation: replace single-use name copies with the source name
//   - Numeric type inference: track which variables provably hold numbers
//
// Safety rules (never violated):
//   1. Never propagate across control-flow boundaries (if/while/for/do)
//   2. Never propagate if the source variable is reassigned between def and use
//   3. Never propagate if the variable is captured by a closure
//   4. Never propagate if it would cause duplicate evaluation of a
//      potentially side-effecting expression (only name-to-name copies)
//   5. Never eliminate a store if the value has side effects
//   6. Respect scope boundaries and shadowing

const { nameCensus } = require('./resugar.js');

const LOCAL_RE = /^[vt]\d+$/;
function isLocalName(n) { return LOCAL_RE.test(n); }

// Pure expressions: no calls, no side effects. Property access (index) is
// pure when both object and key are pure - it evaluates the same number of
// times before and after copy propagation (the __index metamethod, if any,
// is invoked once either way).
function isPureExpr(e) {
  if (!e || typeof e !== 'object') return false;
  switch (e.k) {
    case 'nil': case 'bool': case 'num': case 'str': case 'name': case 'vararg':
      return true;
    case 'paren': return isPureExpr(e.e);
    case 'un': return e.op === 'not' && isPureExpr(e.a);
    case 'bin': return (e.op === 'and' || e.op === 'or') &&
      isPureExpr(e.a) && isPureExpr(e.b);
    case 'index': return isPureExpr(e.o) && isPureExpr(e.i);
    default: return false;
  }
}

// Deep-clone an expression AST node (no shared references).
function deepCloneExpr(e) {
  if (!e || typeof e !== 'object') return e;
  if (Array.isArray(e)) return e.map(deepCloneExpr);
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (Array.isArray(v)) out[k] = v.map(deepCloneExpr);
    else if (v && typeof v === 'object') out[k] = deepCloneExpr(v);
    else out[k] = v;
  }
  return out;
}

// Check if an expression is a numeric literal.
function isNumericLiteral(e) {
  return e && e.k === 'num';
}

// Check if an expression is a known numeric value: a numeric literal or a
// variable proven to be numeric.
function isKnownNumeric(e, numeric) {
  return e && (isNumericLiteral(e) || (e.k === 'name' && numeric.has(e.n)));
}

// Check if an expression is a __clyde_vm_opNN arithmetic helper call.
const ARITH_HELPER_RE = /^__clyde_vm_op\d+$/;
function isArithmeticHelperCall(e) {
  return e && e.k === 'call' && e.f.k === 'name' && ARITH_HELPER_RE.test(e.f.n) &&
    e.args.length === 2;
}

// Map arithmetic helper opcode to native operator.
function helperToOp(helperName) {
  const id = parseInt(helperName.replace('__clyde_vm_op', ''), 10);
  const opMap = {
    68: '+', 69: '-', 70: '*', 71: '/', 72: '%', 73: '^', 74: '..', 75: '//',
  };
  return opMap[id];
}

// Control-flow statements that reset substitution maps.
// Substitutions cannot cross these boundaries because the source variable
// may be reassigned inside the body on some paths.
function isControlFlowBoundary(s) {
  return s.k === 'if' || s.k === 'while' || s.k === 'repeat' ||
    s.k === 'fornum' || s.k === 'forin' || s.k === 'do';
}

// Collect names assigned by a statement (targets of assignments/declarations).
function assignedNames(s) {
  const names = new Set();
  if (s.k === 'local') {
    for (const n of s.names) names.add(n);
  } else if (s.k === 'assign') {
    for (const t of s.targets) {
      if (t.k === 'name') names.add(t.n);
    }
  } else if (s.k === 'fornum') {
    names.add(s.var);
  } else if (s.k === 'forin') {
    for (const v of s.vars) names.add(v);
  }
  return names;
}

// Get the header expressions of a control-flow statement (conditions, etc.).
// Substitutions may be applied to headers but not bodies.
function headerExprs(s) {
  const exprs = [];
  if (s.k === 'if') {
    for (const c of s.clauses) exprs.push(c.cond);
  } else if (s.k === 'while' || s.k === 'repeat') {
    exprs.push(s.cond);
  } else if (s.k === 'fornum') {
    exprs.push(s.start, s.limit);
    if (s.step) exprs.push(s.step);
  } else if (s.k === 'forin') {
    exprs.push(...(s.iters || []));
  }
  return exprs.filter(Boolean);
}

// Substitute names in an expression according to a substitution map.
// The map maps name → replacement expression (which may be any expression,
// not just a name). Replacement expressions are deep-cloned to avoid sharing.
function subExpr(e, sub) {
  if (!e || typeof e !== 'object') return e;
  switch (e.k) {
    case 'name':
      if (sub.has(e.n)) {
        const replacement = sub.get(e.n);
        return deepCloneExpr(replacement);
      }
      return e;
    case 'bin': return Object.assign({}, e, { a: subExpr(e.a, sub), b: subExpr(e.b, sub) });
    case 'un': return Object.assign({}, e, { a: subExpr(e.a, sub) });
    case 'paren': return Object.assign({}, e, { e: subExpr(e.e, sub) });
    case 'index': return Object.assign({}, e, { o: subExpr(e.o, sub), i: subExpr(e.i, sub) });
    case 'call': return Object.assign({}, e, { f: subExpr(e.f, sub), args: e.args.map(a => subExpr(a, sub)) });
    case 'method': return Object.assign({}, e, { o: subExpr(e.o, sub), args: e.args.map(a => subExpr(a, sub)) });
    case 'table': return Object.assign({}, e, {
      items: e.items.map(it => ({ key: it.key ? subExpr(it.key, sub) : null, value: subExpr(it.value, sub) })),
    });
    default: return e;
  }
}

// Substitute names in a statement's values/targets/condition, but NOT in
// nested function bodies or control-flow bodies (those are handled by
// recursive calls with fresh substitution maps).
function substituteStmt(s, sub) {
  // Declaration positions (names being defined) must NOT be substituted
  // - they are new bindings, not references to previous names.
  switch (s.k) {
    case 'local': return Object.assign({}, s, {
      values: (s.values || []).map(v => subExpr(v, sub)),
    });
    case 'assign': return Object.assign({}, s, {
      targets: s.targets.map(t => t.k === 'index' ? subExpr(t, sub) : t),
      values: (s.values || []).map(v => subExpr(v, sub)),
    });
    case 'callstat': return Object.assign({}, s, {
      call: Object.assign({}, s.call, {
        f: subExpr(s.call.f, sub),
        args: s.call.args.map(a => subExpr(a, sub)),
      }),
    });
    case 'return': return Object.assign({}, s, {
      values: (s.values || []).map(v => subExpr(v, sub)),
    });
    case 'close': case 'iterprep': return Object.assign({}, s, {});
    case 'while': return Object.assign({}, s, {
      cond: subExpr(s.cond, sub),
      body: s.body, // body processed separately with fresh sub
    });
    case 'repeat': return Object.assign({}, s, {
      body: s.body,
      cond: subExpr(s.cond, sub),
    });
    case 'do': return Object.assign({}, s, { body: s.body });
    case 'fornum': return Object.assign({}, s, {
      start: subExpr(s.start, sub),
      limit: subExpr(s.limit, sub),
      step: s.step ? subExpr(s.step, sub) : null,
      body: s.body,
    });
    case 'forin': return Object.assign({}, s, {
      iters: (s.iters || []).map(v => subExpr(v, sub)),
      body: s.body,
    });
    case 'localfunc': return Object.assign({}, s, {
      body: s.body,
    });
    case 'if': return Object.assign({}, s, {
      clauses: s.clauses.map(c => Object.assign({}, c, {
        cond: subExpr(c.cond, sub),
        body: c.body,
      })),
      orelse: s.orelse,
    });
    default: return s;
  }
}

// Check if a statement is a pure copy: x = expr (assign only, not local
// declaration) where expr is pure (no side effects) and x is a generated
// name. Returns { target, sourceExpr, isNameCopy } where sourceExpr is the
// expression to substitute for target and isNameCopy is true when the source
// is a simple name (safe to substitute in multiple places).
//
// We do NOT handle `local x = expr` because that is a declaration - the
// name x is being bound for the first time, and eliminating the declaration
// would leave x undefined.
function isPureCopyOrExpr(s, reads, writes) {
  let target, sourceExpr;
  if (s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name' &&
      s.values?.length === 1) {
    target = s.targets[0].n;
    sourceExpr = s.values[0];
  } else {
    return null;
  }

  if (!isLocalName(target)) return null;
  if (!isPureExpr(sourceExpr)) return null;

  // Target must be written exactly once.
  if (writes.get(target) !== 1) return null;

  // For name-to-name copies, multiple reads are safe (names have no
  // side effects). For name-to-expression copies, require reads === 1
  // to avoid duplicating potentially side-effecting expressions.
  const isNameCopy = sourceExpr.k === 'name';
  if (!isNameCopy && reads.get(target) !== 1) return null;

  return { target, sourceExpr, isNameCopy };
}

// Check if a statement is a pure name-to-name copy (kept for compatibility).
function isPureCopy(s) {
  const result = isPureCopyOrExpr(s, new Map(), new Map());
  return result ? { target: result.target, source: result.sourceExpr.k === 'name' ? result.sourceExpr.n : null } : null;
}

// Propagate copies within a straight-line statement list.
// Resets the substitution map at every control-flow boundary.
function propagateCopies(list, capturedNames = new Set()) {
  const { reads, writes } = nameCensus(list);
  const sub = new Map();
  const out = [];
  let changed = false;

  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    // Control-flow boundary: reset substitutions, process body recursively.
    if (isControlFlowBoundary(s)) {
      // Substitute into the header, then process the body with a fresh map.
      let t = substituteStmt(s, sub);
      const body = extractBody(t);
      if (body) {
        const result = propagateCopies(body, capturedNames);
        t = setBody(t, result.list);
        changed = changed || result.changed;
      }
      sub.clear();
      out.push(t);
      continue;
    }

    // Apply current substitutions to this statement.
    let t = substituteStmt(s, sub);

    // Kill substitutions where any variable in the source expression is
    // reassigned by this statement.
    const assigned = assignedNames(t);
    for (const [target, sourceExpr] of sub) {
      let kill = false;
      const check = (e) => {
        if (!e || typeof e !== 'object') return;
        if (Array.isArray(e)) { e.forEach(check); return; }
        if (e.k === 'name' && assigned.has(e.n)) kill = true;
        for (const v of Object.values(e)) if (v && typeof v === 'object') check(v);
      };
      check(sourceExpr);
      if (kill) {
        sub.delete(target);
        changed = true;
      }
    }

    // Check for a new pure copy declaration (name-to-name or name-to-expr).
    const copy = isPureCopyOrExpr(t, reads, writes);
    if (copy && !sub.has(copy.target)) {
      const { target, sourceExpr, isNameCopy } = copy;
      // Extract source names from the source expression for reassignment checks.
      const sourceNames = new Set();
      const collectNames = (e) => {
        if (!e || typeof e !== 'object') return;
        if (Array.isArray(e)) { e.forEach(collectNames); return; }
        if (e.k === 'name') sourceNames.add(e.n);
        for (const v of Object.values(e)) if (v && typeof v === 'object') collectNames(v);
      };
      collectNames(sourceExpr);

      // Only propagate if target is not captured.
      if (!capturedNames.has(target)) {
        // Conservative: if any source variable is reassigned after this
        // point (including inside nested control-flow bodies), the
        // substitution would be invalid. Keep the copy assignment.
        let sourceReassigned = false;
        for (const sn of sourceNames) {
          if (isReassignedAfter(sn, list, i + 1)) { sourceReassigned = true; break; }
        }
        if (!sourceReassigned) {
          sub.set(target, sourceExpr);
          changed = true;
          // Don't emit the copy declaration/assignment itself.
          continue;
        }
      }
    }

    out.push(t);
  }

  return { list: out, changed };
}

// Check whether `name` is assigned anywhere in `list` starting from `start`,
// including inside nested control-flow bodies.
function isReassignedAfter(name, list, start) {
  for (let k = start; k < list.length; k++) {
    const s = list[k];
    const assigned = assignedNames(s);
    if (assigned.has(name)) return true;
    // Recurse into nested bodies.
    const bodies = [];
    if (s.k === 'if') {
      for (const c of s.clauses) bodies.push(c.body);
      if (s.orelse) bodies.push(s.orelse);
    } else if (s.k === 'while' || s.k === 'repeat' || s.k === 'do' ||
               s.k === 'fornum' || s.k === 'forin' ||
               s.k === 'localfunc' || s.k === 'func') {
      bodies.push(s.body);
    }
    for (const b of bodies) {
      if (Array.isArray(b) && isReassignedAfter(name, b, 0)) return true;
    }
  }
  return false;
}

// Extract the body array from a control-flow statement, if any.
function extractBody(s) {
  if (s.k === 'if') {
    // For if, we process each clause body and orelse separately.
    return null; // handled inline below
  }
  if (s.k === 'while' || s.k === 'repeat' || s.k === 'do') return s.body;
  if (s.k === 'fornum' || s.k === 'forin') return s.body;
  return null;
}

function setBody(s, body) {
  if (s.k === 'while' || s.k === 'repeat' || s.k === 'do')
    return Object.assign({}, s, { body });
  if (s.k === 'fornum' || s.k === 'forin')
    return Object.assign({}, s, { body });
  return s;
}

// Dead store elimination: remove assignments to variables that are never read.
// Only removes assignments whose value is pure (no side effects).
// Also removes unread names from multi-name local declarations.
// Iterates to fixed point because removing one store may expose another.
function dropDeadStores(list, protectedNames = new Set()) {
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 10) {
    changed = false;
    rounds++;
    const { reads } = nameCensus(list);
    const out = [];
    for (const s of list) {
      let remove = false;
      if (s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name') {
        const n = s.targets[0].n;
        if (isLocalName(n) && !protectedNames.has(n) && !reads.get(n) &&
            (s.values || []).every(isPureExpr)) {
          remove = true;
          changed = true;
        }
      } else if (s.k === 'local' && !s.values) {
        // Empty local declaration: remove unread generated names.
        // If all names are unread, remove the entire statement.
        const unread = s.names.filter(n => isLocalName(n) && !protectedNames.has(n) && !reads.get(n));
        if (unread.length > 0) {
          changed = true;
          if (unread.length === s.names.length) {
            remove = true; // Remove entire statement
          } else {
            // Keep only the read/protected names
            out.push({ ...s, names: s.names.filter(n => !unread.includes(n)) });
            continue;
          }
        }
      }
      if (!remove) out.push(s);
    }
    list = out;
  }
  return list;
}

// Recurse into nested function bodies and control-flow bodies,
// applying data-flow optimization at each scope level.
function recurseIntoBodies(list, capturedNames) {
  return list.map((s) => {
    if (s.k === 'if') {
      return Object.assign({}, s, {
        clauses: s.clauses.map(c => Object.assign({}, c, {
          body: optimizeScope(c.body || [], capturedNames),
        })),
        orelse: s.orelse ? optimizeScope(s.orelse, capturedNames) : null,
      });
    }
    if (s.k === 'while' || s.k === 'repeat' || s.k === 'do') {
      return Object.assign({}, s, {
        body: optimizeScope(s.body || [], capturedNames),
      });
    }
    if (s.k === 'fornum' || s.k === 'forin') {
      return Object.assign({}, s, {
        body: optimizeScope(s.body || [], capturedNames),
      });
    }
    if (s.k === 'localfunc') {
      return Object.assign({}, s, {
        body: optimizeScope(s.body || [], capturedNames),
      });
    }
    if (s.k === 'func') {
      return Object.assign({}, s, {
        body: optimizeScope(s.body || [], capturedNames),
      });
    }
    return s;
  });
}

// Run data-flow optimization on a single scope (function body).
// Processes straight-line sequences between control-flow boundaries,
// then recurses into nested bodies.
function optimizeScope(statements, capturedNames = new Set()) {
  // First: dead store elimination
  let list = dropDeadStores(statements, capturedNames);

  // Then: iterative copy propagation until fixed point
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 10) {
    changed = false;
    rounds++;
    const result = propagateCopies(list, capturedNames);
    list = result.list;
    changed = changed || result.changed;
    // Run dead store elimination again after propagation (may expose new dead stores)
    const afterDSE = dropDeadStores(list, capturedNames);
    if (afterDSE.length !== list.length) changed = true;
    list = afterDSE;
  }

  // Recurse into nested bodies
  list = recurseIntoBodies(list, capturedNames);

  return list;
}

// Forward data-flow analysis: track which variables are proven to hold numbers.
// A variable is "numeric" when it is assigned a numeric literal, a copy of a
// numeric variable, or the result of an arithmetic operation on numeric values.
// The analysis iterates to a fixed point and is conservative: it never claims
// a variable is numeric unless every assignment path proves it.
function analyzeNumericTypes(list) {
  const numeric = new Set();
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 20) {
    changed = false;
    rounds++;
    const next = new Set(numeric);
    // First pass: collect all assignments and their numeric-ness.
    for (const s of list) {
      if (s.k === 'local' || s.k === 'assign') {
        const targets = s.k === 'local' ? s.names : s.targets.filter(t => t.k === 'name').map(t => t.n);
        const values = s.values || [];
        for (let ti = 0; ti < targets.length; ti++) {
          const name = targets[ti];
          const value = values[ti];
          let isNum = false;
          if (value && isNumericLiteral(value)) isNum = true;
          else if (value && value.k === 'name' && numeric.has(value.n)) isNum = true;
          else if (value && value.k === 'call' && value.f.k === 'name' &&
              ARITH_HELPER_RE.test(value.f.n) && value.args.length === 2 &&
              isKnownNumeric(value.args[0], numeric) && isKnownNumeric(value.args[1], numeric)) isNum = true;
          else if (value && value.k === 'bin' &&
              ['+', '-', '*', '/', '//', '%', '^'].includes(value.op) &&
              isKnownNumeric(value.a, numeric) && isKnownNumeric(value.b, numeric)) isNum = true;
          if (isNum) {
            if (!numeric.has(name)) { next.add(name); changed = true; }
          } else if (numeric.has(name)) {
            // Reassigned with non-numeric value: remove from numeric set.
            next.delete(name);
            changed = true;
          }
        }
      }
    }
    // For loop variables are numeric when bounds are numeric.
    for (const s of list) {
      if (s.k === 'fornum') {
        const startNum = isKnownNumeric(s.start, numeric);
        const limitNum = isKnownNumeric(s.limit, numeric);
        const stepNum = !s.step || isKnownNumeric(s.step, numeric);
        if (startNum && limitNum && stepNum && !numeric.has(s.var)) {
          next.add(s.var);
          changed = true;
        }
      }
    }
    numeric.clear();
    for (const n of next) numeric.add(n);
  }
  return numeric;
}

module.exports = {
  isLocalName,
  isPureExpr,
  isNumericLiteral,
  isKnownNumeric,
  isArithmeticHelperCall,
  helperToOp,
  analyzeNumericTypes,
  dropDeadStores,
  propagateCopies,
  substituteStmt,
  optimizeScope,
};
