'use strict';
const { inspectMaskedDispatch } = require('./inspect.js');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Discover registrations using both direct table writes and registration
// helpers; handler functions may be inline or previously bound local functions.
function extractHandlers(source, bodyFrom) {
  const layout = inspectMaskedDispatch(source);
  if (!layout) return { ok: false, reason: 'masked handler table not found' };
  const { table, register, mask } = layout;
  const helper = new RegExp('local\\s+function\\s+' + esc(register) + '\\s*\\(\\s*(\\w+)\\s*,\\s*(\\w+)\\s*\\)\\s*' + esc(table) + '\\s*\\[\\s*(\\w+)\\s*\\(\\s*\\1\\s*,\\s*' + esc(mask) + '\\s*\\)\\s*\\]\\s*=\\s*\\2\\s+end').exec(source);
  if (!helper) return { ok: false, reason: 'masked registration function not found' };
  const direct = new RegExp('\\b' + esc(table) + '\\s*\\[\\s*' + esc(helper[3]) + '\\s*\\(\\s*(\\d+)\\s*,\\s*' + esc(mask) + '\\s*\\)\\s*\\]\\s*=\\s*(function\\s*\\(\\s*\\)|(\\w+))', 'g');
  const indirect = new RegExp('\\b' + esc(register) + '\\s*\\(\\s*(\\d+)\\s*,\\s*(function\\s*\\(\\s*\\)|(\\w+))', 'g');
  const bodies = Object.create(null);
  for (const re of [direct, indirect]) {
    for (const hit of source.matchAll(re)) {
      let start = hit.index + hit[0].length;
      if (hit[3]) {
        const fn = new RegExp('\\blocal\\s+' + esc(hit[3]) + '\\s*=\\s*function\\s*\\(\\s*\\)', 'g');
        const declarations = [...source.slice(0, hit.index).matchAll(fn)];
        if (!declarations.length) return { ok: false, reason: `handler ${hit[1]} function binding not found` };
        const decl = declarations[declarations.length - 1];
        start = decl.index + decl[0].length;
      }
      const body = bodyFrom(source, start);
      if (body === null || bodies[hit[1]] !== undefined) return { ok: false, reason: `handler ${hit[1]} is ambiguous or malformed` };
      bodies[hit[1]] = body;
    }
  }
  return { ok: true, layout, bodies };
}

module.exports = { extractHandlers };
