import {walk} from './walk.js';
const localId = n => n?.type==='Identifier' && n.isLocal===true;
export function calls(ir) {
  let count=0;
  walk(ir.ast,block=>{
    if (!Array.isArray(block.body)) return;
    // Recognize the straight-line unluac SELF sequence only. Keep the result
    // assignment; the receiver and function-register alias must be local, and
    // the alias must not be observable elsewhere.
    for(let i=0;i+3<block.body.length;i++) {
      const [setup,alias,method,invoke]=block.body.slice(i,i+4);
      const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
      if(![setup,alias,method,invoke].every(one)) continue;
      const reg=setup.variables[0], receiver=setup.init[0], tmp=alias.variables[0];
      if(!localId(reg)||!localId(tmp)||reg.name===tmp.name||receiver?.type!=='Identifier'||receiver.isLocal!==false) continue;
      if(!localId(alias.init[0])||alias.init[0].name!==reg.name) continue;
      const member=method.init[0];
      if(!localId(method.variables[0])||method.variables[0].name!==reg.name||member?.type!=='MemberExpression'||member.indexer!=='.'||!localId(member.base)||member.base.name!==reg.name) continue;
      const call=invoke.init[0];
      if(!localId(invoke.variables[0])||invoke.variables[0].name!==reg.name||call?.type!=='CallExpression'||!localId(call.base)||call.base.name!==reg.name||!localId(call.arguments[0])||call.arguments[0].name!==tmp.name) continue;
      let unsafe=false;
      walk(ir.ast,(node,parent,key)=>{
        if(node.type!=='Identifier'||!node.isLocal) return;
        if(node.name===tmp.name && node!==tmp && node!==call.arguments[0] && !(parent?.type==='LocalStatement'&&key==='variables')) unsafe=true;
      });
      for(const argument of call.arguments.slice(1)) walk(argument,node=>{
        if(node.type==='Identifier'&&node.isLocal&&(node.name===reg.name||node.name===tmp.name)) unsafe=true;
      });
      if(unsafe) continue;
      call.base={...member,base:receiver,indexer:':'};
      call.arguments=call.arguments.slice(1);
      block.body.splice(i,3); i--; count++;
    }
    // Inline only an adjacent global-callable alias whose local binding has no
    // other reads, writes or shadowing. The global is still read once, before
    // evaluating the same argument list.
    for(let i=0;i+1<block.body.length;i++) {
      const s=block.body[i], next=block.body[i+1];
      if(s.type!=='AssignmentStatement'||s.variables.length!==1||s.init.length!==1||!localId(s.variables[0])) continue;
      const fn=s.variables[0], global=s.init[0], call=next.type==='CallStatement'?next.expression:null;
      if(global?.type!=='Identifier'||global.isLocal!==false||call?.type!=='CallExpression'||!localId(call.base)||call.base.name!==fn.name) continue;
      let unsafe=false, declarations=0;
      walk(ir.ast,(node,parent,key)=>{
        if(node.type!=='Identifier'||node.name!==fn.name||node.isLocal!==true) return;
        if(parent?.type==='LocalStatement'&&key==='variables') declarations++;
        else if(node!==fn&&node!==call.base) unsafe=true;
      });
      if(unsafe||declarations!==1) continue;
      call.base=global; block.body.splice(i,1); i--; count++;
    }
    for(let i=0;i+1<block.body.length;i++) {
      const s=block.body[i], next=block.body[i+1];
      if(s.type!=='AssignmentStatement'||s.variables.length!==1||s.init.length!==1||!localId(s.variables[0])) continue;
      const fn=s.variables[0], member=s.init[0], call=next.type==='CallStatement'?next.expression:null;
      if(member?.type!=='MemberExpression'||member.indexer!=='.'||!localId(member.base)||call?.type!=='CallExpression'||!localId(call.base)||call.base.name!==fn.name||!localId(call.arguments[0])||call.arguments[0].name!==member.base.name||fn.name===member.base.name) continue;
      // Conservatively reject all uses in other statements, functions, shadowed
      // declarations, or any arguments besides the first receiver.
      let outside=false;
      walk(ir.ast,(node,parent,key)=>{
        if(node.type==='Identifier'&&node.isLocal===true&&node.name===fn.name&&node!==fn&&node!==call.base) {
          if (!(parent?.type==='LocalStatement'&&key==='variables')) outside=true;
        }
      });
      if(outside) continue;
      call.base={...member,indexer:':'}; call.arguments=call.arguments.slice(1); block.body.splice(i,1); i--; count++;
    }
  });
  return count;
}
