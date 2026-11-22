import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
// Replace a snapshot of one local used as an immediately following call
// argument. Evaluation before the argument must be side-effect free; an
// uncaptured temporary is removed only if killed before further reads.
export function inlineLocalArgumentAliases(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const outer=new Set([ast]);walk(ast,n=>{if(n.type==='FunctionDeclaration')outer.add(n);});
  const hasJump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(hasJump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&hasJump(v));
  };
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a))continue;
      const s=sym(a.variables[0]),original=a.init[0],from=sym(original);
      if(!s||s.captured||!generated.test(a.variables[0].name)||!from||from===s)continue;
      const call=b.type==='CallStatement'?b.expression:one(b)&&sym(b.variables[0])?b.init[0]:null;
      if(call?.type!=='CallExpression'||!sym(call.base)||sym(call.base)===s)continue;
      const indices=[];call.arguments.forEach((arg,index)=>{if(sym(arg)===s)indices.push(index);});
      if(indices.length!==1)continue;
      const at=indices[0],arg=call.arguments[at];
      if(call.arguments.slice(0,at).some(n=>!sym(n)&&!['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(n.type)))continue;
      const inCall=s.references.filter(r=>r.location&&r.location.start>=b.range[0]&&r.location.end<=b.range[1]);
      if(inCall.some(r=>r.role==='read'&&r.node!==arg))continue;
      let killed=one(b)&&sym(b.variables[0])===s;
      if(!killed)for(let j=i+2;j<block.body.length;j++) {
        const st=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(refs.some(r=>r.role==='read'))break;
        if(refs.some(r=>r.role==='write')){killed=one(st)&&sym(st.variables[0])===s;break;}
      }
      if(!killed&&outer.has(block)&&!hasJump(block.body)&&!s.references.some(r=>r.location.start>=b.range[1]))killed=true;
      if(!killed||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],arg.range[0])+source.slice(...original.range)+source.slice(arg.range[1],b.range[1]);
      changes.push({block,index:i,call,at,original,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  });
  for(const x of [...changes].reverse()){x.call.arguments[x.at]=x.original;x.block.body.splice(x.index,1);}
  return changes;
}
