import {walk} from './ast.js';
import {blockLiveness} from './psu-liveness52.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// An uncaptured receiver loaded immediately before a field store need not be
// a register when its value is dead after the store. The receiver expression
// remains evaluated exactly once before the right-hand side.
export function inlineFieldReceivers(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,blockDead=blockLiveness(ast,bindings);
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a)||!one(b))continue;
      const target=a.variables[0],receiver=a.init[0],field=b.variables[0],s=sym(target);
      if(!s||s.captured||!generated.test(target.name)||!['Identifier','MemberExpression','IndexExpression','CallExpression'].includes(receiver.type)||
        field.type!=='MemberExpression'||field.indexer!=='.'||sym(field.base)!==s)continue;
      // A bare local receiver may be read again by Lua's field-store
      // bytecode after the RHS executes. Do not substitute it if a called
      // closure could reassign the binding (or if it is a global lookup).
      if(receiver.type==='Identifier') {
        const base=sym(receiver);
        if(!base||(base.captured&&base.references.some(r=>r.role==='write'&&r.functionId!==base.ownerFunction)))continue;
      }
      let unsafe=false;walk(b.init[0],n=>{if(n.type==='Identifier'&&sym(n)===s)unsafe=true;});
      if(unsafe)continue;
      let killed=false;
      for(let j=i+2;j<block.body.length;j++) {
        const st=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){killed=one(st)&&sym(st.variables[0])===s;break;}
      }
      if(!killed&&!blockDead(block,i+1,s))continue;
      if((ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],field.base.range[0])+source.slice(...receiver.range)+source.slice(field.base.range[1],b.range[1]);
      changes.push({block,index:i,field,receiver,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  });
  changes.sort((a,b)=>a.edit.start-b.edit.start||b.edit.end-a.edit.end);
  const selected=[];let end=-1;
  for(const x of changes)if(x.edit.start>=end){selected.push(x);end=x.edit.end;}
  for(const x of [...selected].reverse()){x.field.base=x.receiver;x.block.body.splice(x.index,1);}
  return selected;
}
