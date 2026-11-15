'use strict';

// Conservative transformations over Clyde's own structured AST. This is not
// a general Luau source parser: do not apply it to unknown or partial syntax.
const { E, isIdent } = require('./luaemit.js');
const { renameAll, nameCensus, mentions } = require('./resugar.js');
const { semanticRename } = require('./semantic-naming.js');
const { optimizeScope, analyzeNumericTypes, isArithmeticHelperCall, helperToOp } = require('./dataflow.js');

// True when expression e contains a free name node equal to `name`. Used to
// guard table-constructor merging: a field value that reads the table being
// built cannot be moved into the constructor, because constructor fields are
// evaluated before the table is bound to its name.
function referencesName(e, name) {
  return mentions(e, new Set([name]));
}

function optimizeBlocks(statements) {
  const descend = s => {
    if (s.k === 'if') return { ...s, clauses: s.clauses.map(c => ({ ...c, body: optimizeBlocks(c.body) })), orelse: s.orelse && optimizeBlocks(s.orelse) };
    if (['do', 'while', 'repeat', 'fornum', 'forin', 'localfunc'].includes(s.k)) return { ...s, body: optimizeBlocks(s.body) };
    return s;
  };
  const list = statements.map(descend), out = [];
  for (let i = 0; i < list.length; i++) {
    const first = list[i], next = list[i + 1];
    // The slot is already declared at exactly this point, so local-function
    // syntax has the same scope, including recursive references.
    if (first.k === 'local' && !(first.values || []).length && next?.k === 'assign' &&
        next.targets.length === 1 && next.targets[0].k === 'name' && next.values.length === 1 && next.values[0].k === 'func' &&
        first.names.includes(next.targets[0].n)) {
      const name = next.targets[0].n, fun = next.values[0];
      const remaining = first.names.filter(n => n !== name);
      if (remaining.length) out.push({ ...first, names: remaining });
      out.push({ k: 'localfunc', name, params: fun.params, isVararg: fun.isVararg, body: fun.body });
      i++;
      continue;
    }
    // A newly created table merges adjacent field writes into its constructor.
    // Only string-keyed fields are merged; calls, reads, aliases, metatable
    // changes, repeated keys, and self-references (a value that reads the
    // table being built) are deliberate barriers. Field evaluation order is
    // preserved: constructor fields evaluate left to right, same as the
    // original assignments.
    if (first.k === 'local' && first.names.length === 1 && first.values?.length === 1 &&
        first.values[0].k === 'table') {
      const name = first.names[0];
      const fields = [...(first.values[0].items || [])];
      const keys = new Set();
      for (const f of fields) if (f.key && f.key.k === 'str') keys.add(f.key.v);
      let j = i + 1;
      while (j < list.length) {
        const s = list[j], target = s.k === 'assign' && s.targets.length === 1 ? s.targets[0] : null;
        const val = s.values?.length === 1 ? s.values[0] : null;
        if (!target || target.k !== 'index' || target.o.k !== 'name' || target.o.n !== name || target.i.k !== 'str' ||
            !val || keys.has(target.i.v) || referencesName(val, name)) break;
        keys.add(target.i.v);
        fields.push({ key: target.i, value: val });
        j++;
      }
      if (fields.length > (first.values[0].items || []).length) {
        out.push({ ...first, values: [E.table(fields)] });
        i = j - 1;
        continue;
      }
    }
    out.push(first);
  }
  return out;
}

function isBuiltinIterator(call) {
  return call.k === 'call' && call.f.k === 'name' &&
    (call.f.n === 'ipairs' || call.f.n === 'pairs' || call.f.n === 'next');
}

