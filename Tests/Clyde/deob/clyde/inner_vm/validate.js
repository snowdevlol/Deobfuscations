'use strict';

// A conservative Lua 5.3 subset of Luau. Reject syntax this parser cannot
// establish rather than reporting success for a malformed or partial lift.
function validateLift(source) {
  if (typeof source !== 'string' || !source.trim()) return { ok: false, reason: 'empty output' };
  if (source.includes('[object Object]')) return { ok: false, reason: 'invalid object rendering' };
  let ast;
  try {
    const luaparse = require('../../vendor/luaparse/luaparse.js');
    ast = luaparse.parse(source, { luaVersion: '5.3', scope: true });
  } catch (e) {
    return { ok: false, reason: 'Lua syntax validation failed: ' + e.message };
  }
  let error = null;
  const badNames = /^(?:__clyde_unknown\w*|__UNHANDLED_\w*|upvalue_\d+)$/;
  const walk = node => {
    if (!node || error || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (node.type === 'Identifier' && badNames.test(node.name)) error = `unresolved identifier ${node.name}`;
    if (node.type === 'GotoStatement' || node.type === 'LabelStatement') error = 'Lua goto labels are not valid Luau';
    if ((node.type === 'CallExpression' || node.type === 'TableCallExpression' || node.type === 'StringCallExpression') && node.base?.type === 'NilLiteral') error = 'attempted call of nil';
    if ((node.type === 'IndexExpression' || node.type === 'MemberExpression') && node.base?.type === 'NilLiteral') error = 'attempted indexing of nil';
    if (node.type === 'AssignmentStatement' && node.variables.some(v => (v.type === 'IndexExpression' || v.type === 'MemberExpression') && v.base?.type === 'TableConstructorExpression')) error = 'mutation of an anonymous table';
    if (node.type === 'LocalStatement' || node.type === 'FunctionDeclaration') {
      const variables = node.type === 'LocalStatement' ? node.variables : node.parameters.filter(p => p.type === 'Identifier');
      const names = variables.map(v => v.name);
      if (new Set(names).size !== names.length) error = 'duplicate local or parameter';
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(ast);
  return error ? { ok: false, reason: error } : { ok: true };
}

module.exports = { validateLift };
