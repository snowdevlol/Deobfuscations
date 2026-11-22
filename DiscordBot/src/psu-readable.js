'use strict';

// PSU/unluac commonly represents decoded NOPs as local register self-copies.
// Remove only single local-to-itself assignments, never globals or table writes.
// This changes debug-hook/line observations, and is only a reading candidate.
const luaparse = require('luaparse');
const { improveLuaReadability, formatLua } = require('./lua-readable');
const GENERATED = /^(?:L\d+_\d+|A\d+_\d+)$/;

function removeLocalSelfCopies(source) {
  const ast = luaparse.parse(source, {luaVersion:'5.1', ranges:true, comments:true, scope:true});
  const edits = [];
  const comments = ast.comments.map(c => c.range[0]).sort((a, b) => a - b);
  function hasComment(start, end) {
    let lo = 0, hi = comments.length;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (comments[mid] < start) lo = mid + 1; else hi = mid; }
    return lo < comments.length && comments[lo] < end;
  }
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) visit(child); return; }
    if (node.type === 'AssignmentStatement' && node.variables.length === 1 && node.init.length === 1) {
      const lhs = node.variables[0], rhs = node.init[0];
      if (lhs.type === 'Identifier' && rhs.type === 'Identifier' && lhs.isLocal === true && rhs.isLocal === true
          && lhs.name === rhs.name && GENERATED.test(lhs.name)
          && !hasComment(node.range[0], node.range[1])) {
        edits.push(node.range);
      }
    }
    for (const [key, child] of Object.entries(node)) {
      if (!['range', 'loc', 'comments', 'tokens'].includes(key)) visit(child);
    }
  }
  visit(ast.body);
  const chunks = [];
  let position = 0;
  for (const [start, end] of edits.sort((a, b) => a[0] - b[0])) {
    chunks.push(source.slice(position, start));
    position = end;
  }
  chunks.push(source.slice(position));
  source = chunks.join('');
  luaparse.parse(source, {luaVersion:'5.1'});
  return source;
}

function improvePsuReadability(source) {
  const stripped = removeLocalSelfCopies(source);
  // Small inputs get more iterations of MoonSec's existing local source pass.
  // Large inputs keep the standard bound; execution is also time/heap bounded.
  const maxPasses = Buffer.byteLength(stripped) <= 64 * 1024 ? 64 : 24;
  return formatLua(improveLuaReadability(stripped, {maxPasses, renameOptions:{psu:true}, strictCalls:true}));
}
module.exports = {removeLocalSelfCopies, improvePsuReadability};
