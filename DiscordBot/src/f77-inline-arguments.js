'use strict';
const luaparse = require('luaparse');

// Inline only side-effect-free argument setup for generated registers. The
// original function call is never removed or evaluated by this pass. Require
// an unconditional overwrite before the register can be read again, and never
// move values across control flow or calls. This is not a general SSA pass.
function inlineRegisterArguments(input) {
  const unchanged = { source: input, count: 0 };
  if (Buffer.byteLength(input, 'utf8') > 1024 * 1024) return unchanged;
  let source = input, count = 0;
  for (let pass = 0; pass < 12; pass++) {
    let ast;
    try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true, scope: true }); }
    catch { return unchanged; }
    const declarations = new Map(), blocks = [];
    const root = { parent: null, locals: new Set(), nestedNames: new Set() };
    const declare = (scope, id) => {
      if (id?.type !== 'Identifier') return;
      scope.locals.add(id.name);
      declarations.set(id.name, (declarations.get(id.name) || 0) + 1);
    };
    const stack = [{ node: ast, scope: root }];
    let visited = 0;
    while (stack.length) {
      if (++visited > 1000000) return unchanged;
      let { node, scope } = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const child of node) stack.push({ node: child, scope }); continue; }
      if (node.type === 'FunctionDeclaration') {
        if (node.isLocal) declare(scope, node.identifier);
        scope = { parent: scope, locals: new Set(), nestedNames: new Set() };
        for (const p of node.parameters) declare(scope, p);
      }
      if (node.type === 'LocalStatement') for (const id of node.variables) declare(scope, id);
      if (node.type === 'ForNumericStatement') declare(scope, node.variable);
      if (node.type === 'ForGenericStatement') for (const id of node.variables) declare(scope, id);
      if (node.type === 'Identifier') {
        // Even a closure textually after the call can survive a loop iteration
        // and observe this register on the next iteration.
        for (let parent = scope.parent; parent; parent = parent.parent) parent.nestedNames.add(node.name);
      }
      if (Array.isArray(node.body)) blocks.push({ body: node.body, scope });
      for (const [key, value] of Object.entries(node)) {
        if (!['range', 'loc', 'globals', 'comments', 'tokens'].includes(key) && value && typeof value === 'object')
          stack.push({ node: value, scope });
      }
    }
    const single = node => node?.type === 'AssignmentStatement' && node.variables.length === 1
      && node.init.length === 1 && node.variables[0].type === 'Identifier' && node.variables[0].isLocal;
    const mentions = (node, name) => {
      if (!node || typeof node !== 'object') return false;
      if (Array.isArray(node)) return node.some(n => mentions(n, name));
      if (node.type === 'Identifier' && node.name === name) return true;
      return Object.entries(node).some(([key, value]) => !['range', 'loc', 'globals', 'comments'].includes(key) && mentions(value, name));
    };
    const commentInside = node => (ast.comments || []).some(c => c.range[0] < node.range[1] && c.range[1] > node.range[0]);
    const edits = [], protectedWrites = new Set();
    for (const { body, scope } of blocks) {
      for (let i = 0; i < body.length && edits.length < 512; i++) {
        const statement = body[i];
        if (!single(statement)) continue;
        const call = statement.init[0], dst = statement.variables[0].name;
        if (call.type !== 'CallExpression' || call.base.type !== 'Identifier' || !call.base.isLocal
          || call.base.name !== dst || !call.arguments.length || call.arguments.length > 8) continue;
        const args = call.arguments;
        // Reads of an initializer are moved to the call site. No other
        // argument may perform a call, a global lookup or a metamethod that
        // can mutate that local before it is read.
        if (args.some(arg => !['Identifier', 'StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'].includes(arg.type)
          || (arg.type === 'Identifier' && !arg.isLocal))) continue;
        const eligible = new Map();
        for (let j = 0; j < args.length; j++) {
          const arg = args[j];
          if (arg.type === 'Identifier' && arg.isLocal && /^Register\d+$/.test(arg.name)
            && arg.name !== dst && !eligible.has(arg.name)) eligible.set(arg.name, { arg, index: j });
          else if (arg.type === 'Identifier' && eligible.has(arg.name)) eligible.delete(arg.name);
        }
        const prior = [];
        for (let j = i - 1; j >= 0 && prior.length < args.length; j--) {
          const assign = body[j];
          if (!single(assign) || !eligible.has(assign.variables[0].name)) break;
          const val = assign.init[0];
          if (!['StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral', 'Identifier'].includes(val.type)
            || (val.type === 'Identifier' && !val.isLocal)) break;
          prior.push({ assign, nextStart: body[j + 1].range[0] });
        }
        const priorNames = new Set(prior.map(({ assign }) => assign.variables[0].name));
        for (const { assign, nextStart } of prior) {
          const name = assign.variables[0].name, val = assign.init[0];
          if (protectedWrites.has(assign) || !scope.locals.has(name) || declarations.get(name) !== 1
            || scope.nestedNames.has(name)
            || commentInside(assign) || (ast.comments || []).some(c => c.range[0] >= assign.range[1] && c.range[0] < nextStart)
            || (val.type === 'Identifier' && (priorNames.has(val.name) || val.name === dst))) continue;
          // Reject repeated occurrences (including references in nonmatching args).
          if (args.filter(arg => mentions(arg, name)).length !== 1) continue;
          let reset = null;
          // Bound work on long straight-line inputs; unknown liveness stays intact.
          for (let k = i + 1; k < body.length && k <= i + 128; k++) {
            const next = body[k];
            // A branch, return, loop or closure can bypass an apparent reset.
            if (!['AssignmentStatement', 'CallStatement', 'LocalStatement'].includes(next.type)) break;
            if (single(next) && next.variables[0].name === name) {
              if (!mentions(next.init, name)) reset = next;
              break;
            }
            if (mentions(next, name)) break;
          }
          if (!reset) continue;
          const { arg } = eligible.get(name);
          edits.push({ start: assign.range[0], end: assign.range[1], text: '' },
            { start: arg.range[0], end: arg.range[1], text: source.slice(...val.range) });
          protectedWrites.add(reset);
          count++;
        }
      }
    }
    if (!edits.length) break;
    for (const edit of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    try { luaparse.parse(source, { luaVersion: '5.1', scope: true }); }
    catch { return unchanged; }
  }
  return { source, count };
}
module.exports = { inlineRegisterArguments };