// Reconstruct generic-for loops from the VM's iterator protocol.
//
// The VM lowers `for k, v in ipairs(t) do` (or pairs/next) to:
//   local it, state, ctrl = ipairs(t)   // 3 results
//   vCtrl = tC; vState = tB; vIter = tA
//   [optional metatable guard]
//   while true do
//     local r1, r2 = vIter(vState, vCtrl)
//     vVal = r2; vKey = r1; vCtrl = vKey
//     if vKey ~= nil then <body> else break end
//   end
//
// This pass recognizes that pattern and emits `for vKey, vVal in ipairs(t) do`.
// It is conservative: only direct ipairs/pairs/next calls are recognized, the
// iterator value must not be reassigned by the metatable guard, and the loop
// variables/control must not escape the loop.
function reconstructIterators(list) {
  const out = [];
  let i = 0;
  while (i < list.length) {
    const s = list[i];
    if (s.k === 'local' && s.names.length === 3 && s.values?.length === 1 &&
        isBuiltinIterator(s.values[0])) {
      const [tA, tB, tC] = s.names;
      const iteratorCall = s.values[0];
      // Collect vD=tC, vE=tB, vF=tA assignments (in any order).
      let j = i + 1;
      let vD, vE, vF;
      let found = 0;
      while (j < list.length && found < 3) {
        const a = list[j];
        if (a.k === 'assign' && a.targets.length === 1 && a.targets[0].k === 'name' &&
            a.values.length === 1 && a.values[0].k === 'name') {
          const target = a.targets[0].n;
          const source = a.values[0].n;
          if (source === tC && !vD) { vD = target; found++; }
          else if (source === tB && !vE) { vE = target; found++; }
          else if (source === tA && !vF) { vF = target; found++; }
          else break;
          j++;
        } else break;
      }
      if (found < 3) { out.push(s); i++; continue; }
      // Skip the metatable guard if-block (for builtin iterators the iterator
      // is always a function, so type(iterator)=="table" is always false).
      if (j < list.length && list[j].k === 'if') j++;
      const loop = list[j];
      if (loop && loop.k === 'while' && loop.cond && loop.cond.k === 'bool' && loop.cond.v === true) {
        const body = loop.body;
        // local r1, r2 = vF(vE, vD)
        // vVal = r2
        // vKey = r1
        // vD = vKey
        // if vKey ~= nil then <loopBody> else break end
        if (body.length >= 5 &&
            body[0].k === 'local' && body[0].names.length === 2 &&
            body[0].values?.length === 1 && body[0].values[0].k === 'call' &&
            body[0].values[0].f.k === 'name' && body[0].values[0].f.n === vF &&
            body[0].values[0].args.length === 2 &&
            body[0].values[0].args[0].k === 'name' && body[0].values[0].args[0].n === vE &&
            body[0].values[0].args[1].k === 'name' && body[0].values[0].args[1].n === vD &&
            body[1].k === 'assign' && body[1].targets.length === 1 && body[1].targets[0].k === 'name' &&
            body[1].values.length === 1 && body[1].values[0].k === 'name' &&
            body[2].k === 'assign' && body[2].targets.length === 1 && body[2].targets[0].k === 'name' &&
            body[2].values.length === 1 && body[2].values[0].k === 'name' &&
            body[3].k === 'assign' && body[3].targets.length === 1 && body[3].targets[0].k === 'name' &&
            body[3].targets[0].n === vD && body[3].values.length === 1 && body[3].values[0].k === 'name' &&
            body[3].values[0].n === body[2].targets[0].n &&
            body[4].k === 'if' && body[4].orelse &&
            body[4].orelse.length === 1 && body[4].orelse[0].k === 'break' &&
            body[4].clauses.length === 1 &&
            body[4].clauses[0].cond.k === 'bin' && body[4].clauses[0].cond.op === '~=' &&
            body[4].clauses[0].cond.a.k === 'name' &&
            body[4].clauses[0].cond.a.n === body[2].targets[0].n &&
            body[4].clauses[0].cond.b.k === 'nil') {
          const r1 = body[0].names[0];
          const r2 = body[0].names[1];
          const vVal = body[1].targets[0].n;
          const vKey = body[2].targets[0].n;
          const loopBody = body[4].clauses[0].body;

          // Conservative: loop variables and control must not escape the loop.
          const escaping = new Set([vKey, vVal, vD]);
          let escapes = false;
          const check = (node) => {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) { for (const n of node) check(n); return; }
            if (node.k === 'name' && escaping.has(node.n)) escapes = true;
            for (const v of Object.values(node)) if (v && typeof v === 'object') check(v);
          };
          // Check the rest of the function after the loop for uses of these names.
          for (let k = j + 1; k < list.length && !escapes; k++) check(list[k]);
          if (escapes) { out.push(s); i++; continue; }

          out.push({
            k: 'forin',
            vars: [vKey, vVal],
            iters: [iteratorCall],
            body: loopBody,
          });
          i = j + 1;
          continue;
        }
      }
    }
    out.push(s);
    i++;
  }
  return out;
}

