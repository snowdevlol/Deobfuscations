import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const literal=n=>['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(n?.type)||(n?.type==='UnaryExpression'&&n.operator==='-'&&n.argument?.type==='NumericLiteral');
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// Pure, uncaptured writes overwritten in the same straight-line block are
// dead even if every former read has already been inlined by another pass.
export function removeOverwrittenLiterals(ast,bindings,source) {
  const changes=[];const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i<block.body.length;i++) {
      const st=block.body[i];if(!one(st))continue;
      const target=st.variables[0],s=sym(target),value=st.init[0];
      if(!s||s.captured||!generated.test(target.name)||!literal(value))continue;
      let dead=false;
      for(let j=i+1;j<block.body.length;j++) {
        const next=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(next.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=next.range[0]&&r.location.end<=next.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){dead=one(next)&&sym(next.variables[0])===s;break;}
      }
      if(!dead||(ast.comments??[]).some(c=>c.range[0]<st.range[1]&&c.range[1]>st.range[0]))continue;
      const line=source.lastIndexOf('\n',st.range[0]-1)+1,end=source.indexOf('\n',st.range[1]);
      if(!/^[\t ]*$/.test(source.slice(line,st.range[0]))||!/^\s*$/.test(source.slice(st.range[1],end<0?source.length:end)))continue;
      changes.push({block,index:i,edit:{start:line,end:end<0?source.length:end+1,text:''}});
    }
  });
  for(const x of [...changes].reverse())x.block.body.splice(x.index,1);
  return changes;
}
