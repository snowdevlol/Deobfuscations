'use strict';

// Reconstruct the original-style Luau operators from OUR exact generated VM
// arithmetic preamble. This is intentionally a source-oriented approximation,
// not a semantic equivalence proof: protected metatables, modified globals and
// floor division can behave differently. The caller must disclose that fact.
// No code is evaluated; unknown preambles, shadowing and exotic syntax fail
// closed and keep the original lifted program intact.
const luaparse = require('luaparse');
const { OPS, renderHelpers } = require('./inner_vm/arithmetic');
const { validateLift } = require('./inner_vm/validate');
const MAX_BYTES = 1024 * 1024;
const MAX_CALLS = 10000;
const MAX_NESTING = 128;
const ops = new Map(Object.values(OPS).map(([id, op]) => ['__clyde_vm_op' + id, { id, op }]));
const reserved = new Set([...ops.keys(), '__clyde_vm_getmm', '__clyde_vm_type', '__clyde_vm_pcall',
  '__clyde_vm_getmetatable', '__clyde_vm_rawget', '__clyde_vm_floor']);

function sourceOperators(source) {
  const unchanged = reason => ({ output: source, changed: false, reason });
  if (typeof source !== 'string' || !source.startsWith('local __clyde_vm_') && !source.startsWith('local function __clyde_vm_getmm')) return unchanged('no generated preamble');
  if (Buffer.byteLength(source, 'utf8') > MAX_BYTES) return unchanged('source exceeds reconstruction limit');
  try {
    const ast = luaparse.parse(source, { luaVersion: '5.3', scope: true, ranges: true });
    const body = ast.body;
    let i = body[0]?.type === 'LocalStatement' ? 1 : 0;
    const mode = i ? 'captured' : 'live';
    if (body[i]?.type !== 'FunctionDeclaration' || body[i].identifier?.name !== '__clyde_vm_getmm') return unchanged('unrecognized preamble');
    i++;
    const ids = new Set();
    while (body[i]?.type === 'FunctionDeclaration' && ops.has(body[i].identifier?.name)) {
      ids.add(ops.get(body[i].identifier.name).id); i++;
    }
    if (!ids.size) return unchanged('no generated arithmetic helpers');
    const preamble = renderHelpers(ids, mode, []);
    if (!source.startsWith(preamble)) return unchanged('unrecognized preamble');

    const calls = [];
    const stack = body.slice(i).map(node => ({ node, parent: null, key: '' }));
    while (stack.length) {
      const { node, parent, key } = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const item of node) stack.push({ node: item, parent, key }); continue; }
      if (node.type === 'Identifier' && reserved.has(node.name) && node.isLocal !== undefined) {
        if (!ops.has(node.name) || !ids.has(ops.get(node.name).id) ||
            parent?.type !== 'CallExpression' || key !== 'base' || parent.arguments.length !== 2)
          return unchanged('helper is shadowed, assigned or used as a value');
        calls.push(parent);
        if (calls.length > MAX_CALLS) return unchanged('too many helper calls');
      }
      for (const [k, value] of Object.entries(node)) {
        if (k === 'globals' || k === 'comments' || k === 'loc' || k === 'range') continue;
        if (value && typeof value === 'object') stack.push({ node: value, parent: node, key: k });
      }
    }
    if (!calls.length) return unchanged('no direct helper calls');
    calls.sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1]);
    const roots = [], active = [];
    for (const node of calls) {
      while (active.length && node.range[0] >= active[active.length - 1].node.range[1]) active.pop();
      if (active.length >= MAX_NESTING) return unchanged('helper calls too deeply nested');
      const item = { node, children: [] };
      if (active.length) active[active.length - 1].children.push(item); else roots.push(item);
      active.push(item);
    }
    const renderRange = (start, end, children) => {
      let result = '', pos = start;
      for (const item of children) {
        const n = item.node, [a, b] = n.arguments;
        if (n.range[0] < pos || n.range[1] > end) throw new Error('overlapping call ranges');
        const left = renderRange(a.range[0], a.range[1], item.children.filter(c => c.node.range[0] >= a.range[0] && c.node.range[1] <= a.range[1]));
        const right = renderRange(b.range[0], b.range[1], item.children.filter(c => c.node.range[0] >= b.range[0] && c.node.range[1] <= b.range[1]));
        if (item.children.some(c => !(c.node.range[0] >= a.range[0] && c.node.range[1] <= a.range[1]) &&
                                    !(c.node.range[0] >= b.range[0] && c.node.range[1] <= b.range[1]))) throw new Error('unsupported nested call');
        result += source.slice(pos, n.range[0]) + '(' + left + ' ' + ops.get(n.base.name).op + ' ' + right + ')';
        pos = n.range[1];
      }
      return result + source.slice(pos, end);
    };
    const output = renderRange(preamble.length, source.length, roots);
    if (!validateLift(output).ok) return unchanged('operator output failed validation');
    return { output, changed: true, calls: calls.length, mode };
  } catch (_) { return unchanged('source could not be parsed safely'); }
}

module.exports = { sourceOperators, MAX_BYTES };
