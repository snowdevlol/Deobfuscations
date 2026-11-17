'use strict';

const luaparse = require('luaparse');
const { isByteXorFunction } = require('./f77-byte-xor');

// A bounded abstract evaluator, not a Lua runtime. It only models fresh tables,
// primitive values and local arithmetic/control flow. Calls are allowed only
// to separately validated local helpers; there are no arbitrary calls,
// metatables, globals, mutable captured values, or writes outside the function.
// Unknown constructs or values abort the fold instead of guessing.
function foldPureStringCalls(source, { luaVersion = '5.1' } = {}) {
  if (!['5.1', '5.2'].includes(luaVersion) || Buffer.byteLength(source, 'utf8') > 1024 * 1024) return { source, count: 0 };
  let ast;
  try { ast = luaparse.parse(source, { luaVersion, encodingMode: 'pseudo-latin1', ranges: true, scope: true }); }
  catch { return { source, count: 0 }; }
  // Jumps can skip an earlier register assignment or a non-declaration
  // function assignment, including via a label in a nested if/do block.
  // In such chunks fold only literal calls to local function declarations;
  // never infer call inputs from preceding statements or remove aliases.
  function hasChunkJump(node) {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(hasChunkJump);
    if (node.type === 'FunctionDeclaration') return false;
    if (node.type === 'GotoStatement') return true;
    return Object.entries(node).some(([key, value]) => key !== 'range' && key !== 'globals' && hasChunkJump(value));
  }
  const chunkHasJump = hasChunkJump(ast.body);
  const definitions = ast.body.filter(n => n.type === 'FunctionDeclaration' && n.identifier?.type === 'Identifier'
    && (n.isLocal || n.identifier.isLocal));
  // Only a uniquely declared local function referenced exclusively as a
  // direct call can serve as a captured helper. Any shadowing, assignment,
  // alias, or escape anywhere in the program removes it from this set.
  const helperByName = new Map(), ambiguous = new Set();
  for (const fn of definitions) {
    if (!fn.isLocal) continue;
    if (helperByName.has(fn.identifier.name)) ambiguous.add(fn.identifier.name);
    else helperByName.set(fn.identifier.name, fn);
  }
  const nestedNames = new Set();
  const todo = [{ node: ast, parent: null, inFunction: false }];
  while (todo.length) {
    const { node, parent, inFunction } = todo.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const child of node) todo.push({ node: child, parent, inFunction }); continue; }
    if (inFunction && node.type === 'Identifier') nestedNames.add(node.name);
    if (node.type === 'Identifier' && helperByName.has(node.name)) {
      const declaration = parent?.type === 'FunctionDeclaration' && parent.isLocal && parent.identifier === node;
      const directCall = parent?.type === 'CallExpression' && parent.base === node && node.isLocal;
      if (!declaration && !directCall) ambiguous.add(node.name);
    }
    for (const [key, value] of Object.entries(node)) if (key !== 'range' && key !== 'globals' && value && typeof value === 'object')
      todo.push({ node: value, parent: node, inFunction: inFunction || node.type === 'FunctionDeclaration' });
  }
  for (const name of ambiguous) helperByName.delete(name);
  const helperValidity = new Map(), byteXorProof = new WeakMap();
  const edits = [];
  let attempts = 0, foldCount = 0;
  function removeOverwrittenAlias(candidate) {
    const statement = candidate.aliasStatement;
    if (!statement || nestedNames.has(candidate.aliasName)
      || candidate.args.some(({ node }) => !['NumericLiteral', 'StringLiteral', 'BooleanLiteral', 'NilLiteral'].includes(node.type))) return;
    // No calls, allocations, local shadowing or writes to the alias occur
    // between this local copy and the replaced call. Remove only a standalone
    // line, retaining comments and semicolon-separated source unchanged.
    const start = source.lastIndexOf('\n', statement.range[0] - 1) + 1;
    const newline = source.indexOf('\n', statement.range[1]);
    const end = newline < 0 ? source.length : newline;
    if (!/^[ \t]*$/.test(source.slice(start, statement.range[0]))
      || !/^[ \t]*\r?$/.test(source.slice(statement.range[1], end))) return;
    edits.push({ start, end: newline < 0 ? end : end + 1, text: '' });
  }
  function removeVerifiedAnnotation(statement) {
    const comments = ast.comments || [];
    let low = 0, high = comments.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (comments[mid].range[1] <= statement.range[0]) low = mid + 1; else high = mid;
    }
    const comment = comments[low - 1];
    const prefix = '-- Possible XOR plaintext (unverified; call unchanged): ';
    if (!comment?.raw.startsWith(prefix)) return;
    try { if (typeof JSON.parse(comment.raw.slice(prefix.length)) !== 'string') return; } catch { return; }
    const lineStart = source.lastIndexOf('\n', comment.range[0] - 1) + 1;
    if (!/^[ \t]*$/.test(source.slice(lineStart, comment.range[0]))) return;
    const between = source.slice(comment.range[1], statement.range[0]);
    if (!/^[ \t]*\r?\n[ \t]*$/.test(between)) return;
    const indent = between.slice(between.lastIndexOf('\n') + 1);
    edits.push({ start: lineStart, end: statement.range[0], text: indent });
  }
  const truth = value => value !== false && value !== null;
  const number = value => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw Error('not an exact integer');
    return value;
  };
  const primitive = value => value === null || typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number';
  // luaparse's Lua 5.1 escape handling differs from Luau for e.g. \\z and
  // \\x, and it does not normalize newlines in long strings like Lua does.
  // Only accept quoted ASCII byte literals with portable escape sequences.
  function byteString(node) {
    const raw = node.raw;
    if (typeof node.value !== 'string' || typeof raw !== 'string' || !['"', "'"].includes(raw[0])
      || /[^\x20-\x7e]/.test(raw) || node.value.length > 4096
      || [...node.value].some(c => c.charCodeAt(0) > 255)) throw Error('string');
    for (let i = 1; i < raw.length - 1; i++) {
      if (raw[i] !== '\\') continue;
      const c = raw[++i];
      if ('abfnrtv\\\"\''.includes(c)) continue;
      if (c >= '0' && c <= '9') {
        for (let n = 1; n < 3 && raw[i + 1] >= '0' && raw[i + 1] <= '9'; n++) i++;
      } else throw Error('nonportable escape');
    }
    return node.value;
  }
  const environment = parent => ({ parent, values: new Map() });
  const get = (env, name) => {
    for (let s = env; s; s = s.parent) if (s.values.has(name)) return s.values.get(name);
    throw Error('unknown or captured variable');
  };
  const put = (env, name, value) => {
    for (let s = env; s; s = s.parent) if (s.values.has(name)) { s.values.set(name, value); return; }
    throw Error('nonlocal write');
  };
  // Validate the whole helper, including branches not taken by a particular
  // call. All effects must remain inside fresh local state.
  const allowedTypes = new Set(['Identifier', 'NumericLiteral', 'StringLiteral', 'BooleanLiteral', 'NilLiteral',
    'UnaryExpression', 'BinaryExpression', 'LogicalExpression', 'IndexExpression', 'TableConstructorExpression',
    'TableValue', 'TableKey', 'LocalStatement', 'AssignmentStatement', 'ReturnStatement', 'IfStatement',
    'IfClause', 'ElseifClause', 'ElseClause', 'ForNumericStatement', 'WhileStatement']);
  function validHelper(fn) {
    const locals = new Set();
    for (const p of fn.parameters) {
      if (p.type !== 'Identifier' || locals.has(p.name)) return false;
      locals.add(p.name);
    }
    let valid = true;
    const identifiers = [];
    function visit(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (node.type === 'CallExpression') {
        const callee = node.base?.type === 'Identifier' && node.base.isLocal && helperByName.get(node.base.name);
        if (!callee || node.arguments.length !== callee.parameters.length) { valid = false; return; }
        visit(node.arguments);
        return;
      }
      if (!allowedTypes.has(node.type)) { valid = false; return; }
      if (node.type === 'Identifier') { identifiers.push(node); return; }
      if (node.type === 'LocalStatement') for (const v of node.variables) {
        if (v.type !== 'Identifier') valid = false; else locals.add(v.name);
      }
      if (node.type === 'AssignmentStatement' && node.variables.some(v =>
        !(v.type === 'Identifier' && v.isLocal)
        && !(node.variables.length === 1 && v.type === 'IndexExpression'
          && v.base.type === 'Identifier' && v.base.isLocal))) valid = false;
      if (node.type === 'ForNumericStatement') locals.add(node.variable.name);
      for (const [key, value] of Object.entries(node)) if (key !== 'range' && value && typeof value === 'object') visit(value);
    }
    visit(fn.body);
    return valid && identifiers.every(id => id.isLocal && locals.has(id.name));
  }
  function evaluate(fn, args, requireString = true, known = null, state = { budget: 10000, depth: 0 }) {
    if (state.depth > 16) throw Error('call depth');
    const tick = () => { if (--state.budget < 0) throw Error('budget'); };
    const env = environment(null);
    if (known) for (const [name, value] of known) env.values.set(name, value);
    const ownedTables = new Set();
    fn.parameters.forEach((p, i) => env.values.set(p.name, args[i]));
    const expr = (n, scope) => {
      tick();
      if (!n) throw Error('missing expression');
      switch (n.type) {
        case 'NumericLiteral': return number(n.value);
        case 'StringLiteral': return byteString(n);
        case 'BooleanLiteral': return n.value;
        case 'NilLiteral': return null;
        case 'Identifier': return get(scope, n.name);
        case 'TableConstructorExpression': {
          if (n.fields.length > 256) throw Error('table size');
          const table = new Map(), keys = new Set(); let index = 1;
          ownedTables.add(table);
          for (const field of n.fields) {
            let key;
            if (field.type === 'TableValue') key = index++;
            else if (field.type === 'TableKey') key = expr(field.key, scope);
            else throw Error('table field');
            if (!['string', 'number', 'boolean'].includes(typeof key) || keys.has(key)) throw Error('table key');
            keys.add(key);
            const value = expr(field.value, scope);
            if (!primitive(value)) throw Error('nested table');
            if (value === null) table.delete(key); else table.set(key, value);
          }
          return table;
        }
        case 'CallExpression': {
          const helper = n.base?.type === 'Identifier' && n.base.isLocal && helperByName.get(n.base.name);
          if (!helper || n.arguments.length !== helper.parameters.length) throw Error('unsupported call');
          if (!helperValidity.has(helper)) helperValidity.set(helper, validHelper(helper));
          if (!helperValidity.get(helper)) throw Error('impure helper');
          const values = n.arguments.map(arg => expr(arg, scope));
          // Only the exact proven algorithm and byte operands are accelerated;
          // all other values still go through the bounded interpreter.
          if (!byteXorProof.has(helper)) byteXorProof.set(helper, isByteXorFunction(helper));
          if (byteXorProof.get(helper) && values.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
            return values[0] ^ values[1];
          }
          state.depth++;
          let result;
          try { result = evaluate(helper, values, false, null, state); } finally { state.depth--; }
          if (!primitive(result)) throw Error('non-primitive helper result');
          return result;
        }
        case 'IndexExpression': {
          const table = expr(n.base, scope), key = expr(n.index, scope);
          if (!(table instanceof Map) || !['string', 'number', 'boolean'].includes(typeof key)) throw Error('index');
          return table.has(key) ? table.get(key) : null;
        }
        case 'UnaryExpression': {
          const a = expr(n.argument, scope);
          if (n.operator === 'not') return !truth(a);
          if (n.operator === '-') return number(-number(a));
          if (n.operator === '#' && typeof a === 'string') return a.length;
          if (n.operator === '#' && a instanceof Map) {
            let len = 0; while (a.has(len + 1)) len++;
            if (len !== a.size) throw Error('non-sequence');
            return len;
          }
          throw Error('unary');
        }
        case 'LogicalExpression': {
          const a = expr(n.left, scope);
          if (n.operator === 'and') return truth(a) ? expr(n.right, scope) : a;
          if (n.operator === 'or') return truth(a) ? a : expr(n.right, scope);
          throw Error('logical');
        }
        case 'BinaryExpression': {
          const a = expr(n.left, scope), b = expr(n.right, scope);
          switch (n.operator) {
            case '==': case '~=':
              if (!primitive(a) || !primitive(b)) throw Error('table equality');
              return n.operator === '==' ? a === b : a !== b;
            case '..':
              if (typeof a !== 'string' || typeof b !== 'string' || a.length + b.length > 4096) throw Error('concat');
              return a + b;
            case '+': return number(number(a) + number(b));
            case '-': return number(number(a) - number(b));
            case '*': return number(number(a) * number(b));
            case '/': if (number(b) === 0) throw Error('division'); return number(number(a) / b);
            case '%': if (number(b) === 0) throw Error('modulo'); return number(number(a) - Math.floor(number(a) / b) * b);
            case '<': return number(a) < number(b);
            case '<=': return number(a) <= number(b);
            case '>': return number(a) > number(b);
            case '>=': return number(a) >= number(b);
            default: throw Error('binary');
          }
        }
        default: throw Error('unsupported expression');
      }
    };
    function block(body, scope) {
      for (const n of body) {
        tick();
        if (n.type === 'ReturnStatement') {
          if (n.arguments.length !== 1) throw Error('multiple return');
          return { returned: true, value: expr(n.arguments[0], scope) };
        }
        if (n.type === 'AssignmentStatement' && n.variables.length === 1 && n.variables[0].type === 'IndexExpression') {
          if (n.init.length !== 1) throw Error('table assignment');
          const target = n.variables[0];
          const table = expr(target.base, scope), key = expr(target.index, scope);
          const value = expr(n.init[0], scope);
          // Only tables allocated inside this invocation are unobservable. A
          // parameter may point to a caller-owned table, even if currently literal.
          if (!(table instanceof Map) || !ownedTables.has(table) || !['string', 'number', 'boolean'].includes(typeof key)
            || !primitive(value) || (value !== null && !table.has(key) && table.size >= 4096)) throw Error('table write');
          if (value === null) table.delete(key); else table.set(key, value);
          continue;
        }
        if (n.type === 'LocalStatement' || n.type === 'AssignmentStatement') {
          if (n.variables.some(v => v.type !== 'Identifier') || n.init.length > n.variables.length) throw Error('assignment');
          const values = n.init.map(value => expr(value, scope));
          n.variables.forEach((id, i) => {
            const value = i < values.length ? values[i] : null;
            if (n.type === 'LocalStatement') scope.values.set(id.name, value); else put(scope, id.name, value);
          });
          continue;
        }
        if (n.type === 'IfStatement') {
          for (const clause of n.clauses) {
            if (clause.type === 'ElseClause' || truth(expr(clause.condition, scope))) {
              const result = block(clause.body, environment(scope));
              if (result) return result;
              break;
            }
          }
          continue;
        }
        if (n.type === 'WhileStatement') {
          while (truth(expr(n.condition, scope))) {
            tick();
            const result = block(n.body, environment(scope));
            if (result) return result;
          }
          continue;
        }
        if (n.type === 'ForNumericStatement') {
          const start = number(expr(n.start, scope)), end = number(expr(n.end, scope));
          const step = n.step ? number(expr(n.step, scope)) : 1;
          if (!step) throw Error('zero step');
          for (let i = start; step > 0 ? i <= end : i >= end; i = number(i + step)) {
            tick(); const inner = environment(scope); inner.values.set(n.variable.name, i);
            const result = block(n.body, inner); if (result) return result;
          }
          continue;
        }
        throw Error('unsupported statement');
      }
      return null;
    }
    const result = block(fn.body, env);
    if (!result || (requireString && (typeof result.value !== 'string' || result.value.length > 4096))) throw Error('not a string');
    return result.value;
  }
  function literal(value) {
    return '"' + [...value].map(ch => {
      const code = ch.charCodeAt(0);
      if (ch === '"' || ch === '\\') return '\\' + ch;
      return code >= 32 && code <= 126 ? ch : '\\' + String(code).padStart(3, '0');
    }).join('') + '"';
  }
  for (const fn of definitions.slice(0, 32)) {
    if (attempts >= 128) break;
    if (!validHelper(fn) || (chunkHasJump && !fn.isLocal)) continue;
    const name = fn.identifier.name;
    const permitted = new Set([fn.identifier]);
    if (!fn.isLocal) {
      const declarations = ast.body.filter(s => s.type === 'LocalStatement' && s.range[0] < fn.range[0]
        && s.init.length === 0 && s.variables.some(v => v.name === name));
      if (declarations.length !== 1) continue;
      for (const id of declarations[0].variables) if (id.name === name) permitted.add(id);
    }
    const candidates = [];
    const singleAssignment = s => s?.type === 'AssignmentStatement' && s.variables.length === 1 && s.init.length === 1
      && s.variables[0].type === 'Identifier' && s.variables[0].isLocal ? [s.variables[0], s.init[0]] : null;
    for (let i = 0; i < ast.body.length; i++) {
      const statement = ast.body[i];
      if (statement.range[0] <= fn.range[0]) continue;
      if (['LocalStatement', 'AssignmentStatement'].includes(statement.type) && statement.init.length === 1
        && statement.variables.length === 1 && statement.variables[0].type === 'Identifier' && statement.variables[0].isLocal) {
        const call = statement.init[0];
        if (call.type === 'CallExpression' && call.base.type === 'Identifier' && call.base.name === name
          && call.base.isLocal && call.arguments.length === fn.parameters.length) {
          permitted.add(call.base);
          if (candidates.length >= 128) continue;
          // Evaluate at most eight immediately preceding straight-line local
          // writes in order. Any unknown expression clears the environment:
          // even an unrelated call might mutate a captured key. Shadowing is
          // modelled by evaluating the initializer before binding its name.
          const prior = [];
          for (let j = i - 1; !chunkHasJump && j >= 0 && j >= i - 8; j--) {
            const previous = ast.body[j];
            if (previous.range[0] <= fn.range[0] || !['LocalStatement', 'AssignmentStatement'].includes(previous.type)
              || previous.variables.length !== 1 || previous.init.length !== 1
              || previous.variables[0].type !== 'Identifier' || !previous.variables[0].isLocal) break;
            prior.push(previous);
          }
          const known = new Map();
          for (const previous of prior.reverse()) {
            try {
              const value = evaluate({ parameters: [], body: [{ type: 'ReturnStatement', arguments: previous.init }] }, [], false, known);
              known.set(previous.variables[0].name, value);
            } catch { known.clear(); }
          }
          candidates.push({ call, statement, args: call.arguments.map(node => ({ node, known })) });
        }
      }
      // Register-style unluac output: f = decoder; a = literal; ...;
      // f = f(a, ...). Keep every register assignment; only the proven pure
      // call itself becomes a literal. No intervening control flow or calls.
      const alias = singleAssignment(statement);
      if (chunkHasJump || !alias || alias[1].type !== 'Identifier' || !alias[1].isLocal || alias[1].name !== name
        || alias[0].name === name || fn.parameters.length > 8) continue;
      const args = [];
      for (let j = 0; j < fn.parameters.length; j++) args.push(singleAssignment(ast.body[i + 1 + j]));
      const last = singleAssignment(ast.body[i + 1 + fn.parameters.length]);
      if (args.some(x => !x) || !last || last[0].name !== alias[0].name || last[1].type !== 'CallExpression'
        || last[1].base.type !== 'Identifier' || !last[1].base.isLocal || last[1].base.name !== alias[0].name
        || last[1].arguments.length !== args.length || !last[1].arguments.every((arg, j) =>
          arg.type === 'Identifier' && arg.isLocal && arg.name === args[j][0].name)
        || new Set([alias[0].name, ...args.map(x => x[0].name)]).size !== args.length + 1
        || args.some(x => x[0].name === name)) continue;
      permitted.add(alias[1]);
      if (candidates.length < 128) candidates.push({ call: last[1], statement: ast.body[i + 1 + fn.parameters.length],
        aliasStatement: statement, aliasName: alias[0].name, args: args.map(x => ({ node: x[1] })) });
    }
    if (!candidates.length) continue;
    // Reject unrecognized aliases, reassignments, shadowed names, nested calls
    // and escaping references to the helper.
    let safe = true;
    const stack = [ast];
    while (stack.length && safe) {
      const node = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const item of node) stack.push(item); continue; }
      if (node.type === 'Identifier' && node.name === name && !permitted.has(node)) { safe = false; break; }
      for (const [key, value] of Object.entries(node)) if (key !== 'range' && key !== 'globals' && value && typeof value === 'object') stack.push(value);
    }
    if (!safe) continue;
    // Memoize only successful, proven evaluations, per helper and per source.
    // This cache is analysis-only; it never changes the program's own cache.
    const cache = new Map();
    for (const candidate of candidates) {
      const { call, statement, args: argumentNodes } = candidate;
      if (foldCount >= 128 || attempts++ >= 128) break;
      // The bounded evaluator only sees nearby proven constants: unknown
      // variables, globals and calls are rejected. Tables are treated as
      // caller-owned during the invocation.
      try {
        const args = argumentNodes.map(({ node, known }) => evaluate({ parameters: [], body: [
          { type: 'ReturnStatement', arguments: [node] },
        ] }, [], false, known));
        const cacheKey = JSON.stringify(args.map(value => value instanceof Map ? ['table', [...value]] : [typeof value, value]));
        let decoded = cache.get(cacheKey);
        if (decoded === undefined) {
          decoded = evaluate(fn, args);
          cache.set(cacheKey, decoded);
        }
        edits.push({ start: call.range[0], end: call.range[1], text: literal(decoded) });
        foldCount++;
        removeVerifiedAnnotation(statement);
        removeOverwrittenAlias(candidate);
      } catch { /* not proven */ }
    }
  }
  edits.sort((a, b) => b.start - a.start);
  for (const edit of edits) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  return { source, count: foldCount };
}

module.exports = { foldPureStringCalls };