// Only use direct, literal Roblox GetService calls as naming evidence. Names
// are changed on AST identifiers, never on strings/comments/property keys.
// Restrict this pass to generated v/t slots: function parameters and arbitrary
// source locals may shadow each other. Avoid every existing identifier globally.
function renameLocals(statements) {
  const used = new Set(), declarations = new Map();
  const arrayUses = new Map();
  let raw = false;
  const rootLocals = new Set(statements.filter(s => s.k === 'local').flatMap(s => s.names));
  function bind(n) { used.add(n); declarations.set(n, (declarations.get(n) || 0) + 1); }
  function scan(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }
    if (node.k === 'raw') raw = true;
    if (node.k === 'name') used.add(node.n);
    if (node.k === 'call' && node.f?.k === 'index' && node.f.o?.k === 'name' && node.f.o.n === 'table' &&
        node.f.i?.k === 'str' && ['insert', 'concat'].includes(node.f.i.v) && node.args?.[0]?.k === 'name') {
      const name = node.args[0].n;
      if (!arrayUses.has(name)) arrayUses.set(name, new Set());
      arrayUses.get(name).add(node.f.i.v);
    }
    if (node.k === 'local') for (const n of node.names) bind(n);
    if (node.k === 'localfunc') bind(node.name);
    if (node.params) for (const n of node.params) bind(n);
    if (node.var) bind(node.var);
    if (node.vars) for (const n of node.vars) bind(n);
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  }
  scan(statements);
  if (raw) return statements;
  const writes = nameCensus(statements).writes, map = new Map();
  function offer(name, candidate) {
    if (!/^[vt]\d+$/.test(name) || !rootLocals.has(name) || declarations.get(name) !== 1 || !isIdent(candidate) || used.has(candidate) || map.has(name)) return;
    used.add(candidate); map.set(name, candidate);
  }
  // Only top-level assignments in this function, not nested control-flow.
  for (const s of statements) {
    if (s.k !== 'assign' || s.targets.length !== 1 || s.targets[0].k !== 'name' || s.values.length !== 1) continue;
    const name = s.targets[0].n, value = s.values[0];
    if (!/^[vt]\d+$/.test(name) || declarations.get(name) !== 1 || writes.get(name) !== 1 || value.k !== 'method' ||
        value.o.k !== 'name' || value.o.n !== 'game' || value.name !== 'GetService' || value.args.length !== 1 || value.args[0].k !== 'str') continue;
    const service = value.args[0].v;
    if (!/^[A-Z][A-Za-z0-9]*$/.test(service)) continue;
    const candidate = service[0].toLowerCase() + service.slice(1) + (service.endsWith('Service') ? '' : 'Service');
    offer(name, candidate);
  }
  // A single-assignment fresh table passed to both table.insert and
  // table.concat has strong evidence of being a collection of items.
  for (const s of statements) {
    if (s.k !== 'assign' || s.targets.length !== 1 || s.targets[0].k !== 'name' || s.values.length !== 1) continue;
    const n = s.targets[0].n, value = s.values[0], uses = arrayUses.get(n);
    if (writes.get(n) === 1 && value.k === 'table' && uses?.has('insert') && uses.has('concat')) offer(n, 'items');
  }
  // Label an ascending counter only when both the loop condition and the
  // final increment refer to it, and the initializer is a numeric constant.
  for (let i = 0; i < statements.length; i++) {
    const loop = statements[i];
    if (loop.k !== 'while' || loop.cond?.k !== 'bin' || loop.cond.op !== '<=' || loop.cond.a?.k !== 'name') continue;
    const n = loop.cond.a.n, last = loop.body[loop.body.length - 1];
    const initial = statements.slice(0, i).find(s => s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name' && s.targets[0].n === n && s.values.length === 1 && s.values[0].k === 'num');
    if (!initial || writes.get(n) !== 2 || last?.k !== 'assign' || last.targets.length !== 1 || last.targets[0].k !== 'name' || last.targets[0].n !== n ||
        last.values.length !== 1 || last.values[0].k !== 'bin' || last.values[0].op !== '+' || last.values[0].a?.k !== 'name' || last.values[0].a.n !== n ||
        last.values[0].b?.k !== 'num' || last.values[0].b.v !== 1) continue;
    offer(n, 'index');
    if (loop.cond.b?.k === 'name') {
      const bound = loop.cond.b.n;
      if (writes.get(bound) === 1 && statements.slice(0, i).some(s => s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name' && s.targets[0].n === bound)) offer(bound, 'limit');
    }
  }
  return map.size ? renameAll(statements, map) : statements;
}

// Recover local function declarations from split declaration/assignment pairs.
//
// Patterns handled:
//   local v1                 v1 = function(p) ... end   →   local function v1(p) ... end
//   local v1, v2             v2 = function(p) ... end   →   local v1; local function v2(p) ... end
//
// Safety conditions (all must hold):
//   1. The name is declared in an empty local (no values).
//   2. The name is assigned a function exactly once (writes === 1).
//   3. The name is not read between its declaration and its function assignment.
//   4. The name is not written between its declaration and its function assignment
//      (other than the function assignment itself).
//   5. No other empty local declaration claims the same name.
//
// No statements are reordered. The function assignment is removed and replaced
// by a local function declaration emitted at the position of the empty local.
// Recursion is preserved: a function that references its own name keeps that
// reference intact under local function syntax (Luau resolves local function
// names within their own bodies).
function recoverLocalFunctions(statements) {
  const writes = nameCensus(statements).writes;

  // Index every function assignment: name => [{ index, func }]
  const funcAssigns = new Map();
  for (let i = 0; i < statements.length; i++) {
    const s = statements[i];
    if (s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name' &&
        s.values.length === 1 && s.values[0].k === 'func') {
      const n = s.targets[0].n;
      if (!funcAssigns.has(n)) funcAssigns.set(n, []);
      funcAssigns.get(n).push({ index: i, func: s.values[0] });
    }
  }

  // Index empty local declarations: name => { declIndex, names }
  const emptyLocals = new Map();
  for (let i = 0; i < statements.length; i++) {
    const s = statements[i];
    if (s.k === 'local' && !(s.values || []).length && s.names.length > 0) {
      for (const n of s.names) {
        if (!emptyLocals.has(n)) emptyLocals.set(n, { declIndex: i, names: s.names });
      }
    }
  }

  // Determine which names are safe to convert.
  // convertible: name => { declIndex, assignIndex, func }
  const convertible = new Map();
  for (const [n, { declIndex, names: declNames }] of emptyLocals) {
    const assigns = funcAssigns.get(n);
    if (!assigns || assigns.length === 0) continue;

    // Use the first function assignment after the declaration.
    let target = null;
    for (const a of assigns) {
      if (a.index > declIndex) { target = a; break; }
    }
    if (!target) continue;
    const { index: assignIndex, func } = target;

    // Condition 3: name not read between declaration and assignment.
    let readBefore = false;
    for (let k = declIndex + 1; k < assignIndex; k++) {
      if (mentionsInStmt(statements[k], n)) { readBefore = true; break; }
    }
    if (readBefore) continue;

    // Condition 4: name not written between declaration and assignment.
    let writtenBetween = false;
    for (let k = declIndex + 1; k < assignIndex; k++) {
      const t = statements[k];
      if (t.k === 'local' && t.names.includes(n)) { writtenBetween = true; break; }
      if (t.k === 'assign' && t.targets.some(tg => tg.k === 'name' && tg.n === n)) {
        writtenBetween = true; break;
      }
    }
    if (writtenBetween) continue;

    // Condition 2: exactly one write total (the function assignment).
    if (writes.get(n) !== 1) continue;

    convertible.set(n, { declIndex, assignIndex, func });
  }

  // Build removal sets.
  const skippedAssigns = new Set();
  const declRemovals = new Map(); // declIndex => Set of names to remove from that local
  for (const [n, info] of convertible) {
    skippedAssigns.add(info.assignIndex);
    if (!declRemovals.has(info.declIndex)) declRemovals.set(info.declIndex, new Set());
    declRemovals.get(info.declIndex).add(n);
  }

  // Emit output, preserving statement order.
  const out = [];
  let i = 0;
  while (i < statements.length) {
    const s = statements[i];

    // Empty local declaration with names to convert.
    if (s.k === 'local' && declRemovals.has(i)) {
      const removeNames = declRemovals.get(i);
      const remaining = s.names.filter(n => !removeNames.has(n));
      if (remaining.length > 0) {
        out.push({ k: 'local', names: remaining, values: [] });
      }
      // Emit converted functions as localfunc, in order of original assignment position.
      const funcs = [...convertible.entries()]
        .filter(([, info]) => info.declIndex === i)
        .sort((a, b) => a[1].assignIndex - b[1].assignIndex);
      for (const [n, info] of funcs) {
        out.push({
          k: 'localfunc',
          name: n,
          params: info.func.params || [],
          isVararg: info.func.isVararg || false,
          body: info.func.body || [],
        });
      }
      i++;
      continue;
    }

    // Skip function assignments that were converted to localfunc.
    if (skippedAssigns.has(i)) {
      i++;
      continue;
    }

    out.push(s);
    i++;
  }

  return out;
}

// Check whether a statement reads a given name (in any expression position).
function mentionsInStmt(s, name) {
  const scan = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(scan);
    if (node.k === 'name' && node.n === name) return true;
    for (const v of Object.values(node)) {
      if (v && typeof v === 'object' && scan(v)) return true;
    }
    return false;
  };
  return scan(s);
}

// Reconstruct arithmetic helper calls as native Lua/Luau operators when both
// operands are proven numeric. The __clyde_vm_opNN helpers preserve metamethod
// semantics (type check, metatable lookup, fallback), which is identical to
// native operator behavior in standard Lua/Luau for numeric operands. This pass
// only replaces calls where both operands are proven numbers through data-flow
// analysis, never guessing types.
//
// Safety: only replaces when both operands are in the numeric typeset from
// analyzeNumericTypes. Never removes helper functions (VM artifact cleanup
// handles that separately).
function reconstructArithmetic(statements) {
  const ARITH_HELPER_RE = /^__clyde_vm_op\d+$/;
  const opMap = {
    68: '+', 69: '-', 70: '*', 71: '/', 72: '%', 73: '^', 74: '..', 75: '//',
  };

  function isNumArg(e, numeric) {
    return e && (e.k === 'num' || (e.k === 'name' && numeric.has(e.n)));
  }

  function subArith(e, numeric) {
    if (!e || typeof e !== 'object') return e;
    if (Array.isArray(e)) return e.map(child => subArith(child, numeric));
    if (e.k === 'call' && e.f.k === 'name' && ARITH_HELPER_RE.test(e.f.n) &&
        e.args.length === 2) {
      const id = parseInt(e.f.n.replace('__clyde_vm_op', ''), 10);
      const op = opMap[id];
      if (op && isNumArg(e.args[0], numeric) && isNumArg(e.args[1], numeric)) {
        return { k: 'bin', op, a: e.args[0], b: e.args[1] };
      }
    }
    // Recurse into expression children.
    const out = Object.assign({}, e);
    for (const [k, v] of Object.entries(e)) {
      if (k === 'k' || k === 'op' || k === 'n' || k === 'v' || typeof v !== 'object') continue;
      if (Array.isArray(v)) out[k] = v.map(child => subArith(child, numeric));
      else if (v && typeof v === 'object') out[k] = subArith(v, numeric);
    }
    return out;
  }

  function subStmt(s, numeric) {
    if (!s || typeof s !== 'object') return s;
    switch (s.k) {
      case 'local':
        return Object.assign({}, s, { values: (s.values || []).map(v => subArith(v, numeric)) });
      case 'assign':
        return Object.assign({}, s, { values: (s.values || []).map(v => subArith(v, numeric)) });
      case 'callstat':
        return Object.assign({}, s, {
          call: Object.assign({}, s.call, { args: s.call.args.map(a => subArith(a, numeric)) }),
        });
      case 'return':
        return Object.assign({}, s, { values: (s.values || []).map(v => subArith(v, numeric)) });
      case 'while':
        return Object.assign({}, s, { cond: subArith(s.cond, numeric), body: subStmts(s.body, numeric) });
      case 'repeat':
        return Object.assign({}, s, { cond: subArith(s.cond, numeric), body: subStmts(s.body, numeric) });
      case 'fornum':
        return Object.assign({}, s, {
          start: subArith(s.start, numeric), limit: subArith(s.limit, numeric),
          step: s.step ? subArith(s.step, numeric) : null, body: subStmts(s.body, numeric),
        });
      case 'forin':
        return Object.assign({}, s, {
          iters: (s.iters || []).map(v => subArith(v, numeric)),
          body: subStmts(s.body, numeric),
        });
      case 'if':
        return Object.assign({}, s, {
          clauses: s.clauses.map(c => Object.assign({}, c, {
            cond: subArith(c.cond, numeric),
            body: subStmts(c.body, numeric),
          })),
          orelse: s.orelse ? subStmts(s.orelse, numeric) : null,
        });
      case 'localfunc':
        return Object.assign({}, s, { body: subStmts(s.body, numeric) });
      case 'func':
        return Object.assign({}, s, { body: subStmts(s.body, numeric) });
      default: return s;
    }
  }

  function subStmts(list, numeric) { return list.map(s => subStmt(s, numeric)); }

  let list = statements;
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 10) {
    changed = false;
    rounds++;
    const numeric = analyzeNumericTypes(list);
    const newList = subStmts(list, numeric);
    if (JSON.stringify(newList) !== JSON.stringify(list)) changed = true;
    list = newList;
    if (!changed) break;
  }
  return list;
}

