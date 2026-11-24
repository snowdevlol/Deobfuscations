'use strict';

// Conservative source presentation for unluac's generated register locals.
// This operates on parsed AST ranges, never executes Lua, and does not claim
// SSA or recover discarded original names. Lua debug hooks, allocation timing
// and local-variable inspection are outside the reconstruction contract.
const luaparse = require('luaparse');

const MAX_BYTES = 1024 * 1024;
const MAX_NODES = 200000;
const MAX_REWRITES = 256;
const MAX_PASSES = 12;
const GENERATED = /^(?:L\d+_\d+|L_\d+|Register\d+)$/;
const ARITHMETIC = new Set(['+', '-', '*', '/', '%', '^']);

function parse(source, version) {
  const options = { luaVersion: version, ranges: true, scope: true, comments: true };
  return luaparse.parse(source, options);
}

function parseInitial(source) {
  try { return { ast: parse(source, '5.1'), version: '5.1' }; }
  catch { return { ast: parse(source, '5.2'), version: '5.2' }; }
}

// Bindings are intentionally restricted to uninitialized, top-level function
// locals with a unique spelling in that function. This rejects ambiguous block
// shadows and upvalues without confusing same-named locals in other functions.
function inspect(ast) {
  const scopes = [];
  const makeScope = (parent, body) => {
    const depth = parent ? parent.depth + 1 : 0;
    if (depth > 128) throw new Error('function nesting limit');
    const scope = { parent, depth, body, declarations: new Map(), top: new Map(),
      nestedNames: new Set(), names: new Map(), writes: new Map(), loops: [], hasGoto: false };
    for (const statement of body) {
      if (statement.type === 'LocalStatement' && statement.init.length === 0) {
        for (const id of statement.variables) if (GENERATED.test(id.name)) scope.top.set(id.name, statement);
      }
    }
    scopes.push(scope);
    return scope;
  };
  const root = makeScope(null, ast.body);
  const stack = [{ node: ast, scope: root }];
  let visited = 0;
  const declare = (scope, id) => {
    if (id?.type === 'Identifier' && GENERATED.test(id.name))
      scope.declarations.set(id.name, (scope.declarations.get(id.name) || 0) + 1);
  };
  while (stack.length) {
    if (++visited > MAX_NODES) return null;
    let { node, scope } = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const child of node) stack.push({ node: child, scope });
      continue;
    }
    if (node.type === 'FunctionDeclaration') {
      if (node.isLocal) declare(scope, node.identifier);
      scope = makeScope(scope, node.body || []);
      for (const param of node.parameters || []) declare(scope, param);
    }
    if (node.type === 'LocalStatement') for (const id of node.variables) declare(scope, id);
    if (node.type === 'ForNumericStatement') declare(scope, node.variable);
    if (node.type === 'ForGenericStatement') for (const id of node.variables) declare(scope, id);
    if (node.type === 'GotoStatement' || node.type === 'LabelStatement') scope.hasGoto = true;
    if (['ForNumericStatement', 'ForGenericStatement', 'WhileStatement', 'RepeatStatement'].includes(node.type))
      scope.loops.push(node);
    if (node.type === 'Identifier' && GENERATED.test(node.name)) {
      if (!scope.names.has(node.name)) scope.names.set(node.name, []);
      scope.names.get(node.name).push(node);
      for (let parent = scope.parent; parent; parent = parent.parent) parent.nestedNames.add(node.name);
    }
    if (node.type === 'AssignmentStatement') {
      for (const id of node.variables) if (id.type === 'Identifier' && GENERATED.test(id.name)) {
        if (!scope.writes.has(id.name)) scope.writes.set(id.name, []);
        scope.writes.get(id.name).push(node);
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (!['range', 'loc', 'globals', 'comments', 'tokens'].includes(key) && value && typeof value === 'object')
        stack.push({ node: value, scope });
    }
  }
  return scopes;
}

