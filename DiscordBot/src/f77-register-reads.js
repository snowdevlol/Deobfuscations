'use strict';

const luaparse = require('luaparse');

// Collapse only adjacent reads of the same generated local, for example
//     Register1 = game
//     Register1 = Register1.Players
// into Register1 = game.Players. Do not move calls or remove argument writes.
// A property read may call a metamethod; a captured register could be observed
// after the first assignment and before that call, so captured names are
// conservatively excluded (including shadowed names in nested functions).
function simplifyRegisterReads(source) {
  const unchanged = { source, count: 0 };
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return unchanged;
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true, scope: true }); }
  catch { return unchanged; }
  const root = { parent: null, nestedNames: new Set(), locals: new Set() };
  const declarations = new Map();
  const declare = (scope, id) => {
    if (id?.type !== 'Identifier') return;
    scope.locals.add(id.name);
    declarations.set(id.name, (declarations.get(id.name) || 0) + 1);
  };
  const blocks = [];
  const stack = [{ node: ast, scope: root }];
  let visited = 0;
  while (stack.length) {
    if (++visited > 1000000) return unchanged;
    let { node, scope } = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const child of node) stack.push({ node: child, scope });
      continue;
    }
    if (node.type === 'FunctionDeclaration') {
      if (node.isLocal) declare(scope, node.identifier);
      scope = { parent: scope, nestedNames: new Set(), locals: new Set() };
      for (const param of node.parameters) declare(scope, param);
    }
    if (node.type === 'LocalStatement') for (const id of node.variables) declare(scope, id);
    if (node.type === 'ForNumericStatement') declare(scope, node.variable);
    if (node.type === 'ForGenericStatement') for (const id of node.variables) declare(scope, id);
    if (node.type === 'Identifier') {
      for (let parent = scope.parent; parent; parent = parent.parent) parent.nestedNames.add(node.name);
    }
    if (Array.isArray(node.body)) blocks.push({ body: node.body, scope });
    for (const [key, value] of Object.entries(node)) {
      if (!['range', 'loc', 'globals', 'comments', 'tokens'].includes(key) && value && typeof value === 'object')
        stack.push({ node: value, scope });
    }
  }
  const edits = [];
  const single = node => node?.type === 'AssignmentStatement' && node.variables.length === 1
    && node.init.length === 1 && node.variables[0].type === 'Identifier' && node.variables[0].isLocal;
  for (const { body, scope } of blocks) {
    for (let i = 0; i + 1 < body.length; i++) {
      const first = body[i], second = body[i + 1];
      if (!single(first) || !single(second)) continue;
      const target = first.variables[0].name, value = first.init[0], access = second.init[0];
      if (!/^Register\d+$/.test(target) || !scope.locals.has(target) || declarations.get(target) !== 1
        || scope.nestedNames.has(target) || second.variables[0].name !== target || value.type !== 'Identifier'
        || !['MemberExpression', 'IndexExpression'].includes(access.type)
        || access.base.type !== 'Identifier' || !access.base.isLocal || access.base.name !== target) continue;
      if (access.type === 'MemberExpression' && access.indexer !== '.') continue;
      if (access.type === 'IndexExpression' && !['StringLiteral', 'NumericLiteral'].includes(access.index.type)) continue;
      // No intervening comments, semicolons or parentheses around the base.
      const gap = source.slice(first.range[1], second.range[0]);
      if (!/^[ \t]*\r?\n[ \t]*$/.test(gap)
        || source.slice(access.range[0], access.base.range[1]) !== target) continue;
      const text = `${target} = ${source.slice(...value.range)}${source.slice(access.base.range[1], access.range[1])}`;
      edits.push({ start: first.range[0], end: second.range[1], text });
      i++;
    }
  }
  if (!edits.length) return unchanged;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  try { luaparse.parse(result, { luaVersion: '5.1', scope: true }); }
  catch { return unchanged; }
  return { source: result, count: edits.length };
}

module.exports = { simplifyRegisterReads };