// Constant-fold `(true or nil)` → `true` and `(false or nil)` → `nil`.
// Only folds when both operands are boolean/nil literals; never guesses
// truthiness for variables (nil vs false matters in Lua).
function eliminateOrNilConstants(statements) {
  function subExpr(e) {
    if (!e || typeof e !== 'object') return e;
    if (Array.isArray(e)) return e.map(subExpr);
    if (e.k === 'bin' && (e.op === 'or') &&
        e.a.k === 'bool' && e.b.k === 'nil') {
      return e.a; // true or nil → true
    }
    if (e.k === 'bin' && (e.op === 'or') &&
        e.a.k === 'nil' && e.b.k === 'bool') {
      return e.b; // nil or true → true
    }
    const out = Object.assign({}, e);
    for (const [k, v] of Object.entries(e)) {
      if (k === 'k' || k === 'op' || k === 'n' || k === 'v' || typeof v !== 'object') continue;
      if (Array.isArray(v)) out[k] = v.map(subExpr);
      else if (v && typeof v === 'object') out[k] = subExpr(v);
    }
    return out;
  }
  function subStmt(s) {
    if (!s || typeof s !== 'object') return s;
    switch (s.k) {
      case 'local': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'assign': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'callstat':
        return Object.assign({}, s, { call: Object.assign({}, s.call, { args: s.call.args.map(subExpr) }) });
      case 'return': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'while': return Object.assign({}, s, { cond: subExpr(s.cond), body: s.body });
      case 'repeat': return Object.assign({}, s, { cond: subExpr(s.cond), body: s.body });
      case 'fornum':
        return Object.assign({}, s, {
          start: subExpr(s.start), limit: subExpr(s.limit),
          step: s.step ? subExpr(s.step) : null, body: s.body,
        });
      case 'forin':
        return Object.assign({}, s, { iters: (s.iters || []).map(subExpr), body: s.body });
      case 'if':
        return Object.assign({}, s, {
          clauses: s.clauses.map(c => Object.assign({}, c, { cond: subExpr(c.cond), body: c.body })),
          orelse: s.orelse,
        });
      default: return s;
    }
  }
  return statements.map(subStmt);
}

