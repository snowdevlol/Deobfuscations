'use strict';
const luaparse = require('luaparse');

// A literal-true loop ending in an unconditional break runs its body once.
// Keep a do/end block so local lifetimes and closure captures remain scoped as
// before. Reject all other breaks, gotos and labels in its body; in particular
// a break nested in an if must not accidentally target an enclosing loop.
function simplifySingleIterationLoops(source) {
  const unchanged = { source, count: 0 };
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return unchanged;
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.2', ranges: true, scope: true }); }
  catch { return unchanged; }
  const edits = [];
  function hasControl(node) {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(hasControl);
    if (['BreakStatement', 'GotoStatement', 'LabelStatement'].includes(node.type)) return true;
    return Object.entries(node).some(([key, value]) => key !== 'range' && key !== 'globals' && hasControl(value));
  }
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) visit(child); return; }
    if (node.type === 'WhileStatement' && node.condition?.type === 'BooleanLiteral' && node.condition.value === true
      && node.body.length && node.body[node.body.length - 1].type === 'BreakStatement'
      && !hasControl(node.body.slice(0, -1))
      && /^while\s+true$/.test(source.slice(node.range[0], node.condition.range[1]))) {
      const last = node.body[node.body.length - 1];
      edits.push({ start: node.range[0], end: node.condition.range[1], text: '' });
      edits.push({ start: last.range[0], end: last.range[1], text: '' });
      return; // no overlapping edits for nested loops
    }
    for (const [key, value] of Object.entries(node)) if (key !== 'range' && key !== 'globals') visit(value);
  }
  visit(ast.body);
  if (!edits.length) return unchanged;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  try { luaparse.parse(result, { luaVersion: '5.2', scope: true }); }
  catch { return unchanged; }
  return { source: result, count: edits.length / 2 };
}
module.exports = { simplifySingleIterationLoops };
