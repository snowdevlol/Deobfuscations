'use strict';
// A lexical local-function binding that is never reassigned is truthy whenever
// it can be read, including recursively within its own body. Removing `or nil`
// for that specific binding preserves false/nil behavior for every other value.
const { Parser, analyze, lex } = require('../ClydeDecomplier');
function simplifyFunctionFallbacks(source) {
  const tokens = lex(source), at = new Map(tokens.map((t,i) => [t.start,i]));
  const chunk = new Parser(source).parseChunk();
  const info = analyze(chunk);
  const signature = tree => {
    const refs = [], pending = [tree];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (let i=node.length-1; i>=0; i--) pending.push(node[i]); continue; }
      if (node.type === 'Name') refs.push(node._b ? ['local',node._b.id,!!node._isWrite] : ['global',node.name,!!node._isWrite]);
      const entries = Object.entries(node).filter(([k,v]) => k[0] !== '_' && v && typeof v === 'object');
      for (let i=entries.length-1;i>=0;i--) pending.push(entries[i][1]);
    }
    return JSON.stringify(refs);
  };
  const oldRefs=signature(chunk), oldBindings=JSON.stringify(info.bindings.map(b=>[b.id,b.kind]));
  const edits=[], pending=[{node:chunk,parent:null,grand:null}];
  while (pending.length) {
    const {node,parent,grand}=pending.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const n of node) pending.push({node:n,parent,grand}); continue; }
    if (node.type === 'Binary' && node.op === 'or' && node.r.type === 'Nil' && node.l.type === 'Name' &&
        node.l._b?.kind === 'func' && node.l._b.writes.length === 0) {
      const i=at.get(node.l._pos), a=tokens[i], op=tokens[i+1], nil=tokens[i+2];
      if (a && op?.value === 'or' && nil?.value === 'nil') {
        let start=a.start,end=nil.end;
        // `(f or nil)(...)` can be written naturally as `f(...)`; no other
        // precedence or multi-result contexts are modified.
        if (parent?.type === 'Paren' && grand?.type === 'Call' && grand.fn === parent &&
            tokens[i-1]?.value === '(' && tokens[i+3]?.value === ')') {
          start=tokens[i-1].start; end=tokens[i+3].end;
        }
        const removed=source.slice(start,end);
        if (!removed.includes('--')) edits.push({start,end,text:node.l.name});
      }
    }
    for (const [key,value] of Object.entries(node)) if (key[0] !== '_' && value && typeof value === 'object')
      pending.push({node:value,parent:node,grand:parent});
  }
  if (!edits.length) return {output:source, simplified:0};
  let output=source;
  for (const e of edits.sort((a,b)=>b.start-a.start)) output=output.slice(0,e.start)+e.text+output.slice(e.end);
  const after=new Parser(output).parseChunk(), infoAfter=analyze(after);
  if (oldBindings !== JSON.stringify(infoAfter.bindings.map(b=>[b.id,b.kind])) || oldRefs !== signature(after))
    throw new Error('function fallback cleanup changed lexical bindings');
  return {output, simplified:edits.length};
}
module.exports = {simplifyFunctionFallbacks};