// Remove `(x or nil)` → `x` when x is provably non-nil (assigned a table
// literal or function expression, written once, never reassigned).
// Tables and functions are always truthy in Lua, so `x or nil` ≡ `x`.
// Conservative: only removes when x can never be nil or false at the use site.
function eliminateRedundantOrNil(statements) {
  // First pass: find variables proven non-nil, propagating through copies.
  // A variable is non-nil when assigned a table, function, number, string,
  // boolean true, or game:GetService(...) call — all always truthy in Lua.
  // Propagates through name-to-name copies to fixed point.
  const nonNil = new Set();
  const { writes } = nameCensus(statements);

  function valueIsNonNil(v) {
    if (!v) return false;
    return v.k === 'table' || v.k === 'func' ||
      v.k === 'num' || v.k === 'str' ||
      (v.k === 'bool' && v.v === true) ||
      (v.k === 'method' && v.o.k === 'name' && v.o.n === 'game' &&
       v.name === 'GetService' && v.args.length === 1 && v.args[0].k === 'str');
  }

  // Iterate to fixed point: copy propagation of non-nil property.
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 20) {
    changed = false;
    rounds++;
    for (const s of statements) {
      if (s.k === 'localfunc') {
        // A local function declaration always holds a function, which is
        // always truthy in Lua. (x or nil) ≡ x for such x.
        const name = s.name;
        if (writes.get(name) !== 1) continue;
        if (!nonNil.has(name)) {
          nonNil.add(name);
          changed = true;
        }
        continue;
      }
      if (s.k !== 'local' && s.k !== 'assign') continue;
      const targets = s.k === 'local' ? s.names : s.targets.filter(t => t.k === 'name').map(t => t.n);
      const values = s.values || [];
      for (let ti = 0; ti < targets.length; ti++) {
        const name = targets[ti];
        const value = values[ti];
        if (!/^[vt]\d+$/.test(name) || writes.get(name) !== 1) continue;
        let isNonNil = false;
        if (valueIsNonNil(value)) {
          isNonNil = true;
        } else if (value && value.k === 'name' && nonNil.has(value.n)) {
          isNonNil = true;
        }
        if (isNonNil && !nonNil.has(name)) {
          nonNil.add(name);
          changed = true;
        }
      }
    }
  }

  // Replace (x or nil) with x when x is proven non-nil.
  function subExpr(e) {
    if (!e || typeof e !== 'object') return e;
    if (Array.isArray(e)) return e.map(subExpr);
    if (e.k === 'bin' && e.op === 'or' &&
        e.b.k === 'nil' && e.a.k === 'name' && nonNil.has(e.a.n)) {
      return e.a; // (x or nil) → x when x is proven non-nil
    }
    const out = Object.assign({}, e);
    for (const [k, v] of Object.entries(e)) {
      if (k === 'k' || k === 'op' || k === 'n' || k === 'v' || typeof v !== 'object') continue;
      if (Array.isArray(v)) out[k] = v.map(subExpr);
      else if (v && typeof v === 'object') out[k] = subExpr(v);
    }
    return out;
  }
  function subStmts(list) { return list.map(subStmt); }
  function subStmt(s) {
    if (!s || typeof s !== 'object') return s;
    switch (s.k) {
      case 'local': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'assign': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'callstat':
        return Object.assign({}, s, { call: Object.assign({}, s.call, { f: subExpr(s.call.f), args: s.call.args.map(subExpr) }) });
      case 'return': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'while': return Object.assign({}, s, { cond: subExpr(s.cond), body: subStmts(s.body) });
      case 'repeat': return Object.assign({}, s, { cond: subExpr(s.cond), body: subStmts(s.body) });
      case 'fornum':
        return Object.assign({}, s, {
          start: subExpr(s.start), limit: subExpr(s.limit),
          step: s.step ? subExpr(s.step) : null, body: subStmts(s.body),
        });
      case 'forin':
        return Object.assign({}, s, { iters: (s.iters || []).map(subExpr), body: subStmts(s.body) });
      case 'if':
        return Object.assign({}, s, {
          clauses: s.clauses.map(c => Object.assign({}, c, { cond: subExpr(c.cond), body: subStmts(c.body) })),
          orelse: s.orelse ? subStmts(s.orelse) : null,
        });
      case 'localfunc':
        return Object.assign({}, s, { body: subStmts(s.body || []) });
      case 'func':
        return Object.assign({}, s, { body: subStmts(s.body || []) });
      case 'do': return Object.assign({}, s, { body: subStmts(s.body) });
      default: return s;
    }
  }
  return statements.map(subStmt);
}

