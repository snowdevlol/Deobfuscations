'use strict';

const luaparse = require('luaparse');

// Attach hypotheses only to recognizable straight-line calls. This is not a
// proof of the callee's identity or semantics: no executable tokens change.
function annotateStringCandidates(source, hints) {
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return source;
  let ast;
  try {
    ast = luaparse.parse(source, { luaVersion: '5.2', encodingMode: 'pseudo-latin1', locations: true, ranges: true, scope: true });
  } catch { return source; }
  const candidates = new Set(hints);
  // Also show an inline hypothesis for a single call when its locally defined
  // helper has the shape of a byte-string transform. This is deliberately not
  // proof of XOR: globals/upvalues may change the result or have side effects.
  const transformNames = new Set();
  for (const fn of ast.body) {
    if (fn.type !== 'FunctionDeclaration' || fn.identifier?.type !== 'Identifier'
      || !(fn.isLocal || fn.identifier.isLocal) || fn.parameters.length !== 3) continue;
    let hasString = false, hasSub = false, hasChar = false, hasLength = false, hasMod = false, hasConcat = false, hasFor = false;
    const nodes = [...fn.body];
    while (nodes.length) {
      const node = nodes.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const child of node) nodes.push(child); continue; }
      if (node.type === 'FunctionDeclaration') continue;
      if (node.type === 'Identifier' && node.name === 'string') hasString = true;
      if (node.type === 'MemberExpression' && node.identifier?.name === 'sub') hasSub = true;
      if (node.type === 'MemberExpression' && node.identifier?.name === 'char') hasChar = true;
      if (node.type === 'UnaryExpression' && node.operator === '#') hasLength = true;
      if (node.type === 'BinaryExpression' && node.operator === '%') hasMod = true;
      if (node.type === 'BinaryExpression' && node.operator === '..') hasConcat = true;
      if (node.type === 'ForNumericStatement') hasFor = true;
      for (const [key, value] of Object.entries(node)) if (key !== 'range' && key !== 'loc' && value && typeof value === 'object') nodes.push(value);
    }
    if (hasString && hasSub && hasChar && hasLength && hasMod && hasConcat && hasFor) transformNames.add(fn.identifier.name);
  }
  if (!candidates.size && !transformNames.size) return source;
  const insertions = [];
  const stack = [ast];
  const assignment = statement => statement?.type === 'AssignmentStatement'
    && statement.variables.length === 1 && statement.variables[0].type === 'Identifier'
    && statement.init.length === 1 ? [statement.variables[0].name, statement.init[0]] : null;
  while (stack.length && insertions.length < 128) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = 0; i + 4 < node.length && insertions.length < 128; i++) {
        const parts = node.slice(i, i + 5).map(assignment);
        if (parts.some(part => !part)) continue;
        const [fn, key, encrypted, length, call] = parts;
        if (fn[1].type !== 'Identifier' || key[1].type !== 'StringLiteral' || encrypted[1].type !== 'StringLiteral'
          || length[1].type !== 'NumericLiteral' || call[1].type !== 'CallExpression'
          || call[1].base.type !== 'Identifier' || call[0] !== fn[0] || call[1].base.name !== fn[0]
          || call[1].arguments.length !== 3 || !call[1].arguments.every((arg, n) =>
            arg.type === 'Identifier' && arg.name === parts[n + 1][0])) continue;
        // Registers must not overwrite each other while evaluating arguments.
        if (new Set(parts.slice(0, 4).map(part => part[0])).size !== 4) continue;
        const k = key[1].value, e = encrypted[1].value;
        if (typeof k !== 'string' || typeof e !== 'string' || !k.length || k.length > 4096
          || !e.length || e.length > 512 || length[1].value !== k.length
          || [...k, ...e].some(ch => ch.charCodeAt(0) > 255)) continue;
        let value = '';
        for (let j = 0; j < e.length; j++) value += String.fromCharCode(e.charCodeAt(j) ^ k.charCodeAt(j % k.length));
        if ((!candidates.has(value) && !transformNames.has(fn[1].name)) || !/^[\x20-\x7e]{1,512}$/.test(value)) continue;
        const pos = node[i + 4].range[0];
        const lineStart = source.lastIndexOf('\n', pos - 1) + 1;
        const indent = source.slice(lineStart, pos);
        if (!/^[\t ]*$/.test(indent)) continue;
        insertions.push({ pos: lineStart, text: `${indent}-- Possible XOR plaintext (unverified; call unchanged): ${JSON.stringify(value)}\n` });
      }
      for (const child of node) stack.push(child);
    } else {
      for (const [key, child] of Object.entries(node)) {
        if (key !== 'loc' && key !== 'range' && child && typeof child === 'object') stack.push(child);
      }
    }
  }
  insertions.sort((a, b) => b.pos - a.pos);
  for (const item of insertions) source = source.slice(0, item.pos) + item.text + source.slice(item.pos);
  return source;
}

module.exports = { annotateStringCandidates };
