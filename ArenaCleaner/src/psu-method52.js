import {walk} from './ast.js';

// Collapse unluac's alias/lookup/invoke SELF sequence without guessing the
// method name or arguments. A reused alias is removed only when a subsequent
// unconditional write kills it before any read or control-flow boundary.
export function recoverReusedMethods(ast, bindings, source) {
  const changes=[];
  const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
  const sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const reg=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+2<block.body.length;i++) {
      const [alias,lookup,invoke]=block.body.slice(i,i+3);
      if(![alias,lookup,invoke].every(one))continue;
      const a=alias.variables[0],r=alias.init[0],m=lookup.init[0],c=invoke.init[0],as=sym(a),rs=sym(r);
      if(!as||!rs||as===rs||as.captured||rs.captured||!reg.test(a.name)||!reg.test(r.name)||
        sym(lookup.variables[0])!==rs||m.type!=='MemberExpression'||m.indexer!=='.'||sym(m.base)!==rs||
        sym(invoke.variables[0])!==rs||c.type!=='CallExpression'||sym(c.base)!==rs||!c.arguments.length||sym(c.arguments[0])!==as)continue;
      let unsafe=false;for(const arg of c.arguments.slice(1))walk(arg,n=>{if(n.type==='Identifier'&&(sym(n)===as||sym(n)===rs))unsafe=true;});
      if(unsafe)continue;
      const start=alias.range[0],end=invoke.range[1];
      if((ast.comments??[]).some(x=>x.range[0]<end&&x.range[1]>start))continue;
      if(!/^\s*\(\s*$/.test(source.slice(c.base.range[1],c.arguments[0].range[0])))continue;
      let rest=source.slice(c.arguments[0].range[1],c.range[1]);
      if(c.arguments.length>1){if(!/^\s*,/.test(rest))continue;rest=rest.replace(/^\s*,\s*/,'');}
      else {if(!/^\s*\)$/.test(rest))continue;rest=')';}
      let removeAlias=false;
      if(as.references.length===2)removeAlias=true;
      else for(let j=i+3;j<block.body.length;j++) {
        const s=block.body[j];
        if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(s.type))break;
        const refs=as.references.filter(x=>x.location&&x.location.start>=s.range[0]&&x.location.end<=s.range[1]);
        if(refs.some(x=>x.role==='read'))break;
        if(refs.some(x=>x.role==='write')) {
          removeAlias=one(s)&&sym(s.variables[0])===as;break;
        }
      }
      const methodText=source.slice(invoke.range[0],c.base.range[0])+source.slice(...r.range)+':'+m.identifier.name+'('+rest+source.slice(c.range[1],invoke.range[1]);
      const text=(removeAlias?'':source.slice(...alias.range)+'\n')+methodText;
      changes.push({block,index:i,alias,lookup,invoke,m,c,r,removeAlias,edit:{start,end,text}});i+=2;
    }
  });
  for(const x of [...changes].reverse()) {
    x.m.base=x.r;x.m.indexer=':';x.c.base=x.m;x.c.arguments.shift();
    x.block.body.splice(x.index,2,...(x.removeAlias?[]:[x.alias]));
  }
  return changes;
}

// Recover SELF when the receiver alias is written immediately before a call
// on the original receiver, even if the call result is stored elsewhere.
export function recoverDirectReceiverMethods(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a))continue;
      const alias=a.variables[0],receiver=a.init[0],as=sym(alias),rs=sym(receiver);
      if(!as||as.captured||!rs||as===rs||!/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/.test(alias.name))continue;
      let call=null;
      if(b.type==='CallStatement')call=b.expression;
      else if(one(b)) {
        const target=b.variables[0];
        if(target.type!=='Identifier'&&!(target.type==='MemberExpression'&&target.base.type==='Identifier'&&sym(target.base)))continue;
        call=b.init[0];
      } else continue;
      if(call?.type!=='CallExpression'||call.base?.type!=='MemberExpression'||call.base.indexer!=='.'||sym(call.base.base)!==rs||
         !call.arguments.length||sym(call.arguments[0])!==as)continue;
      const refs=as.references.filter(r=>r.location&&r.location.start>=b.range[0]&&r.location.end<=b.range[1]);
      if(refs.some(r=>r.role==='read'&&r.node!==call.arguments[0])||refs.some(r=>r.role==='write'))continue;
      if((ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      if(!/^\s*\(\s*$/.test(source.slice(call.base.range[1],call.arguments[0].range[0])))continue;
      let rest=source.slice(call.arguments[0].range[1],call.range[1]);
      if(call.arguments.length>1){if(!/^\s*,/.test(rest))continue;rest=rest.replace(/^\s*,\s*/,'');}
      else {if(!/^\s*\)$/.test(rest))continue;rest=')';}
      let remove=as.references.length===2;
      if(!remove)for(let j=i+2;j<block.body.length;j++) {
        const st=block.body[j];if(!['AssignmentStatement','LocalStatement','CallStatement'].includes(st.type))break;
        const rs=as.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
        if(rs.some(r=>r.role==='read'))break;
        if(rs.some(r=>r.role==='write')){remove=one(st)&&sym(st.variables[0])===as;break;}
      }
      const method=call.base.identifier.name;
      const callText=source.slice(b.range[0],call.base.range[0])+source.slice(...receiver.range)+':'+method+'('+rest+source.slice(call.range[1],b.range[1]);
      changes.push({block,index:i,a,call,member:call.base,remove,edit:{start:a.range[0],end:b.range[1],text:(remove?'':source.slice(...a.range)+'\n')+callText}});i++;
    }
  });
  for(const x of [...changes].reverse()) {
    x.member.indexer=':';x.call.arguments.shift();
    x.block.body.splice(x.index,x.remove?1:0);
  }
  return changes;
}
