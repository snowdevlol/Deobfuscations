import {functionOwners,hasDominatingLocal} from './function-owners.js';
import {walk} from './walk.js';
const localId = n => n?.type==='Identifier' && n.isLocal===true;
// Conservative by name: even a shadowed occurrence can disable a rewrite.
// A metamethod can invoke a closure while the original temporaries are live.
function appearsInFunction(ast,name) {
  let found=false;
  walk(ast,node=>{
    if(node.type!=='FunctionDeclaration') return;
    walk(node,inner=>{if(inner.type==='Identifier'&&inner.isLocal===true&&inner.name===name) found=true;});
  });
  return found;
}
const isDeclaration=(parent,key)=>
  (parent?.type==='LocalStatement'&&key==='variables') ||
  (parent?.type==='FunctionDeclaration'&&key==='parameters') ||
  (parent?.type==='FunctionDeclaration'&&key==='identifier'&&parent.isLocal) ||
  (parent?.type==='ForNumericStatement'&&key==='variable') ||
  (parent?.type==='ForGenericStatement'&&key==='variables');
export function calls(ir) {
  const owners=functionOwners(ir.ast);
  let count=0;
  walk(ir.ast,block=>{
    if (!Array.isArray(block.body)) return;
    // Merge only adjacent writes of literal or local values to a fresh table.
    // Distinct keys and no reads/calls prevent evaluating effects in a new
    // order; table iteration order is explicitly reported as an assumption.
    for(let i=0;i+1<block.body.length;i++) {
      const create=block.body[i];
      if(!['LocalStatement','AssignmentStatement'].includes(create.type)||create.variables.length!==1||create.init.length!==1) continue;
      const variable=create.variables[0], table=create.init[0];
      if(!localId(variable)||table?.type!=='TableConstructorExpression'||table.fields.length) continue;
      const seen=new Set(), fields=[];
      for(let j=i+1;j<block.body.length;j++) {
        const write=block.body[j];
        if(write.type!=='AssignmentStatement'||write.variables.length!==1||write.init.length!==1) break;
        const target=write.variables[0], value=write.init[0];
        if(!localId(target?.base)||target.base.name!==variable.name) break;
        if(!(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(value.type)||localId(value))) break;
        if(localId(value)&&value.name===variable.name) break;
        let field,key;
        if(target.type==='MemberExpression'&&target.indexer==='.') {
          key=`s:${target.identifier.name}`;
          field={type:'TableKeyString',key:target.identifier,value};
        } else if(target.type==='IndexExpression'&&target.index?.type==='NumericLiteral'&&Number.isSafeInteger(target.index.value)&&target.index.value>0) {
          key=`n:${target.index.value}`;
          field={type:'TableKey',key:target.index,value};
        } else break;
        if(seen.has(key)) break;
        seen.add(key); fields.push(field);
      }
      if(fields.length) {
        table.fields.push(...fields);
        block.body.splice(i+1,fields.length);
        (ir.assumptions??=new Set()).add('table_iteration_order');
        count++;
      }
    }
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
      if(unsafe||appearsInFunction(ir.ast,reg.name)) continue;
      call.base={...member,base:receiver,indexer:':'};
      call.arguments=call.arguments.slice(1);
      block.body.splice(i,3); i--; count++;
    }
    // SELF with a local receiver: tmp = r; r = r.method; r = r(tmp, ...).
    // The temporary must be private to these statements, and the receiver
    // must not be observable through a closure during the method lookup/call.
    for(let i=0;i+2<block.body.length;i++) {
      const [alias,method,invoke]=block.body.slice(i,i+3);
      const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;
      if(![alias,method,invoke].every(one)) continue;
      const tmp=alias.variables[0], reg=alias.init[0], member=method.init[0], call=invoke.init[0];
      if(!localId(tmp)||!localId(reg)||tmp.name===reg.name||
        !localId(method.variables[0])||method.variables[0].name!==reg.name||
        member?.type!=='MemberExpression'||member.indexer!=='.'||!localId(member.base)||member.base.name!==reg.name||
        !localId(invoke.variables[0])||invoke.variables[0].name!==reg.name||call?.type!=='CallExpression'||
        !localId(call.base)||call.base.name!==reg.name||!localId(call.arguments[0])||call.arguments[0].name!==tmp.name) continue;
      const scope=owners.get(block);
      if(!scope||!hasDominatingLocal(scope,tmp.name)||!hasDominatingLocal(scope,reg.name)) continue;
      let tmpDecl=0,regDecl=0,unsafe=false;
      walk(scope,(node,parent,key)=>{
        if(node.type!=='Identifier'||node.isLocal!==true) return;
        if(node.name===tmp.name) {
          if(isDeclaration(parent,key)) {tmpDecl++;if(owners.get(node)!==scope) unsafe=true;}
          else if(node!==tmp&&node!==call.arguments[0]) unsafe=true;
        }
        if(node.name===reg.name) {
          if(isDeclaration(parent,key)) {regDecl++;if(owners.get(node)!==scope) unsafe=true;}
          else if(owners.get(node)!==scope) unsafe=true;
        }
      });
      for(const arg of call.arguments.slice(1)) walk(arg,node=>{
        if(localId(node)&&(node.name===tmp.name||node.name===reg.name)) unsafe=true;
      });
      if(unsafe||tmpDecl!==1||regDecl!==1) continue;
      call.base={...member,base:reg,indexer:':'};
      call.arguments=call.arguments.slice(1);
      block.body.splice(i,2); i--; count++;
    }
    // Result register reused after an adjacent global-callable alias:
    // r = global; r = r(args) -> r = global(args). Keep all arguments and
    // never cross another statement. A nested closure observing r would see
    // a different intermediate value, so reject captures and shadowing.
    for(let i=0;i+1<block.body.length;i++) {
      const set=block.body[i], invoke=block.body[i+1];
      if(set.type!=='AssignmentStatement'||set.variables.length!==1||set.init.length!==1||
         invoke.type!=='AssignmentStatement'||invoke.variables.length!==1||invoke.init.length!==1) continue;
      const reg=set.variables[0], global=set.init[0], call=invoke.init[0];
      if(!localId(reg)||global?.type!=='Identifier'||global.isLocal!==false||
         !localId(invoke.variables[0])||invoke.variables[0].name!==reg.name||
         call?.type!=='CallExpression'||!localId(call.base)||call.base.name!==reg.name) continue;
      const scope=owners.get(block);
      if(!scope||!hasDominatingLocal(scope,reg.name)) continue;
      let declarations=0,unsafe=false;
      walk(scope,(node,parent,key)=>{
        if(node.type!=='Identifier'||node.isLocal!==true||node.name!==reg.name) return;
        if(owners.get(node)!==scope) unsafe=true;
        if(isDeclaration(parent,key)) declarations++;
      });
      for(const arg of call.arguments) walk(arg,node=>{
        if(localId(node)&&node.name===reg.name) unsafe=true;
      });
      if(unsafe||declarations!==1) continue;
      call.base=global;
      block.body.splice(i,1); i--; count++;
    }
    // Inline an adjacent field/index callable when its result overwrites the
    // same register. Lookup stays before argument evaluation. Reject any
    // observation of the intermediate register value, including captures.
    for(let i=0;i+1<block.body.length;i++) {
      const set=block.body[i], invoke=block.body[i+1];
      if(set.type!=='AssignmentStatement'||set.variables.length!==1||set.init.length!==1||
         invoke.type!=='AssignmentStatement'||invoke.variables.length!==1||invoke.init.length!==1) continue;
      const reg=set.variables[0], callable=set.init[0], call=invoke.init[0];
      if(!localId(reg)||!['MemberExpression','IndexExpression'].includes(callable?.type)||
         (callable.type==='MemberExpression'&&callable.indexer!=='.')||
         !localId(invoke.variables[0])||invoke.variables[0].name!==reg.name||
         call?.type!=='CallExpression'||!localId(call.base)||call.base.name!==reg.name) continue;
      const scope=owners.get(block);
      if(!scope||!hasDominatingLocal(scope,reg.name)) continue;
      let declarations=0,unsafe=false;
      walk(scope,(node,parent,key)=>{
        if(!localId(node)||node.name!==reg.name) return;
        if(owners.get(node)!==scope) unsafe=true;
        if(isDeclaration(parent,key)) declarations++;
      });
      walk(callable,node=>{if(localId(node)&&node.name===reg.name) unsafe=true;});
      for(const arg of call.arguments) walk(arg,node=>{if(localId(node)&&node.name===reg.name) unsafe=true;});
      if(unsafe||declarations!==1) continue;
      call.base=callable;
      block.body.splice(i,1); i--; count++;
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
      if(outside||appearsInFunction(ir.ast,member.base.name)) continue;
      call.base={...member,indexer:':'}; call.arguments=call.arguments.slice(1); block.body.splice(i,1); i--; count++;
    }
  });
  return count;
}
