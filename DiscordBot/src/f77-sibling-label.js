'use strict';
const luaparse = require('luaparse');

// unluac may put a shared tail in the else branch of an if, even though
// earlier branches jump to it. Lift that tail just after the if, guarded by
// a fresh skip jump. Only a top-level label in a final else, preceded by an
// unconditional goto, with no branch-local declarations before it, is moved.
// The original tail stays in a do block so its lexical scope does not grow.
function repairSiblingElseLabels(input) {
  if (Buffer.byteLength(input, 'utf8') > 1024 * 1024) return { source: input, changed: 0 };
  let source = input, changed = 0;
  try {
    for (let pass = 0; pass < 16; pass++) {
      luaparse.parse(source, { luaVersion: '5.2', ranges: true, wait: true });
      const tokens = [];
      for (;;) { const token = luaparse.lex(); if (token.type === 1) break; tokens.push(token); }
      const markers = [];
      for (let i = 0; i < tokens.length; i++) {
        const a = tokens[i], b = tokens[i + 1], c = tokens[i + 2];
        let marker;
        if (a.value === 'goto' && b?.type === 8) { marker = { type: 'GotoStatement', name: b.value, start: a.range[0], end: b.range[1] }; i++; }
        else if (a.value === '::' && b?.type === 8 && c?.value === '::') { marker = { type: 'LabelStatement', name: b.value, start: a.range[0], end: c.range[1] }; i += 2; }
        if (marker) {
          if (marker.end - marker.start < 6 || /[\r\n]/.test(source.slice(marker.start, marker.end)) || markers.length >= 512) return { source: input, changed: 0 };
          markers.push(marker);
        }
      }
      if (source.length * markers.length > 32 * 1024 * 1024) return { source: input, changed: 0 };
      let masked = source;
      for (const m of [...markers].reverse()) masked = masked.slice(0, m.start) + 'do end' + ' '.repeat(m.end - m.start - 6) + masked.slice(m.end);
      const ast = luaparse.parse(masked, { luaVersion: '5.2', ranges: true });
      const byStart = new Map(markers.map(m => [m.start, m]));
      function restore(node) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(restore); return; }
        const marker = node.type === 'DoStatement' && !node.body.length && byStart.get(node.range[0]);
        if (marker) { node.type = marker.type; node.label = { type: 'Identifier', name: marker.name }; node.range[1] = marker.end; delete node.body; }
        for (const v of Object.values(node)) if (v && typeof v === 'object') restore(v);
      }
      restore(ast);
      const scopes = [], names = new Set();
      function visit(node, scope, clauses = []) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const n of node) visit(n, scope, clauses); return; }
        if (node.type === 'Identifier') names.add(node.name);
        if (node.type === 'FunctionDeclaration') {
          visit(node.identifier, scope, clauses);
          const inner = { jumps: [], labels: [], ifs: [] }; scopes.push(inner);
          visit(node.parameters, inner, []); visit(node.body, inner, []); return;
        }
        if (node.type === 'GotoStatement') scope.jumps.push({ node, clauses });
        if (node.type === 'LabelStatement') scope.labels.push({ node, clauses });
        if (node.type === 'IfStatement') {
          scope.ifs.push(node);
          node.clauses.forEach((clause, index) => {
            visit(clause.condition, scope, clauses);
            visit(clause.body, scope, [...clauses, { owner: node, index }]);
          });
          return;
        }
        for (const [key, value] of Object.entries(node)) if (key !== 'range' && value && typeof value === 'object') visit(value, scope, clauses);
      }
      const root = { jumps: [], labels: [], ifs: [] }; scopes.push(root); visit(ast.body, root);
      let plan;
      for (const scope of scopes) {
        for (const stmt of scope.ifs) {
          const last = stmt.clauses.at(-1);
          if (!last || last.type !== 'ElseClause') continue;
          for (let i = 1; i < last.body.length; i++) {
            const label = last.body[i], preceding = last.body[i - 1];
            if (label.type !== 'LabelStatement' || !/^lbl_\d+$/.test(label.label.name) || preceding.type !== 'GotoStatement') continue;
            const name = label.label.name;
            if (scope.labels.filter(l => l.node.label.name === name).length !== 1) continue;
            if (last.body.slice(0, i).some(n => n.type === 'LocalStatement' || (n.type === 'FunctionDeclaration' && n.isLocal))) continue;
            const jumps = scope.jumps.filter(j => j.node.label.name === name);
            if (!jumps.length || jumps.some(j => !j.clauses.some(c => c.owner === stmt && c.index < stmt.clauses.length - 1))) continue;
            // Preserve exactly the original suffix text, including comments.
            const end = stmt.range[1], endToken = source.lastIndexOf('end', end);
            if (endToken < label.range[1] || endToken + 3 !== end) continue;
            let fresh = '__f77_skip_tail'; let n = 0;
            while (names.has(fresh)) fresh = `__f77_skip_tail_${++n}`;
            const tail = source.slice(label.range[1], endToken);
            plan = [
              { start: label.range[0], end: endToken, text: '' },
              { start: end, end, text: `\ngoto ${fresh}\n::${name}::\ndo${tail}\nend\n::${fresh}::` },
            ];
            break;
          }
          if (plan) break;
        }
        if (plan) break;
      }
      if (!plan) break;
      for (const e of plan.sort((a, b) => b.start - a.start)) source = source.slice(0, e.start) + e.text + source.slice(e.end);
      changed++;
    }
    if (!changed) return { source: input, changed: 0 };
    luaparse.parse(source, { luaVersion: '5.2', scope: true });
    return { source, changed };
  } catch { return { source: input, changed: 0 }; }
}
module.exports = { repairSiblingElseLabels };
