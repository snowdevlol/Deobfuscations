'use strict';
// Fold one-use generated locals into the *next* statement only when their
// use is the first evaluation in that statement. This preserves eager reads,
// errors and side-effect order, unlike general expression propagation.
const {nameCensus} = require('./resugar');

function compactTemporaries(statements, captured = new Set()) {
  const {reads, writes} = nameCensus(statements);
  const declarations = new Map();
  let hasRaw = false;
  function bind(n) { declarations.set(n, (declarations.get(n) || 0) + 1); }
  function scan(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(scan); return; }
    if (node.k === 'raw') hasRaw = true;
    if (node.k === 'local') (node.names || []).forEach(bind);
    if (node.k === 'localfunc') bind(node.name);
    if (node.k === 'fornum') bind(node.var);
    if (node.k === 'forin') (node.vars || []).forEach(bind);
    if (node.k === 'localfunc' || node.k === 'func') (node.params || []).forEach(bind);
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  }
  scan(statements);
  if (hasRaw) return statements;
  // Calls/varargs assigned to one local are single-valued, even when used in
  // the last return/argument position. Preserve that truncation explicitly.
  function single(e) { return ['call','method','vararg'].includes(e.k) ? {k:'paren',e} : e; }
  function replaceFirst(e, name, replacement, forceSingle) {
    if (!e || typeof e !== 'object') return null;
    if (e.k === 'name') return e.n === name ? (forceSingle ? single(replacement) : replacement) : null;
    let key;
    if (e.k === 'paren') key = 'e';
    else if (e.k === 'un') key = 'a';
    else if (e.k === 'bin') key = 'a';
    else if (e.k === 'index' || e.k === 'method') key = 'o';
    else if (e.k === 'call') key = 'f';
    else return null;
    const child = replaceFirst(e[key], name, replacement, false);
    return child ? {...e, [key]:child} : null;
  }
  function combine(next, name, value) {
    let e, field;
    if (next.k === 'local' && next.values?.length === 1) { field='values'; e=next.values[0]; }
    else if (next.k === 'assign' && next.targets?.length === 1 && next.targets[0].k === 'name' && next.values?.length === 1) { field='values'; e=next.values[0]; }
    else if (next.k === 'return' && next.values?.length) { field='values'; e=next.values[0]; }
    else if (next.k === 'callstat') { field='call'; e=next.call; }
    else if (next.k === 'if' && next.clauses?.length) { field='cond'; e=next.clauses[0].cond; }
    else return null;
    const forceSingle = (next.k === 'return' && next.values.length === 1) ||
      (next.k === 'local' && next.names.length > 1);
    const updated = replaceFirst(e, name, value, forceSingle);
    if (!updated) return null;
    if (field === 'values') return {...next, values:[updated,...next.values.slice(1)]};
    if (field === 'call') return {...next, call:updated};
    return {...next, clauses:[{...next.clauses[0],cond:updated},...next.clauses.slice(1)]};
  }
  function walk(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) {
      let arr=node.map(walk), out=[];
      const visibleLocals = new Set();
      for (let i=0;i<arr.length;i++) {
        const s=arr[i];
        // A multi-result call followed immediately by copies into existing
        // locals is a simultaneous assignment. All RHS values are snapshots:
        // no user code runs between the original local writes. Never rewrite
        // globals, captured temporary cells, duplicate targets, other reads or
        // non-adjacent writes. Restrict target declarations to this same block.
        if (s?.k === 'local' && s.names?.length > 1 && s.values?.length === 1 &&
            ['call', 'method'].includes(s.values[0].k) && s.names.every(n =>
              /^t\d+$/.test(n) && !captured.has(n) && declarations.get(n) === 1 &&
              writes.get(n) === 1 && reads.get(n) === 1)) {
          const targets = new Map(), targetNames = new Set(), sourceNames = new Set(s.names);
          let valid = true;
          for (let j = 1; j <= s.names.length; j++) {
            const copy = arr[i+j], target = copy?.targets?.[0], value = copy?.values?.[0];
            if (copy?.k !== 'assign' || copy.targets.length !== 1 || target?.k !== 'name' ||
                copy.values?.length !== 1 || value?.k !== 'name' || !sourceNames.has(value.n) ||
                !/^v\d+$/.test(target.n) || !visibleLocals.has(target.n) ||
                declarations.get(target.n) !== 1 || targets.has(value.n) ||
                targetNames.has(target.n)) { valid = false; break; }
            targets.set(value.n, target.n);
            targetNames.add(target.n);
          }
          if (valid && targets.size === s.names.length) {
            out.push({ k:'assign', targets:s.names.map(n => ({k:'name',n:targets.get(n)})), values:s.values });
            i += s.names.length;
            continue;
          }
        }
        if (s?.k === 'local') for (const n of s.names) visibleLocals.add(n);
        else if (s?.k === 'localfunc') visibleLocals.add(s.name);
        const n=s?.k==='local' && s.names?.length===1 && s.values?.length===1 && s.names[0];
        if (!n || !/^t\d+$/.test(n) || captured.has(n) || declarations.get(n)!==1 || writes.get(n)!==1) { out.push(s); continue; }
        // An unused call result can be discarded without discarding the call.
        if (!reads.get(n) && ['call','method'].includes(s.values[0].k)) { out.push({k:'callstat',call:s.values[0]}); continue; }
        if (reads.get(n)!==1 || !arr[i+1] || s.values[0].k === 'table' || s.values[0].k === 'func' || nameCensus([{k:'return',values:s.values}]).reads.has(n)) { out.push(s); continue; }
        const merged=combine(arr[i+1],n,s.values[0]);
        if (!merged) { out.push(s); continue; }
        arr[i+1]=merged;
      }
      return out;
    }
    const out={...node};
    for (const [k,v] of Object.entries(node)) if (v && typeof v === 'object') out[k]=walk(v);
    return out;
  }
  return walk(statements);
}
module.exports={compactTemporaries};
