import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
// A callable held by a dead register can be used directly in the following
// local initializer or call statement. Restrict to outer function bodies with no goto/labels:
// earlier reads cannot be revisited from after the removed write.
export function inlineFinalCallable(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,functions=[ast];
  walk(ast,n=>{if(n.type==='FunctionDeclaration')functions.push(n);});
  const hasJump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(hasJump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&hasJump(v));
  };
  for(const fn of functions) {
    if(hasJump(fn.body))continue;
    for(let i=0;i+1<fn.body.length;i++) {
      const a=fn.body[i],b=fn.body[i+1];
      if(a.type!=='AssignmentStatement'||a.variables.length!==1||a.init.length!==1)continue;
      const call=b.type==='CallStatement'?b.expression:b.type==='LocalStatement'&&b.variables.length===1&&b.init.length===1?b.init[0]:null;
      const target=a.variables[0],value=a.init[0],s=sym(target);
      if(!s||s.captured||!generated.test(target.name)||!['Identifier','MemberExpression','IndexExpression'].includes(value.type)||
        call?.type!=='CallExpression'||sym(call.base)!==s)continue;
      let dead=!s.references.some(r=>r.location.start>=b.range[1]);
      if(!dead)for(let j=i+2;j<fn.body.length;j++) {
        const st=fn.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){dead=st.type==='AssignmentStatement'&&st.variables.length===1&&st.init.length===1&&sym(st.variables[0])===s;break;}
      }
      if(!dead)continue;
      let unsafe=false;
      for(const arg of call.arguments)walk(arg,n=>{if(n.type==='Identifier'&&sym(n)===s)unsafe=true;});
      if(unsafe||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],call.base.range[0])+source.slice(...value.range)+source.slice(call.base.range[1],b.range[1]);
      changes.push({fn,index:i,call,value,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  }
  for(const x of [...changes].reverse()){x.call.base=x.value;x.fn.body.splice(x.index,1);}
  return changes;
}

// For a final, uncaptured register, compose a preceding producer with an
// adjacent local field lookup. The lookup and producer retain their order.
export function inlineFinalReceiver(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null,functions=[ast];
  walk(ast,n=>{if(n.type==='FunctionDeclaration')functions.push(n);});
  const hasJump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(hasJump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&hasJump(v));
  };
  for(const fn of functions) {
    if(hasJump(fn.body))continue;
    for(let i=0;i+1<fn.body.length;i++) {
      const a=fn.body[i],b=fn.body[i+1];
      if(a.type!=='AssignmentStatement'||a.variables.length!==1||a.init.length!==1||b.type!=='LocalStatement'||b.variables.length!==1||b.init.length!==1)continue;
      const value=a.init[0],s=sym(a.variables[0]),field=b.init[0];
      if(!s||s.captured||!generated.test(a.variables[0].name)||!['Identifier','MemberExpression','IndexExpression','CallExpression'].includes(value.type)||
        field.type!=='MemberExpression'||field.indexer!=='.'||sym(field.base)!==s)continue;
      let dead=!s.references.some(r=>r.location.start>=b.range[1]);
      if(!dead)for(let j=i+2;j<fn.body.length;j++) {
        const st=fn.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){dead=st.type==='AssignmentStatement'&&st.variables.length===1&&st.init.length===1&&sym(st.variables[0])===s;break;}
      }
      if(!dead||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],field.base.range[0])+source.slice(...value.range)+source.slice(field.base.range[1],b.range[1]);
      changes.push({fn,index:i,field,value,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  }
  for(const x of [...changes].reverse()){x.field.base=x.value;x.fn.body.splice(x.index,1);}
  return changes;
}
