import {walk} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+|windowRegister\d*)$/;
// Reconstruct the unluac SELF pattern only for an adjacent, fully bound
// result-producing call. All remaining arguments retain their exact text,
// parentheses, order and multi-return behavior. The receiver alias must have
// no other reads/writes and neither temporary may be captured.
export function recoverMethodCalls(ast,bindings,source) {
  const changes=[];
  const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+3<block.body.length;i++) {
      const [setup,alias,lookup,invoke]=block.body.slice(i,i+4);
      if(![setup,alias,lookup,invoke].every(one))continue;
      const reg=setup.variables[0],receiver=setup.init[0],tmp=alias.variables[0],aliasValue=alias.init[0];
      if(reg.type!=='Identifier'||!generated.test(reg.name)||reg.isLocal!==true||receiver.type!=='Identifier'||
         tmp.type!=='Identifier'||tmp.isLocal!==true||aliasValue.type!=='Identifier')continue;
      const r=bindings.nodeSymbol.get(reg),t=bindings.nodeSymbol.get(tmp),recv=bindings.nodeSymbol.get(receiver);
      if(!r||!t||r===t||recv===r||recv===t||r.captured||t.captured||bindings.nodeSymbol.get(aliasValue)!==r)continue;
      const member=lookup.init[0],call=invoke.init[0];
      if(bindings.nodeSymbol.get(lookup.variables[0])!==r||member.type!=='MemberExpression'||member.indexer!=='.'||member.base.type!=='Identifier'||bindings.nodeSymbol.get(member.base)!==r||
         bindings.nodeSymbol.get(invoke.variables[0])!==r||call.type!=='CallExpression'||call.base.type!=='Identifier'||bindings.nodeSymbol.get(call.base)!==r||!call.arguments.length||
         call.arguments[0].type!=='Identifier'||bindings.nodeSymbol.get(call.arguments[0])!==t)continue;
      if(t.references.length!==2||!t.references.some(x=>x.node===tmp&&x.role==='write')||!t.references.some(x=>x.node===call.arguments[0]&&x.role==='read'))continue;
      let unsafe=false;
      for(const arg of call.arguments.slice(1))walk(arg,node=>{if(node.type==='Identifier'&&[r,t].includes(bindings.nodeSymbol.get(node)))unsafe=true;});
      if(unsafe)continue;
      const start=setup.range[0],end=invoke.range[1];
      if((ast.comments??[]).some(comment=>comment.range[0]<end&&comment.range[1]>start))continue;
      const first=call.arguments[0],before=source.slice(call.base.range[1],first.range[0]);
      if(!/^\s*\(\s*$/.test(before))continue;
      let rest=source.slice(first.range[1],call.range[1]);
      if(call.arguments.length>1){if(!/^\s*,/.test(rest))continue;rest=rest.replace(/^\s*,/,'');}
      else {if(!/^\s*\)$/.test(rest))continue;rest=')';}
      const text=source.slice(invoke.range[0],call.base.range[0])+source.slice(...receiver.range)+':'+member.identifier.name+'('+rest+source.slice(call.range[1],invoke.range[1]);
      changes.push({block,index:i,setup,alias,lookup,invoke,call,member,receiver,method:member.identifier.name,
        edit:{start,end,text},location:{start,end,line:setup.loc.start.line,column:setup.loc.start.column}});
      i+=3;
    }
  });
  for(const c of [...changes].reverse()) {c.member.base=c.receiver;c.member.indexer=':';c.call.base=c.member;c.call.arguments.shift();c.block.body.splice(c.index,3);}
  return changes;
}
