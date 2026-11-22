import {walk} from './ast.js';
import {blockLiveness} from './psu-liveness52.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// Inline an explicit value into the immediately following field store only
// when the receiver cannot be changed during evaluation and the register is killed
// before any further use or control-flow boundary.
export function inlineResultStores(ast, bindings, source) {
  const changes=[];const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,blockDead=blockLiveness(ast,bindings);
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a)||!one(b))continue;
      const target=a.variables[0],result=a.init[0],field=b.variables[0],ref=b.init[0],s=sym(target),base=sym(field.base);
      if(!s||s.captured||!generated.test(target.name)||!['CallExpression','Identifier','MemberExpression','IndexExpression','NumericLiteral','StringLiteral','BooleanLiteral','NilLiteral','UnaryExpression'].includes(result.type)||
        field.type!=='MemberExpression'||field.indexer!=='.'||!base||(base.captured&&base.references.some(r=>r.role==='write'&&r.functionId!==base.ownerFunction))||base===s||sym(ref)!==s)continue;
      let killed=false;
      for(let j=i+2;j<block.body.length;j++) {
        const st=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(x=>x.location&&x.location.start>=st.range[0]&&x.location.end<=st.range[1]);
        if(refs.some(x=>x.role==='read'))break;
        if(refs.some(x=>x.role==='write')){killed=one(st)&&sym(st.variables[0])===s;break;}
      }
      if(!killed&&!blockDead(block,i+1,s))continue;
      const start=a.range[0],end=b.range[1];
      if((ast.comments??[]).some(c=>c.range[0]<end&&c.range[1]>start))continue;
      const text=source.slice(b.range[0],ref.range[0])+source.slice(...result.range)+source.slice(ref.range[1],b.range[1]);
      changes.push({block,index:i,b,result,edit:{start,end,text}});i++;
    }
  });
  for(const x of [...changes].reverse()){x.b.init[0]=x.result;x.block.body.splice(x.index,1);}
  return changes;
}

// Merge a callable lookup into an immediately following property-store call.
// The field receiver must be stable across lookup/call and the temporary must
// be dead after the store. This keeps argument and lookup evaluation order.
export function inlineCallableStores(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,blockDead=blockLiveness(ast,bindings);
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a)||!one(b))continue;
      const target=a.variables[0],value=a.init[0],field=b.variables[0],call=b.init[0],s=sym(target),base=sym(field.base);
      if(!s||s.captured||!generated.test(target.name)||!['Identifier','MemberExpression','IndexExpression'].includes(value.type)||
        field.type!=='MemberExpression'||field.indexer!=='.'||!base||base===s||
        (base.captured&&base.references.some(r=>r.role==='write'&&r.functionId!==base.ownerFunction))||
        call.type!=='CallExpression'||sym(call.base)!==s)continue;
      let unsafe=false;for(const arg of call.arguments)walk(arg,n=>{if(n.type==='Identifier'&&sym(n)===s)unsafe=true;});
      if(unsafe)continue;
      let killed=false;
      for(let j=i+2;j<block.body.length;j++) {
        const st=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){killed=one(st)&&sym(st.variables[0])===s;break;}
      }
      if((!killed&&!blockDead(block,i+1,s))||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],call.base.range[0])+source.slice(...value.range)+source.slice(call.base.range[1],b.range[1]);
      changes.push({block,index:i,call,value,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  });
  for(const x of [...changes].reverse()){x.call.base=x.value;x.block.body.splice(x.index,1);}
  return changes;
}