function mentions(node, name) {
  const stack = [node];
  let visited = 0;
  while (stack.length) {
    if (++visited > MAX_NODES) return true;
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    if (Array.isArray(value)) { stack.push(...value); continue; }
    if (value.type === 'Identifier' && value.name === name) return true;
    for (const [key, child] of Object.entries(value))
      if (!['range', 'loc', 'comments', 'globals'].includes(key) && child && typeof child === 'object') stack.push(child);
  }
  return false;
}

function pureArithmetic(node) {
  if (!node) return false;
  if (node.type === 'NumericLiteral') return true;
  if (node.type === 'Identifier') return node.isLocal === true;
  if (node.type === 'UnaryExpression' && node.operator === '-') return pureArithmetic(node.argument);
  return node.type === 'BinaryExpression' && ARITHMETIC.has(node.operator)
    && pureArithmetic(node.left) && pureArithmetic(node.right);
}

function simpleAssignment(node) {
  return node?.type === 'AssignmentStatement' && node.variables.length === 1 && node.init.length === 1
    && node.variables[0].type === 'Identifier' && node.variables[0].isLocal === true;
}

function eligible(scope, name, statement) {
  const declaration = scope.top.get(name);
  return !!declaration && declaration.range[1] <= statement.range[0]
    && scope.declarations.get(name) === 1 && !scope.nestedNames.has(name);
}

function hasComment(comments, start, end) {
  // Parser comments are in source order. Avoid quadratic scans on inputs with
  // many comments and candidate statements.
  let low = 0, high = comments.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (comments[middle].range[1] <= start) low = middle + 1;
    else high = middle;
  }
  return low < comments.length && comments[low].range[0] < end;
}

function apply(source, edits) {
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start))
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  return result;
}

function chainArithmetic(source, version) {
  let count = 0;
  for (let pass = 0; pass < MAX_PASSES && count < MAX_REWRITES; pass++) {
    const ast = parse(source, version), scopes = inspect(ast);
    if (!scopes) break;
    const scopeByBody = new Map(scopes.map(scope => [scope.body, scope]));
    const blocks = [];
    const stack = [{ node: ast, scope: scopes[0] }];
    let visited = 0;
    while (stack.length) {
      if (++visited > MAX_NODES) return { source, count };
      let { node, scope } = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const child of node) stack.push({ node: child, scope }); continue; }
      if (node.type === 'FunctionDeclaration') scope = scopeByBody.get(node.body);
      if (Array.isArray(node.body)) blocks.push({ body: node.body, scope });
      for (const [key, value] of Object.entries(node))
        if (!['range', 'loc', 'globals', 'comments', 'tokens'].includes(key) && value && typeof value === 'object')
          stack.push({ node: value, scope });
    }
    const edits = [];
    for (const { body, scope } of blocks) {
      for (let i = 0; i + 1 < body.length && count + edits.length < MAX_REWRITES; i++) {
        const first = body[i], second = body[i + 1];
        if (!simpleAssignment(first) || !simpleAssignment(second)) continue;
        const name = first.variables[0].name, left = first.init[0], right = second.init[0];
        if (!GENERATED.test(name) || second.variables[0].name !== name || !eligible(scope, name, first)
          || left.type !== 'BinaryExpression' || !pureArithmetic(left)
          || right.type !== 'BinaryExpression' || !ARITHMETIC.has(right.operator)
          || right.left.type !== 'Identifier' || !right.left.isLocal || right.left.name !== name
          || right.right.type !== 'NumericLiteral') continue;
        if (!/^[ \t]*\r?\n[ \t]*$/.test(source.slice(first.range[1], second.range[0]))
          || hasComment(ast.comments, first.range[0], second.range[1])) continue;
        edits.push({ start: first.range[0], end: second.range[1],
          text: `${name} = (${source.slice(...left.range)}) ${right.operator} ${source.slice(...right.right.range)}` });
        i++;
      }
    }
    if (!edits.length) break;
    const next = apply(source, edits);
    try { parse(next, version); } catch { break; }
    source = next;
    count += edits.length;
  }
  return { source, count };
}

