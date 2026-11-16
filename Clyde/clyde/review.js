'use strict';

// Independent, read-only review of Clyde's *raw* lifted Lua, before any
// renaming or formatting. These are warning heuristics, not a proof that the
// output matches the protected script. Never execute source here.
const luaparse = require('luaparse');
const { missingStaticFields } = require('./field-review');
const MAX_REVIEW_BYTES = 1024 * 1024;
const GENERATED = /^[vptl]\d+$/;

function reviewLift(source, options = {}) {
  if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source, 'utf8') > MAX_REVIEW_BYTES)
    return { available: false, codes: ['unavailable'] };
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.3', scope: true }); }
  catch { return { available: false, codes: ['unavailable'] }; }

  const flags = new Set(), declaredEmpty = new Set(), written = new Set(), read = new Set();
  const stack = [{ node: ast, parent: null, key: '' }];
  while (stack.length) {
    const { node, parent, key } = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push({ node: item, parent, key });
      continue;
    }
    if (options.vmCallCaveat && (node.type === 'CallExpression' || node.type === 'TableCallExpression' || node.type === 'StringCallExpression')) flags.add('callmeta');
    if (node.type === 'Identifier') {
      // Member/table field names are not variable references (isLocal absent).
      if (node.isLocal !== undefined && /^__stack\d+$/.test(node.name)) flags.add('stack');
      if (node.isLocal === false && GENERATED.test(node.name)) flags.add('undefined');
      if (node.isLocal === true && GENERATED.test(node.name)) {
        const isDeclaration = (parent?.type === 'LocalStatement' && key === 'variables') ||
          (parent?.type === 'FunctionDeclaration' && (key === 'parameters' || key === 'identifier')) ||
          ((parent?.type === 'ForNumericStatement' && key === 'variable') ||
           (parent?.type === 'ForGenericStatement' && key === 'variables'));
        const isWrite = parent?.type === 'AssignmentStatement' && key === 'variables';
        if (isWrite || (isDeclaration && parent.type !== 'LocalStatement')) written.add(node.name);
        else if (!isDeclaration) read.add(node.name);
      }
    }
    if (node.type === 'LocalStatement') {
      for (const variable of node.variables || []) {
        if (GENERATED.test(variable.name)) {
          if ((node.init || []).length) written.add(variable.name);
          else declaredEmpty.add(variable.name);
        }
      }
    }
    // A common broken dispatcher: a numeric state initialized immediately
    // before while true selects an empty first branch forever. Never attempt
    // to guess missing transitions.
    for (const value of Object.values(node)) {
      if (!Array.isArray(value)) continue;
      for (let i = 0; i + 1 < value.length; i++) {
        const decl = value[i], loop = value[i + 1];
        if (decl?.type !== 'LocalStatement' || decl.variables?.length !== 1 || decl.init?.length !== 1 ||
            decl.init[0].type !== 'NumericLiteral' || loop?.type !== 'WhileStatement' ||
            loop.condition?.type !== 'BooleanLiteral' || loop.condition.value !== true || loop.body?.length !== 1) continue;
        const branch = loop.body[0], first = branch?.type === 'IfStatement' && branch.clauses?.[0];
        const cond = first?.condition;
        if (!first || first.body?.length !== 0 || cond?.type !== 'BinaryExpression' || cond.operator !== '==') continue;
        const isState = x => x?.type === 'Identifier' && x.name === decl.variables[0].name && x.isLocal === true;
        const isValue = x => x?.type === 'NumericLiteral' && x.value === decl.init[0].value;
        if ((isState(cond.left) && isValue(cond.right)) || (isValue(cond.left) && isState(cond.right))) flags.add('stalled');
      }
    }
    for (const [name, value] of Object.entries(node)) {
      if (name === 'globals' || name === 'comments' || name === 'loc' || name === 'range') continue;
      if (value && typeof value === 'object') stack.push({ node: value, parent: node, key: name });
    }
  }
  for (const name of declaredEmpty) if (!written.has(name) && read.has(name)) { flags.add('uninitialized'); break; }
  // Supplemental, bounded heuristic. Parse failures leave existing review
  // intact; an unresolved field is a warning, not an invented default value.
  let fields = [];
  try { fields = missingStaticFields(source); } catch (_) { /* unsupported syntax */ }
  if (fields.length) flags.add('field');
  const result = { available: true, codes: [...flags].sort() };
  if (fields.length) result.fields = fields;
  return result;
}

module.exports = { reviewLift, MAX_REVIEW_BYTES };
