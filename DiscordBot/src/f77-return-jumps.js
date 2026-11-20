'use strict';
const luaparse = require('luaparse');

// unluac can put a shared RETURN inside a nested source block while emitting
// a goto to it from outside that block. Lua cannot resolve that label. Recover
// only the narrowly provable case where the target is immediately followed by
// a return of constants or function-wide locals with no shadowing. Replacing
// the jump with the same return evaluates no extra calls or metamethods.
// The lexer masks jumps/labels only to build an AST; the original source is
// changed solely by the explicitly checked edits and reparsed afterwards.
function applySharedReturnJumps(source, allowPartial) {
  const unchanged = { source, changed: 0 };
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) return unchanged;
  // A nested closure can mutate a captured local during scope exit; replacing
  // a cross-block jump by return would evaluate that local before the close.
  // Until close/upvalue effects are proven, repair only functions without any
  // nested closures. Ordinary lexical blocks need no close in Lua 5.1.
  try {
    luaparse.parse(source, { luaVersion: '5.2', ranges: true, wait: true });
    const tokens = [];
    for (;;) {
      const token = luaparse.lex();
      if (token.type === 1) break;
      tokens.push(token);
    }
    const markers = [], byStart = new Map();
    for (let i = 0; i < tokens.length; i++) {
      const a = tokens[i], b = tokens[i + 1], c = tokens[i + 2];
      let marker;
      if (a.value === 'goto' && b?.type === 8) {
        marker = { kind: 'goto', name: b.value, start: a.range[0], end: b.range[1] }; i++;
      } else if (a.value === '::' && b?.type === 8 && c?.value === '::') {
        marker = { kind: 'label', name: b.value, start: a.range[0], end: c.range[1] }; i += 2;
      }
      if (!marker) continue;
      // Preserve every original offset. Do not reinterpret comments or multiline
      // constructs; unsupported syntax simply falls back to the original.
      if (marker.end - marker.start < 6 || /[\r\n]/.test(source.slice(marker.start, marker.end)) || markers.length >= 512) return unchanged;
      markers.push(marker); byStart.set(marker.start, marker);
    }
    if (!markers.some(m => m.kind === 'goto') || source.length * markers.length > 32 * 1024 * 1024) return unchanged;
    let masked = source;
    for (const m of [...markers].reverse()) masked = masked.slice(0, m.start) + 'do end' + ' '.repeat(m.end - m.start - 6) + masked.slice(m.end);
    const ast = luaparse.parse(masked, { luaVersion: '5.2', ranges: true });
    const scopes = [];
    const makeScope = body => { const s = { body, declarations: new Map(), gotos: [], labels: [], nestedClosure: false }; scopes.push(s); return s; };
    function declare(scope, id, top, visibleAfter) {
      if (id?.type !== 'Identifier') return;
      if (!scope.declarations.has(id.name)) scope.declarations.set(id.name, []);
      scope.declarations.get(id.name).push({ top, visibleAfter });
    }
    function walkBlock(body, scope, top) {
      for (let i = 0; i < body.length; i++) {
        const node = body[i], marker = byStart.get(node.range?.[0]);
        if (marker && node.type === 'DoStatement' && node.body.length === 0) {
          if (marker.kind === 'goto') scope.gotos.push(marker);
          else {
            let next = body[i + 1];
            if (next?.type === 'DoStatement' && next.body.length === 1) next = next.body[0];
            scope.labels.push({ ...marker, returnNode: next?.type === 'ReturnStatement' ? next : null });
          }
          continue;
        }
        walk(node, scope, top);
      }
    }
    function walk(node, scope, top = false) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const item of node) walk(item, scope); return; }
      if (node.type === 'FunctionDeclaration') {
        scope.nestedClosure = true;
        if (node.isLocal) declare(scope, node.identifier, top, node.range[0]);
        const inner = makeScope(node.body);
        for (const param of node.parameters) declare(inner, param, true, node.range[0]);
        walkBlock(node.body, inner, true);
        return;
      }
      if (node.type === 'LocalStatement') for (const id of node.variables) declare(scope, id, top, node.range[1]);
      if (node.type === 'ForNumericStatement') declare(scope, node.variable, false, node.range[0]);
      if (node.type === 'ForGenericStatement') for (const id of node.variables) declare(scope, id, false, node.range[0]);
      for (const [key, value] of Object.entries(node)) {
        if (key === 'range' || !value || typeof value !== 'object') continue;
        if (key === 'body' && Array.isArray(value)) walkBlock(value, scope, false);
        else walk(value, scope);
      }
    }
    const root = makeScope(ast.body); walkBlock(ast.body, root, true);
    const edits = [];
    for (const scope of scopes) {
      if (scope.nestedClosure) continue;
      for (const label of scope.labels) {
        if (!/^lbl_\d+$/.test(label.name) || !label.returnNode
          || scope.labels.filter(item => item.name === label.name).length !== 1) continue;
        const jumps = scope.gotos.filter(item => item.name === label.name);
        if (!jumps.length) continue;
        const args = label.returnNode.arguments;
        if (args.some(arg => !['Identifier', 'StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'].includes(arg.type))) continue;
        const safe = args.every(arg => {
          if (arg.type !== 'Identifier') return true;
          const decls = scope.declarations.get(arg.name) || [];
          return decls.length === 1 && decls[0].top && decls[0].visibleAfter <= label.start
            && jumps.every(jump => decls[0].visibleAfter <= jump.start);
        });
        if (!safe) continue;
        const returnText = source.slice(...label.returnNode.range);
        for (const jump of jumps) edits.push({ start: jump.start, end: jump.end, text: `do ${returnText} end` });
        edits.push({ start: label.start, end: label.end, text: '' });
      }
    }
    if (!edits.length) return unchanged;
    let result = source;
    for (const e of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, e.start) + e.text + result.slice(e.end);
    // Never publish a partial repair that still contains invisible labels.
    if (!allowPartial) luaparse.parse(result, { luaVersion: '5.2', scope: true });
    return { source: result, changed: edits.filter(e => e.text).length };
  } catch { return unchanged; }
}
// unluac sometimes jumps into a synthetic loop whose first statement breaks:
//   if condition then goto lbl end
//   while true do do break end ::lbl:: BODY end
// When the jumping path and the non-jumping path have no intervening work,
// this is the same single entry into BODY guarded by a fresh local. We only
// return an edit if *all* remaining labels are valid; complex cross-loop
// structures remain untouched. This is not a general goto-to-loop conversion.
function applyGuardedLoopJumps(input, allowPartial) {
  const unchanged = { source: input, changed: 0 };
  if (Buffer.byteLength(input, 'utf8') > 1024 * 1024) return unchanged;
  let source = input, changed = 0, work = 0;
  try {
    for (let pass = 0; pass < 16; pass++) {
      luaparse.parse(source, { luaVersion: '5.2', ranges: true, wait: true });
      const tokens = [];
      for (;;) { const token = luaparse.lex(); if (token.type === 1) break; tokens.push(token); }
      const markers = [], byStart = new Map();
      for (let i = 0; i < tokens.length; i++) {
        const a = tokens[i], b = tokens[i + 1], c = tokens[i + 2];
        let marker;
        if (a.value === 'goto' && b?.type === 8) {
          marker = { kind: 'goto', name: b.value, start: a.range[0], end: b.range[1] }; i++;
        } else if (a.value === '::' && b?.type === 8 && c?.value === '::') {
          marker = { kind: 'label', name: b.value, start: a.range[0], end: c.range[1] }; i += 2;
        }
        if (!marker) continue;
        if (marker.end - marker.start < 6 || /[\r\n]/.test(source.slice(marker.start, marker.end)) || markers.length >= 512) return unchanged;
        markers.push(marker); byStart.set(marker.start, marker);
      }
      // Masking copies the source once per marker. Bound the cumulative work
      // across passes as well as each individual pass.
      const cost = source.length * markers.length;
      work += cost;
      if (!markers.length || cost > 32 * 1024 * 1024 || work > 64 * 1024 * 1024) break;
      let masked = source;
      for (const marker of [...markers].reverse())
        masked = masked.slice(0, marker.start) + 'do end' + ' '.repeat(marker.end - marker.start - 6) + masked.slice(marker.end);
      const ast = luaparse.parse(masked, { luaVersion: '5.2', ranges: true });
      const scopes = [], names = new Set();
      const makeScope = () => { const scope = { gotos: [], labels: [] }; scopes.push(scope); return scope; };
      const walkBlock = (body, parent, ownerIndex, kind, owner, scope) => {
        const block = { body, parent, ownerIndex, kind, owner };
        body.forEach((node, index) => visit(node, block, index, scope));
      };
      function visit(node, block, index, scope) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const child of node) visit(child, block, index, scope); return; }
        if (node.type === 'Identifier') names.add(node.name);
        const marker = node.type === 'DoStatement' && node.body.length === 0 && byStart.get(node.range?.[0]);
        if (marker) { scope[marker.kind === 'goto' ? 'gotos' : 'labels'].push({ ...marker, block, index }); return; }
        if (node.type === 'FunctionDeclaration') {
          visit(node.identifier, block, index, scope);
          visit(node.parameters, block, index, scope);
          const inner = makeScope();
          walkBlock(node.body, null, null, 'function', node, inner);
          return;
        }
        if (node.type === 'IfStatement') {
          for (const clause of node.clauses) {
            visit(clause.condition, block, index, scope);
            walkBlock(clause.body, block, index, 'if', node, scope);
          }
          return;
        }
        if (['DoStatement', 'WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement'].includes(node.type)) {
          for (const [key, child] of Object.entries(node)) if (key !== 'body' && key !== 'range') visit(child, block, index, scope);
          walkBlock(node.body, block, index, node.type, node, scope);
          return;
        }
        for (const [key, child] of Object.entries(node)) if (key !== 'range') visit(child, block, index, scope);
      }
      const root = makeScope(); walkBlock(ast.body, null, null, 'function', ast, root);
      const containsUnsafeControl = node => {
        if (!node || typeof node !== 'object') return false;
        if (Array.isArray(node)) return node.some(containsUnsafeControl);
        if (node.type === 'FunctionDeclaration') return false;
        if (node.type === 'BreakStatement' || byStart.has(node.range?.[0])) return true;
        return Object.entries(node).some(([key, child]) => key !== 'range' && containsUnsafeControl(child));
      };
      let edits = null;
      for (const scope of scopes) {
        for (const target of scope.labels) {
          const name = target.name, loopBlock = target.block, loop = loopBlock.owner;
          if (!/^lbl_\d+$/.test(name) || loopBlock.kind !== 'WhileStatement'
            || loop.condition?.type !== 'BooleanLiteral' || loop.condition.value !== true
            || target.index !== 1 || loopBlock.body[0]?.type !== 'DoStatement'
            || loopBlock.body[0].body.length !== 1 || loopBlock.body[0].body[0].type !== 'BreakStatement'
            || scope.labels.filter(label => label.name === name).length !== 1) continue;
          const jumps = scope.gotos.filter(jump => jump.name === name);
          if (jumps.length !== 1 || containsUnsafeControl(loopBlock.body.slice(2))) continue;
          const jump = jumps[0], outer = loopBlock.parent;
          let block = jump.block, index = jump.index;
          while (block && block !== outer && block.kind === 'if' && index === block.body.length - 1) {
            index = block.ownerIndex; block = block.parent;
          }
          if (block !== outer || index !== loopBlock.ownerIndex - 1) continue;
          const branch = outer.body[index];
          if (branch?.type !== 'IfStatement') continue;
          const bodyStart = loopBlock.body[0].range[0];
          // Do not discard comments or arbitrary tokens in the loop header.
          if (!/^while\s+true\s+do\s*$/.test(source.slice(loop.range[0], bodyStart))) continue;
          let flag = '__f77_enter';
          for (let n = 1; names.has(flag); n++) flag = `__f77_enter${n}`;
          edits = [
            { start: branch.range[0], end: branch.range[0], text: `local ${flag} = false; ` },
            { start: jump.start, end: jump.end, text: `${flag} = true` },
            { start: loop.range[0], end: bodyStart, text: `if ${flag} then\n` },
            { start: loopBlock.body[0].range[0], end: loopBlock.body[0].range[1], text: '' },
            { start: target.start, end: target.end, text: '' },
          ];
          break;
        }
        if (edits) break;
      }
      if (!edits) break;
      for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end))
        source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
      changed++;
    }
    if (!changed) return unchanged;
    // In particular, do not publish a partial repair if any other jump is
    // still invisible or crosses a local declaration.
    if (!allowPartial) luaparse.parse(source, { luaVersion: '5.2', scope: true });
    return { source, changed };
  } catch { return unchanged; }
}

// Partial edits stay private: a mixture of otherwise supported defects can only
// be accepted if the combined result resolves every label and parses in scope.
function repairSharedReturnJumps(source) { return applySharedReturnJumps(source, false); }
function repairGuardedLoopJumps(source) { return applyGuardedLoopJumps(source, false); }
function repairLabelScopeJumps(source) {
  const unchanged = { source, changed: 0 };
  const first = applySharedReturnJumps(source, true);
  const second = applyGuardedLoopJumps(first.source, true);
  const changed = first.changed + second.changed;
  if (!changed) return unchanged;
  try {
    luaparse.parse(second.source, { luaVersion: '5.2', scope: true });
    return { source: second.source, changed };
  } catch { return unchanged; }
}

module.exports = { repairSharedReturnJumps, repairGuardedLoopJumps, repairLabelScopeJumps };
