'use strict';

const luaparse = require('luaparse');

// Convert only forward gotos that leave a chain of if/do blocks. A private
// boolean guards skipped statements, leaving their evaluation and order
// unchanged. Gotos crossing loops, declarations, functions or other labels are
// deliberately left alone. A jump to a label at the very end of a function
// is additionally replaceable with a zero-value return, even across loops.
// This is not a general control-flow structurer.
function structureForwardGotos(input) {
  if (Buffer.byteLength(input, 'utf8') > 1024 * 1024) return { source: input, changed: 0, complete: false };
  let source = input;
  let changed = 0;
  for (let pass = 0; pass < 16; pass++) {
    let ast;
    try { ast = luaparse.parse(source, { luaVersion: '5.2', ranges: true }); }
    catch { return { source: input, changed: 0, complete: false }; }
    const scopes = [];
    const names = new Set();
    const walkBlock = (body, parent, owner, kind, scope) => {
      const block = { body, parent, owner, kind, scope };
      for (let index = 0; index < body.length; index++) visit(body[index], block, index, scope);
      return block;
    };
    const visit = (node, block, index, scope) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) visit(n, block, index, scope); return; }
      if (node.type === 'Identifier') names.add(node.name);
      if (node.type === 'GotoStatement' || node.type === 'LabelStatement') {
        scope[node.type === 'GotoStatement' ? 'gotos' : 'labels'].push({ node, block, index });
        return;
      }
      if (node.type === 'FunctionDeclaration') {
        visit(node.identifier, block, index, scope);
        visit(node.parameters, block, index, scope);
        const next = { gotos: [], labels: [] }; scopes.push(next);
        walkBlock(node.body, null, null, 'function', next);
        return;
      }
      if (node.type === 'IfStatement') {
        for (const clause of node.clauses) {
          visit(clause.condition, block, index, scope);
          walkBlock(clause.body, block, index, 'if', scope);
        }
        return;
      }
      if (['DoStatement', 'WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement'].includes(node.type)) {
        for (const [key, value] of Object.entries(node)) if (key !== 'body' && key !== 'range') visit(value, block, index, scope);
        walkBlock(node.body, block, index, node.type === 'DoStatement' ? 'do' : 'loop', scope);
        return;
      }
      for (const [key, value] of Object.entries(node)) if (key !== 'range' && value && typeof value === 'object') visit(value, block, index, scope);
    };
    const root = { gotos: [], labels: [] }; scopes.push(root);
    walkBlock(ast.body, null, null, 'function', root);
    if (scopes.every(scope => !scope.gotos.length && !scope.labels.length)) return { source, changed, complete: true };
    let plan;
    // A function-final label falls through to the implicit zero-result return.
    // Replace all jumps to that unique label together, including jumps leaving
    // loops. No return expression is evaluated, and both paths close the same
    // function's open locals. A do block makes an early return legal even when
    // the decompiler emitted unreachable statements after the jump.
    for (const scope of scopes) {
      for (const target of scope.labels) {
        if (target.block.kind !== 'function' || target.index !== target.block.body.length - 1
          || scope.labels.filter(l => l.node.label.name === target.node.label.name).length !== 1) continue;
        const jumps = scope.gotos.filter(g => g.node.label.name === target.node.label.name);
        if (!jumps.length) continue;
        plan = [{ start: target.node.range[0], end: target.node.range[1], text: '' },
          ...jumps.map(jump => ({ start: jump.node.range[0], end: jump.node.range[1], text: 'do return end' }))];
        break;
      }
      if (plan) break;
    }
    for (const scope of plan ? [] : scopes) {
      for (const jump of scope.gotos) {
        const name = jump.node.label.name;
        const labels = scope.labels.filter(l => l.node.label.name === name);
        if (labels.length !== 1 || scope.gotos.filter(g => g.node.label.name === name).length !== 1) continue;
        const target = labels[0];
        let block = jump.block, index = jump.index;
        const ranges = [];
        let safe = true;
        while (block !== target.block) {
          if (!block.parent || !['if', 'do'].includes(block.kind)) { safe = false; break; }
          ranges.push(block.body.slice(index + 1));
          index = block.owner;
          block = block.parent;
        }
        if (!safe || target.index <= index) continue;
        ranges.push(block.body.slice(index + 1, target.index));
        // Local declarations would change scope when wrapped in a guard.
        // Other gotos/labels may depend on this exact lexical block.
        const hasControl = value => {
          if (!value || typeof value !== 'object') return false;
          if (Array.isArray(value)) return value.some(hasControl);
          if (value.type === 'FunctionDeclaration') return false;
          if (value.type === 'GotoStatement' || value.type === 'LabelStatement') return true;
          return Object.entries(value).some(([key, child]) => key !== 'range' && hasControl(child));
        };
        if (ranges.some(part => part.some(stmt => stmt.type === 'LocalStatement'
          || (stmt.type === 'FunctionDeclaration' && stmt.isLocal) || hasControl(stmt)))) continue;
        let flag = '__f77_skip';
        for (let n = 1; names.has(flag); n++) flag = `__f77_skip${n}`;
        const start = block.body[index].range[0];
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        const indent = source.slice(lineStart, start);
        if (!/^[ \t]*$/.test(indent)) continue;
        const edits = [
          { start, end: start, text: `local ${flag} = false\n${indent}` },
          { start: jump.node.range[0], end: jump.node.range[1], text: `${flag} = true` },
          { start: target.node.range[0], end: target.node.range[1], text: '' },
        ];
        for (const part of ranges) if (part.length) {
          edits.push({ start: part[0].range[0], end: part[0].range[0], text: `if not ${flag} then\n` });
          edits.push({ start: part[part.length - 1].range[1], end: part[part.length - 1].range[1], text: '\nend' });
        }
        plan = edits;
        break;
      }
      if (plan) break;
    }
    if (!plan) return { source, changed, complete: false };
    plan.sort((a, b) => b.start - a.start || b.end - a.end);
    for (const edit of plan) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    changed++;
  }
  return { source, changed, complete: false };
}

module.exports = { structureForwardGotos };