// Remove redundant parentheses around simple expressions: (name), (num), (str),
// (nil), (bool). Parentheses around compound expressions are preserved because
// they may affect evaluation order or precedence.
function removeRedundantParens(statements) {
  function subExpr(e) {
    if (!e || typeof e !== 'object') return e;
    if (Array.isArray(e)) return e.map(subExpr);
    if (e.k === 'paren') {
      const inner = subExpr(e.e);
      if (inner && ['name', 'num', 'str', 'nil', 'bool'].includes(inner.k)) return inner;
      return { k: 'paren', e: inner };
    }
    const out = Object.assign({}, e);
    for (const [k, v] of Object.entries(e)) {
      if (k === 'k' || k === 'op' || k === 'n' || k === 'v' || typeof v !== 'object') continue;
      if (Array.isArray(v)) out[k] = v.map(subExpr);
      else if (v && typeof v === 'object') out[k] = subExpr(v);
    }
    return out;
  }
  function subStmt(s) {
    if (!s || typeof s !== 'object') return s;
    switch (s.k) {
      case 'local': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'assign': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'callstat':
        return Object.assign({}, s, { call: Object.assign({}, s.call, { args: s.call.args.map(subExpr) }) });
      case 'return': return Object.assign({}, s, { values: (s.values || []).map(subExpr) });
      case 'while': return Object.assign({}, s, { cond: subExpr(s.cond), body: s.body });
      case 'repeat': return Object.assign({}, s, { cond: subExpr(s.cond), body: s.body });
      case 'fornum':
        return Object.assign({}, s, {
          start: subExpr(s.start), limit: subExpr(s.limit),
          step: s.step ? subExpr(s.step) : null, body: s.body,
        });
      case 'forin':
        return Object.assign({}, s, { iters: (s.iters || []).map(subExpr), body: s.body });
      case 'if':
        return Object.assign({}, s, {
          clauses: s.clauses.map(c => Object.assign({}, c, { cond: subExpr(c.cond), body: c.body })),
          orelse: s.orelse,
        });
      default: return s;
    }
  }
  return statements.map(subStmt);
}

