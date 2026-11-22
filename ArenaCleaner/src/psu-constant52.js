import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
// Propagate a single immutable primitive written in an outer function body.
// The declaration dominates every use because the containing function has no
// jumps, the assignment is at body level and all reads occur afterwards.
// Only simple use positions are supported; nothing is evaluated here.
export function inlineDominatingConstants(ast,bindings,source) {
  const edits=[],removals=[],parents=new WeakMap(),functions=[ast];
  walk(ast,(n,p,k)=>{parents.set(n,{parent:p,key:k});if(n.type==='FunctionDeclaration')functions.push(n);});
  const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const jumps=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(jumps);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&jumps(v));
  };
  const supports=({parent:p,key:k})=>
    ((p?.type==='AssignmentStatement'||p?.type==='LocalStatement')&&k==='init')||
    (p?.type==='CallExpression'&&k==='arguments')||(p?.type==='ReturnStatement'&&k==='arguments')||
    (p?.type==='ForNumericStatement'&&['start','end','step'].includes(k));
  for(const fn of functions) {
    if(jumps(fn.body))continue;
    const declarations=new Set(fn.body.filter(n=>n.type==='LocalStatement'&&!n.init.length).flatMap(n=>n.variables));
    for(let i=0;i<fn.body.length;i++) {
      const st=fn.body[i];if(st.type!=='AssignmentStatement'||st.variables.length!==1||st.init.length!==1)continue;
      const target=st.variables[0],s=sym(target),value=st.init[0];
      if(!s||s.captured||!generated.test(target.name)||!declarations.has(s.node)||!['NumericLiteral','BooleanLiteral','NilLiteral'].includes(value.type))continue;
      const refs=s.references,writes=refs.filter(r=>r.role==='write'),reads=refs.filter(r=>r.role==='read');
      if(writes.length!==1||writes[0].node!==target||!reads.length||reads.some(r=>!r.location||r.location.start<st.range[1]||!supports(parents.get(r.node))))continue;
      const line=source.lastIndexOf('\n',st.range[0]-1)+1,end=source.indexOf('\n',st.range[1]);
      if(!/^[\t ]*$/.test(source.slice(line,st.range[0]))||!/^\s*$/.test(source.slice(st.range[1],end<0?source.length:end)))continue;
      for(const r of reads) {
        const {parent,key}=parents.get(r.node),container=parent[key];
        edits.push({start:r.node.range[0],end:r.node.range[1],text:source.slice(...value.range)});
        if(Array.isArray(container))container[container.indexOf(r.node)]=value;else parent[key]=value;
      }
      edits.push({start:line,end:end<0?source.length:end+1,text:''});removals.push({fn,index:i});
    }
  }
  for(const x of [...removals].reverse())x.fn.body.splice(x.index,1);
  return edits;
}
