'use strict';

// Conservative transformations over Clyde's own structured AST. This is not
// a general Luau source parser: do not apply it to unknown or partial syntax.
const { E, isIdent } = require('./luaemit.js');
const { renameAll, nameCensus, mentions } = require('./resugar.js');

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


function improve(statements) { return renameLocals(reconstructIterators(optimizeBlocks(statements))); }
module.exports = { optimizeBlocks, renameLocals, improve, reconstructIterators };