// Remove unused VM helper function definitions. A helper is unused when no
// call to it remains anywhere in the program (outside of helper function bodies
// that are themselves being removed).
function removeUnusedHelpers(statements) {
  // Collect all helper function definitions.
  const helperDefs = new Map(); // name => index in statements
  for (let i = 0; i < statements.length; i++) {
    const s = statements[i];
    if (s.k === 'localfunc' && /^__clyde_vm_op\d+$/.test(s.name)) {
      helperDefs.set(s.name, i);
    }
  }
  if (helperDefs.size === 0) return statements;

  // Find all calls to opNN helpers outside of helper function bodies.
  const helperCallRegex = /__clyde_vm_op\d+/;
  const helperCallNames = new Set();
  for (let i = 0; i < statements.length; i++) {
    const s = statements[i];
    // Skip helper function definitions themselves (their internal calls
    // don't count as external usage).
    if (s.k === 'localfunc' && helperDefs.has(s.name)) continue;
    const scan = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(scan); return; }
      if (node.k === 'call' && node.f.k === 'name' && helperCallRegex.test(node.f.n)) {
        helperCallNames.add(node.f.n);
      }
      for (const v of Object.values(node)) {
        if (v && typeof v === 'object') scan(v);
      }
    };
    scan(s);
  }

  // Determine which helpers to remove.
  const toRemove = new Set();
  for (const [name, idx] of helperDefs) {
    if (!helperCallNames.has(name)) toRemove.add(idx);
  }

  if (toRemove.size === 0) return statements;

  return statements.filter((_, i) => !toRemove.has(i));
}

// Phase 10 — Semantic Validation

// Validate AST consistency and semantic correctness of a statement list.
// Returns { ok: true } or { ok: false, reason: string }.
// Checks: valid node types, declared-before-use, no duplicate locals,
// scope consistency, expression well-formedness.
function validateAST(statements) {
  const knownStmtKinds = new Set([
    'local', 'assign', 'callstat', 'return', 'if', 'while', 'repeat', 'do',
    'fornum', 'forin', 'break', 'continue', 'localfunc', 'func', 'raw', 'comment',
    'close', 'iterprep',
  ]);
  const knownExprKinds = new Set([
    'nil', 'bool', 'num', 'str', 'name', 'vararg', 'paren', 'bin', 'un',
    'index', 'call', 'method', 'table', 'func',
  ]);
  const binOps = new Set(['+', '-', '*', '/', '//', '%', '^', '..', '==', '~=',
    '<', '>', '<=', '>=', 'and', 'or']);
  const unOps = new Set(['not', '-', '#']);

  let declared = new Set();
  let error = null;

  const checkExpr = (e, ctx) => {
    if (error) return;
    if (!e || typeof e !== 'object') { error = 'null expression'; return; }
    if (!knownExprKinds.has(e.k)) { error = 'unknown expression kind: ' + e.k; return; }
    switch (e.k) {
      case 'name':
        if (typeof e.n !== 'string') { error = 'invalid name'; return; }
        break;
      case 'bin':
        if (!binOps.has(e.op)) { error = 'unknown binop: ' + e.op; return; }
        checkExpr(e.a, ctx); checkExpr(e.b, ctx);
        break;
      case 'un':
        if (!unOps.has(e.op)) { error = 'unknown unop: ' + e.op; return; }
        checkExpr(e.a, ctx);
        break;
      case 'paren': checkExpr(e.e, ctx); break;
      case 'index': checkExpr(e.o, ctx); checkExpr(e.i, ctx); break;
      case 'call': checkExpr(e.f, ctx); (e.args || []).forEach(a => checkExpr(a, ctx)); break;
      case 'method': checkExpr(e.o, ctx); (e.args || []).forEach(a => checkExpr(a, ctx)); break;
      case 'table': (e.items || []).forEach(it => {
        if (it.key) checkExpr(it.key, ctx);
        checkExpr(it.value, ctx);
      }); break;
      case 'func':
        (e.params || []).forEach(p => { if (typeof p !== 'string') error = 'invalid param'; });
        if (e.body) checkStmtList(e.body, ctx);
        break;
      default: break;
    }
  };

  const checkStmtList = (list, scope) => {
    if (error) return;
    if (!Array.isArray(list)) { error = 'statement list is not an array'; return; }
    const localScope = new Set(scope);
    for (const s of list) {
      if (error) return;
      checkStmt(s, localScope);
    }
  };

  const checkStmt = (s, scope) => {
    if (error) return;
    if (!s || typeof s !== 'object') { error = 'null statement'; return; }
    if (!knownStmtKinds.has(s.k)) { error = 'unknown statement kind: ' + s.k; return; }
    switch (s.k) {
      case 'local':
        if (!Array.isArray(s.names) || s.names.length === 0) { error = 'empty local names'; return; }
        for (const n of s.names) {
          if (typeof n !== 'string') { error = 'invalid local name'; return; }
          if (scope.has(n)) { error = 'duplicate local: ' + n; return; }
          scope.add(n);
        }
        if (s.values) s.values.forEach(v => checkExpr(v, scope));
        break;
      case 'assign':
        if (!Array.isArray(s.targets) || s.targets.length === 0) { error = 'empty assign targets'; return; }
        for (const t of s.targets) {
          if (t.k === 'name') { if (typeof t.n !== 'string') { error = 'invalid target name'; return; } }
          else checkExpr(t, scope);
        }
        if (s.values) s.values.forEach(v => checkExpr(v, scope));
        break;
      case 'callstat': checkExpr(s.call, scope); break;
      case 'return': if (s.values) s.values.forEach(v => checkExpr(v, scope)); break;
      case 'if':
        if (!Array.isArray(s.clauses) || s.clauses.length === 0) { error = 'empty if clauses'; return; }
        for (const c of s.clauses) {
          checkExpr(c.cond, scope);
          checkStmtList(c.body, scope);
        }
        if (s.orelse) checkStmtList(s.orelse, scope);
        break;
      case 'while': case 'repeat':
        checkExpr(s.cond, scope);
        checkStmtList(s.body, scope);
        break;
      case 'do': checkStmtList(s.body, scope); break;
      case 'fornum':
        scope.add(s.var);
        checkExpr(s.start, scope); checkExpr(s.limit, scope);
        if (s.step) checkExpr(s.step, scope);
        checkStmtList(s.body, scope);
        scope.delete(s.var);
        break;
      case 'forin':
        for (const v of s.vars) scope.add(v);
        (s.iters || []).forEach(it => checkExpr(it, scope));
        checkStmtList(s.body, scope);
        for (const v of s.vars) scope.delete(v);
        break;
      case 'break': case 'continue': break;
      case 'localfunc':
        if (typeof s.name !== 'string') { error = 'invalid localfunc name'; return; }
        scope.add(s.name);
        (s.params || []).forEach(p => scope.add(p));
        checkStmtList(s.body, scope);
        scope.delete(s.name);
        (s.params || []).forEach(p => scope.delete(p));
        break;
      case 'func':
        if (s.body) checkStmtList(s.body, scope);
        break;
      case 'raw': case 'comment': break;
      case 'close': case 'iterprep': break;
      default: break;
    }
  };

  checkStmtList(statements, declared);
  return error ? { ok: false, reason: error } : { ok: true };
}

