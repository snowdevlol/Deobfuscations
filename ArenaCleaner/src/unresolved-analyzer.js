import {walk,isLabel} from './ast.js';
const marker=/^(?:unresolved_\d+|UNKNOWN_(?:VALUE|CALL|ENV)(?:_\w+)?)$/i;
const LIMIT=10000;
// Syntactic may-dependencies, not a proof of reaching definitions or taint.
// No propagation through calls, heap fields, parameters, or closures is claimed.
export function analyzeUnresolved(ast,bindings) {
  const edges=[],consumers=[],sources=new Map(),seenEdges=new Set();let visited=0,truncated=false;
  function id(node) {const sym=bindings.nodeSymbol.get(node);return sym?`s${sym.id}`:`g:${node.name}`;}
  for(const sym of bindings.symbols) if(marker.test(sym.name)) sources.set(`s${sym.id}`,{id:`s${sym.id}`,name:sym.name,declaration:sym.declaration});
  for(const ref of bindings.references) if(ref.symbol===null&&marker.test(ref.name)) sources.set(`g:${ref.name}`,{id:`g:${ref.name}`,name:ref.name,declaration:null});
  if(!sources.size) return {sources:[],dependencies:[],impacts:[],truncated:false,scope:'Syntactic possible dependencies; not reaching-definitions, runtime taint, or interprocedural analysis; control-flow impacts are syntactic only.'};
  function identifiers(root,cb) {
    const stack=[[root,null,null]];
    while(stack.length){
      if(++visited>100000){truncated=true;return;}
      const [n,p,k]=stack.pop();if(!n||typeof n!=='object')continue;
      if(Array.isArray(n)){for(const v of n)stack.push([v,p,k]);continue;}
      if(n.type==='FunctionDeclaration')continue;
      if(n.type==='Identifier'&&!isLabel(p,k))cb(n);
      for(const [key,v] of Object.entries(n))if(!['loc','range','comments','globals','tokens'].includes(key)&&v&&typeof v==='object')stack.push([v,n,key]);
    }
  }
  function addEdge(from,to,location) {
    const key=from+'>'+to;if(from===to||seenEdges.has(key))return;
    if(edges.length>=LIMIT){truncated=true;return;}seenEdges.add(key);edges.push({from,to,location});
  }
  walk(ast,n=>{
    if(truncated)return;
    if(n.type==='LocalStatement'||n.type==='AssignmentStatement') {
      const targets=n.variables.filter(v=>v.type==='Identifier').map(id);
      if(targets.length) identifiers(n.init,node=>{for(const target of targets){addEdge(id(node),target,n.loc.start);if(truncated)break;}});
    }
    const condition = ['IfClause','ElseifClause','WhileStatement','RepeatStatement'].includes(n.type) ? n.condition :
      n.type==='ForNumericStatement' ? [n.start,n.end,n.step] : n.type==='ForGenericStatement' ? n.iterators : null;
    let expressions,kind;
    if(n.type==='ReturnStatement') {kind='return';expressions=n.arguments;}
    else if(['CallExpression','TableCallExpression','StringCallExpression'].includes(n.type)) {kind='call';expressions=n;}
    else if(condition) {kind='control-flow';expressions=condition;}
    if(kind) identifiers(expressions,node=>{
      if(consumers.length>=LIMIT){truncated=true;return;}
      consumers.push({id:id(node),kind,line:n.loc.start.line,column:n.loc.start.column,functionId:bindings.nodeReference.get(node)?.functionId??null});
    });
  });
  const refsById=new Map();for(const r of bindings.references){const key=r.symbol===null?`g:${r.name}`:`s${r.symbol}`;if(!refsById.has(key))refsById.set(key,[]);if(refsById.get(key).length<1000)refsById.get(key).push({role:r.role,location:r.location,functionId:r.functionId});else truncated=true;}
  const reachable=new Set(sources.keys()),queue=[...reachable],adj=new Map();
  for(const edge of edges){if(!adj.has(edge.from))adj.set(edge.from,[]);adj.get(edge.from).push(edge.to);}
  for(let i=0;i<queue.length;i++)for(const target of adj.get(queue[i])??[])if(!reachable.has(target)){reachable.add(target);queue.push(target);}
  return {sources:[...sources.values()].slice(0,1000).map(s=>({...s,uses:refsById.get(s.id)??[],reason:'No value can be inferred from this marker alone.',candidates:[]})),
    dependencies:edges.filter(e=>reachable.has(e.from)), impacts:consumers.filter(c=>reachable.has(c.id)),truncated:truncated||sources.size>1000,
    scope:'Syntactic possible dependencies; not reaching-definitions, runtime taint, or interprocedural analysis; control-flow impacts are syntactic only.'};
}
