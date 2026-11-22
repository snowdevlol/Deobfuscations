import {walk} from './ast.js';

// Prove a register's value is dead after a statement even at a block boundary.
// This is deliberately stricter than general CFG liveness: every reference must
// be in this one block, its first access must be a plain direct-body write,
// there must be no later references, and the containing function cannot have
// goto/labels. Therefore re-entering a branch or loop must overwrite it before
// reading it. Captured locals are never eligible.
export function blockLiveness(ast,bindings) {
  const parents=new WeakMap(),jumpCache=new WeakMap();
  walk(ast,(node,parent)=>parents.set(node,parent));
  const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  function jumps(node) {
    if(!node||typeof node!=='object')return false;
    if(Array.isArray(node))return node.some(jumps);
    if(node.type==='FunctionDeclaration')return false;
    if(node.type==='GotoStatement'||node.type==='LabelStatement')return true;
    return Object.entries(node).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&jumps(v));
  }
  function owner(block) {
    let n=block;while(n&&n.type!=='FunctionDeclaration'&&n.type!=='Chunk')n=parents.get(n);
    return n;
  }
  return function deadAfter(block,lastIndex,s) {
    if(!s||s.kind!=='local'||s.captured||!Array.isArray(block.body)||!block.body.length||!block.body[lastIndex])return false;
    const fn=owner(block);if(!fn)return false;
    if(!jumpCache.has(fn))jumpCache.set(fn,jumps(fn.body));
    if(jumpCache.get(fn))return false;
    const first=block.body[0].range[0],end=block.body.at(-1).range[1],boundary=block.body[lastIndex].range[1];
    const refs=s.references;
    if(!refs.length||refs.some(r=>!r.location||r.functionId!==s.ownerFunction||r.location.start<first||r.location.end>end||r.location.start>=boundary))return false;
    const earliest=refs.reduce((a,b)=>a.location.start<b.location.start?a:b);
    const statement=block.body.find(n=>n.range[0]<=earliest.location.start&&earliest.location.end<=n.range[1]);
    if(statement?.type!=='AssignmentStatement'||statement.variables.length!==1||statement.init.length!==1||sym(statement.variables[0])!==s||earliest.node!==statement.variables[0])return false;
    if(refs.some(r=>r.role==='read'&&r.location.start>=statement.range[0]&&r.location.end<=statement.range[1]))return false;
    return true;
  };
}
