'use strict';
// Read-only heuristic: identify literal root tables and lexical aliases, then
// warn about static field reads with no known initialization or field write.
// Tables that escape to unknown code, have dynamic writes, or gain a
// metatable are not assumed closed. Never repair the program from this guess.
const { Parser, analyze } = require('../ClydeDecomplier.js');

function missingStaticFields(source) {
  const chunk = new Parser(source).parseChunk();
  const info = analyze(chunk);
  const descriptors = new Map();
  const roots = new Set(chunk.body);
  for (const b of info.bindings) {
    if (b.kind !== 'local' || !roots.has(b.decl)) continue;
    let value = b.initialSlot?.value;
    if (!value && b.writes.length === 1 && roots.has(b.writes[0]._as)) value = b.writes[0]._wv;
    else if (b.writes.length) continue;
    if (!value || value.type !== 'Table') continue;
    const fields = new Set(); let unknown = false;
    for (const f of value.fields) {
      if (f.kind === 'named') fields.add(f.name);
      else if (f.kind === 'index') {
        const key = stringKey(f.key);
        if (key === null) unknown = true; else fields.add(key);
      }
    }
    descriptors.set(b, { fields, reads: [], unknown });
  }
  // Propagate only direct, single-assignment root aliases, by binding identity.
  for (let round = 0; round < Math.min(20, info.bindings.length); round++) {
    let changed = false;
    for (const b of info.bindings) {
      if (descriptors.has(b) || b.kind !== 'local' || !roots.has(b.decl)) continue;
      let value = b.initialSlot?.value;
      if (!value && b.writes.length === 1 && roots.has(b.writes[0]._as)) value = b.writes[0]._wv;
      else if (b.writes.length) continue;
      if (value?.type === 'Name' && descriptors.has(value._b)) {
        descriptors.set(b, descriptors.get(value._b)); changed = true;
      }
    }
    if (!changed) break;
  }
  const stack = [{ node: chunk, parent: null, key: null, grand: null }];
  while (stack.length) {
    const {node, parent, key, grand} = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const child of node) stack.push({node:child,parent,key,grand}); continue; }
    if (node.type === 'Name' && descriptors.has(node._b)) {
      const d = descriptors.get(node._b);
      if ((parent?.type === 'Member' || parent?.type === 'Index') && parent.obj === node) {
        const field = parent.type === 'Member' ? parent.name : stringKey(parent.key);
        const write = grand && ((grand.type === 'Assign' && grand.targets.includes(parent)) ||
          (grand.type === 'CompoundAssign' && grand.target === parent) ||
          (grand.type === 'Function' && grand.target === parent));
        if (write) { if (field === null) d.unknown = true; else d.fields.add(field); }
        else if (field !== null) d.reads.push({ name:node.name, field, line:node.line || null, offset:node._pos });
      } else if (node._isWrite && parent?.type === 'Assign' && key === 'targets') {
        // The binding's single defining assignment was verified above.
      } else if (parent?.type === 'Assign' && key === 'values' && parent.targets.length === 1 &&
                 parent.targets[0].type === 'Name' && descriptors.get(parent.targets[0]._b) === d) {
        // Verified lexical alias.
      } else if (parent?.type === 'Local' && key === 'values' && parent._bs?.length === 1 &&
                 descriptors.get(parent._bs[0]) === d) {
        // Verified lexical alias.
      } else d.unknown = true;
    }
    for (const [k,v] of Object.entries(node)) {
      if (k[0] === '_' || !v || typeof v !== 'object') continue;
      stack.push({node:v,parent:node,key:k,grand:parent});
    }
  }
  const results = [], seen = new Set();
  for (const d of new Set(descriptors.values())) {
    if (d.unknown) continue;
    for (const r of d.reads) {
      if (d.fields.has(r.field)) continue;
      const identity = r.name + '\0' + r.field;
      if (!seen.has(identity)) { seen.add(identity); results.push(r); }
      if (results.length >= 20) return results;
    }
  }
  return results;
}
function stringKey(e) {
  if (e?.type !== 'String' || !/^(?:"[A-Za-z_][A-Za-z0-9_]*"|'[A-Za-z_][A-Za-z0-9_]*')$/.test(e.raw)) return null;
  return e.raw.slice(1,-1);
}
module.exports = { missingStaticFields };