function localizeLoopTemps(source, version) {
  const ast = parse(source, version), scopes = inspect(ast);
  if (!scopes) return { source, count: 0 };
  const localized = new Map();
  for (const scope of scopes) {
    // A goto can enter a block without passing through a new local declaration.
    if (scope.hasGoto) continue;
    for (const loop of scope.loops) {
      if (localized.size >= MAX_REWRITES) break;
      const first = loop.body?.[0];
      if (!simpleAssignment(first)) continue;
      const name = first.variables[0].name, declaration = scope.top.get(name);
      if (!GENERATED.test(name) || !eligible(scope, name, first) || localized.has(name)
        || scope.writes.get(name)?.length !== 1 || scope.writes.get(name)[0] !== first
        || !pureArithmetic(first.init[0]) || mentions(first.init[0], name)
        || hasComment(ast.comments, declaration.range[0], declaration.range[1])) continue;
      const declIds = new Set(declaration.variables.map(id => id.range[0]));
      const start = loop.body[0].range[0], end = loop.body[loop.body.length - 1].range[1];
      // Uses before/after the loop, including the condition/header, prevent
      // narrowing. Inner closures are already rejected by eligible().
      if ((scope.names.get(name) || []).some(id => !declIds.has(id.range[0])
        && (id.range[0] < start || id.range[1] > end))) continue;
      localized.set(name, { declaration, first });
    }
  }
  if (!localized.size) return { source, count: 0 };
  const edits = [], declarations = new Map();
  for (const [name, { declaration, first }] of localized) {
    if (!declarations.has(declaration)) declarations.set(declaration, new Set());
    declarations.get(declaration).add(name);
    edits.push({ start: first.range[0], end: first.range[0], text: 'local ' });
  }
  for (const [declaration, names] of declarations) {
    const keep = declaration.variables.filter(id => !names.has(id.name)).map(id => id.name);
    edits.push({ start: declaration.range[0], end: declaration.range[1], text: keep.length ? `local ${keep.join(', ')}` : '' });
  }
  const result = apply(source, edits);
  try { parse(result, version); } catch { return { source, count: 0 }; }
  return { source: result, count: localized.size };
}

function removeUnusedDeclarations(source, version) {
  const ast = parse(source, version), scopes = inspect(ast);
  if (!scopes) return { source, count: 0 };
  const edits = [];
  let count = 0;
  for (const scope of scopes) {
    for (const declaration of scope.body) {
      if (declaration.type !== 'LocalStatement' || declaration.init.length !== 0
        || hasComment(ast.comments, declaration.range[0], declaration.range[1])) continue;
      const keep = [];
      for (const id of declaration.variables) {
        const name = id.name;
        const mentionsElsewhere = (scope.names.get(name) || []).some(other => other.range[0] !== id.range[0]);
        if (count < MAX_REWRITES && GENERATED.test(name) && scope.declarations.get(name) === 1
          && !scope.nestedNames.has(name) && !mentionsElsewhere) count++;
        else keep.push(name);
      }
      if (keep.length !== declaration.variables.length)
        edits.push({ start: declaration.range[0], end: declaration.range[1], text: keep.length ? `local ${keep.join(', ')}` : '' });
    }
  }
  if (!edits.length) return { source, count: 0 };
  const result = apply(source, edits);
  try { parse(result, version); } catch { return { source, count: 0 }; }
  return { source: result, count };
}

function refineF77Temporaries(input) {
  const unchanged = { source: input, arithmeticChains: 0, loopLocals: 0, unusedDeclarations: 0 };
  if (typeof input !== 'string' || Buffer.byteLength(input, 'utf8') > MAX_BYTES) return unchanged;
  try {
    const { version } = parseInitial(input);
    const arithmetic = chainArithmetic(input, version);
    const scoped = localizeLoopTemps(arithmetic.source, version);
    const dead = removeUnusedDeclarations(scoped.source, version);
    return { source: dead.source, arithmeticChains: arithmetic.count,
      loopLocals: scoped.count, unusedDeclarations: dead.count };
  } catch { return unchanged; }
}

module.exports = { refineF77Temporaries };
