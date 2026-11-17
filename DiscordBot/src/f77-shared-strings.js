'use strict';

const luaparse = require('luaparse');

// Hoist only repeated, byte-identical, direct top-level literal assignments.
// Lua strings are immutable; no function call or encrypted value is replaced.
// The caller must revalidate the resulting source and retain a fallback.
function shareRepeatedLiteral(source, { luaVersion = '5.1' } = {}) {
  if (!['5.1', '5.2'].includes(luaVersion) || Buffer.byteLength(source, 'utf8') > 1024 * 1024) return source;
  let ast;
  try { ast = luaparse.parse(source, { luaVersion, ranges: true, scope: true }); }
  catch { return source; }
  // A new chunk local remains live for the rest of the chunk. Conservatively
  // count all locals in that function, even mutually exclusive blocks, and
  // reserve the hidden control registers of numeric/generic for loops.
  let slots = 0;
  const countSlots = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(countSlots); return; }
    if (node.type === 'FunctionDeclaration') { if (node.isLocal) slots++; return; }
    if (node.type === 'LocalStatement') slots += node.variables.length;
    if (node.type === 'ForNumericStatement') slots += 4;
    if (node.type === 'ForGenericStatement') slots += 3 + node.variables.length;
    for (const [key, value] of Object.entries(node)) if (key !== 'range' && key !== 'globals') countSlots(value);
  };
  countSlots(ast.body);
  if (slots >= 190) return source;
  const names = new Set();
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const child of node) stack.push(child); continue; }
    if (node.type === 'Identifier') names.add(node.name);
    for (const [key, value] of Object.entries(node)) if (key !== 'range' && value && typeof value === 'object') stack.push(value);
  }
  const groups = new Map();
  for (const statement of ast.body) {
    if (statement.type !== 'AssignmentStatement' || statement.variables.length !== 1
      || statement.variables[0].type !== 'Identifier' || statement.init.length !== 1
      || statement.init[0].type !== 'StringLiteral') continue;
    const literal = statement.init[0];
    const raw = source.slice(...literal.range);
    if (raw.length < 64 || raw.length > 8192) continue;
    if (!groups.has(raw)) groups.set(raw, []);
    groups.get(raw).push({ literal, statement });
  }
  let chosen;
  for (const [raw, sites] of groups) {
    if (sites.length >= 4 && (!chosen || raw.length * sites.length > chosen.raw.length * chosen.sites.length)) chosen = { raw, sites };
  }
  if (!chosen) return source;
  let name = '__f77_shared_string';
  for (let n = 1; names.has(name); n++) name = `__f77_shared_string${n}`;
  // Put it before all labels and jumps, so no jump can enter its scope while
  // bypassing initialization (in particular, backward jumps remain safe).
  const start = ast.body[0].range[0];
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const indent = source.slice(lineStart, start);
  if (!/^[ \t]*$/.test(indent)) return source;
  const edits = chosen.sites.map(({ literal }) => ({ start: literal.range[0], end: literal.range[1], text: name }));
  edits.push({ start, end: start, text: `local ${name} = ${chosen.raw}\n${indent}` });
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  const original = source;
  for (const edit of edits) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  try { luaparse.parse(source, { luaVersion, scope: true }); }
  catch { return original; }
  return source;
}

module.exports = { shareRepeatedLiteral };
