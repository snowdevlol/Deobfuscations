'use strict';
const luaparse = require('luaparse');

// Lua 5.1 has no goto: statements following an unconditional return in the
// same block cannot run. unluac commonly wraps early returns in `do ... end`.
// Keep the returning statement and its expressions, and prune only its tail.
// A loop whose reachable body ends in such a return never reaches its backedge.
function simplifyDeadReturns(source) {
  const unchanged = { source, count: 0 };
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return unchanged;
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true, scope: true }); }
  catch { return unchanged; }
  const isReturn = node => node?.type === 'ReturnStatement'
    || (node?.type === 'DoStatement' && node.body.length === 1 && isReturn(node.body[0]));
  function hasBreak(node) {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(hasBreak);
    if (node.type === 'FunctionDeclaration') return false;
    if (node.type === 'BreakStatement') return true;
    return Object.entries(node).some(([key, value]) => key !== 'range' && key !== 'globals' && hasBreak(value));
  }
  const edits = [];
  let count = 0;
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (Array.isArray(node.body)) {
      const index = node.body.findIndex(isReturn);
      const reachable = index < 0 ? node.body : node.body.slice(0, index + 1);
      if (index >= 0 && index + 1 < node.body.length) {
        edits.push({ start: node.body[index + 1].range[0], end: node.body[node.body.length - 1].range[1], text: '' });
        count++;
      }
      if (node.type === 'WhileStatement' && index >= 0 && !hasBreak(reachable)
        && ((node.condition.type === 'BooleanLiteral' && node.condition.value === true)
          || node.condition.type === 'NumericLiteral' || node.condition.type === 'StringLiteral')
        && /^while\s+/.test(source.slice(node.range[0], node.condition.range[0]))) {
        edits.push({ start: node.range[0], end: node.condition.range[1], text: '' });
        count++;
      }
      for (const child of reachable) walk(child);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== 'body' && key !== 'range' && key !== 'globals' && value && typeof value === 'object') walk(value);
    }
  }
  try { walk(ast); } catch { return unchanged; }
  if (!edits.length) return unchanged;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  try { luaparse.parse(result, { luaVersion: '5.1', scope: true }); }
  catch { return unchanged; }
  return { source: result, count };
}
module.exports = { simplifyDeadReturns };
