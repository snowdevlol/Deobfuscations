'use strict';

const luaparse = require('luaparse');

// Hoist only repeated, byte-identical, direct top-level literal assignments.
// Lua strings are immutable; no function call or encrypted value is replaced.
// The caller must revalidate the resulting source and retain a fallback.
function shareRepeatedLiteral(source) {
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return source;
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return source; }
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
  const start = chosen.sites[0].statement.range[0];
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const indent = source.slice(lineStart, start);
  if (!/^[ \t]*$/.test(indent)) return source;
  const edits = chosen.sites.map(({ literal }) => ({ start: literal.range[0], end: literal.range[1], text: name }));
  edits.push({ start, end: start, text: `local ${name} = ${chosen.raw}\n${indent}` });
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const edit of edits) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  return source;
}

module.exports = { shareRepeatedLiteral };
