'use strict';
// Attach warnings to safely located statements in the *final* output, after
// renaming. Comments are advisory, never a claim of a definite runtime error.
// Never edit code, strings, directives or long comments; if a location or
// parser cannot be trusted, keep the unannotated output and CLI review.
const luaparse = require('luaparse');
const { reviewLift, MAX_REVIEW_BYTES } = require('./review');
const { lex } = require('../ClydeDecomplier');
const { validateLift } = require('./inner_vm/validate');

function annotateReview(source, allowedCodes = null) {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > MAX_REVIEW_BYTES)
    return { output: source, count: 0 };
  try {
    const review = reviewLift(source);
    if (!review.available) return { output: source, count: 0 };
    const allowed = new Set(allowedCodes || review.codes);
    const fieldAt = new Map((review.fields || []).map(f => [f.offset, f]));
    const ast = luaparse.parse(source, { luaVersion: '5.3', scope: true, ranges: true, locations: true });
    const lines = new Map(), lineStarts = [0];
    for (let i=0; i<source.length; i++) if (source[i] === '\n') lineStarts.push(i+1);
    const statementAnchor = (node, fallback) => {
      if (!node?.range || !node.loc) return fallback;
      const pos = lineStarts[node.loc.start.line - 1];
      const indent = source.slice(pos, node.range[0]);
      return /^[\t ]*$/.test(indent) ? {pos,indent} : fallback;
    };
    const stack = [{node:ast, anchor:null}];
    const add = (anchor, message) => {
      if (!anchor) return;
      let item = lines.get(anchor.pos);
      if (!item) { item = { ...anchor, messages:new Set() }; lines.set(anchor.pos, item); }
      if (item.messages.size < 4) item.messages.add(message);
    };
    while (stack.length) {
      let {node, anchor} = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) {
        if (allowed.has('stalled')) for (let i=0; i+1<node.length; i++) {
          const decl=node[i], loop=node[i+1];
          if (decl?.type !== 'LocalStatement' || decl.variables?.length !== 1 || decl.init?.length !== 1 ||
              decl.init[0].type !== 'NumericLiteral' || loop?.type !== 'WhileStatement' ||
              loop.condition?.type !== 'BooleanLiteral' || loop.condition.value !== true || loop.body?.length !== 1) continue;
          const first=loop.body[0]?.type === 'IfStatement' && loop.body[0].clauses?.[0], cond=first?.condition;
          const isState=x=>x?.type === 'Identifier' && x.name === decl.variables[0].name && x.isLocal === true;
          const isValue=x=>x?.type === 'NumericLiteral' && x.value === decl.init[0].value;
          if (first && !first.body?.length && cond?.type === 'BinaryExpression' && cond.operator === '==' &&
              ((isState(cond.left) && isValue(cond.right)) || (isValue(cond.left) && isState(cond.right))))
            add(statementAnchor(loop,anchor), 'possible stalled dispatcher; initial branch is empty');
        }
        for (const child of node) stack.push({node:child,anchor}); continue;
      }
      if ((/Statement$/.test(node.type || '') || node.type === 'FunctionDeclaration') && node.range) {
        anchor = statementAnchor(node,anchor);
      }
      if (node.type === 'Identifier' && node.range) {
        const field = fieldAt.get(node.range[0]);
        if (field && allowed.has('field')) add(anchor, `possible missing field ${field.name}.${field.field}; may be intentional or supplied dynamically`);
        if (allowed.has('stack') && node.isLocal !== undefined && /^__stack\d+$/.test(node.name))
          add(anchor, `recovered stack placeholder ${node.name} may not preserve its value`);
        if (allowed.has('undefined') && node.isLocal === false && /^[vptl]\d+$/.test(node.name))
          add(anchor, `generated global ${node.name} has no recovered local declaration`);
      }
      for (const [key,value] of Object.entries(node)) {
        if (key === 'globals' || key === 'comments' || key === 'loc' || key === 'range') continue;
        if (value && typeof value === 'object') stack.push({node:value,anchor});
      }
    }
    if (!lines.size) return { output:source, count:0 };
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    let output=source, count=0;
    // Limit annotations to avoid flooding or unbounded work on hostile input.
    for (const item of [...lines.values()].sort((a,b)=>a.pos-b.pos).slice(0,20).reverse()) {
      const notes=[...item.messages].sort().map(m => item.indent + '-- Clyde review: ' + m + '.' + eol).join('');
      if (output.slice(0,item.pos).endsWith(notes)) continue;
      output=output.slice(0,item.pos)+notes+output.slice(item.pos); count += item.messages.size;
    }
    const tokenPairs = s => lex(s).filter(t => t.type !== 'eof').map(t=>[t.type,t.value]);
    if (JSON.stringify(tokenPairs(source)) !== JSON.stringify(tokenPairs(output)) || !validateLift(output).ok)
      return {output:source,count:0};
    return {output,count};
  } catch (_) { return { output:source, count:0 }; }
}
module.exports = { annotateReview };