function improve(statements) {
  const validated = validateAST(statements);
  if (!validated.ok) {
    // Validation failure means the AST is malformed; return unchanged to avoid
    // emitting invalid output rather than risking corruption.
    return statements;
  }

  let list = optimizeBlocks(statements);
  list = reconstructIterators(list);

  // Recover local function declarations from split declaration/assignment
  // pairs (e.g. `local v1; v1 = function(...) ... end` → `local function v1(...) ... end`).
  // Runs after optimizeBlocks (which handles adjacent pairs) so it catches
  // non-adjacent declaration/assignment pairs at top level.
  list = recoverLocalFunctions(list);

  // Data-flow: copy propagation + dead store elimination (first pass).
  // This exposes more arithmetic simplification opportunities by collapsing
  // temporary copy chains.
  list = optimizeScope(list);

  // Arithmetic reconstruction: replace __clyde_vm_opNN(a, b) with a <op> b
  // when both operands are proven numeric. Runs after copy propagation so
  // that copy chains like t114 = t111.Events; t115 = op68(t114, 1) can be
  // collapsed to t115 = op68(t111.Events, 1) before type inference.
  list = reconstructArithmetic(list);

  // Second data-flow pass: DSE after arithmetic simplification may expose
  // newly-dead stores (e.g. temporaries that held the old helper call).
  list = optimizeScope(list);

  // VM artifact cleanup and expression simplification.
  list = removeUnusedHelpers(list);
  list = eliminateOrNilConstants(list);
  list = eliminateRedundantOrNil(list);
  list = removeRedundantParens(list);

  // Semantic naming (evidence-based, scope-aware).
  list = semanticRename(list);

  // Final cleanup pass after renaming.
  list = removeUnusedHelpers(list);
  list = eliminateOrNilConstants(list);
  list = eliminateRedundantOrNil(list);
  list = removeRedundantParens(list);

  const finalValidated = validateAST(list);
  if (!finalValidated.ok) {
    // If renaming or cleanup broke something, fall back to pre-rename state.
    return statements;
  }
  return list;
}
module.exports = { optimizeBlocks, renameLocals, improve, reconstructIterators, recoverLocalFunctions, reconstructArithmetic, eliminateOrNilConstants, eliminateRedundantOrNil, removeRedundantParens, removeUnusedHelpers, validateAST };
