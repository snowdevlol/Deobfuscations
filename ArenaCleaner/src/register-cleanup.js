import {walk} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+|(?:walkSpeed|jumpPower|hipHeight)Target\d*)$/;
const unknown=/^(?:unresolved_\d+|UNKNOWN_(?:VALUE|CALL|ENV)(?:_\w+)?)$/i;
// Reconstruct adjacent register receiver/field, method and callable-alias
// sequences. No calls or arguments are removed and expressions are not moved
// across statements. Captured registers, comments, and extra references to the
// register in the rewritten lookup or call prevent rewriting. Debug hooks and local
// introspection can still observe the removed intermediate assignment.
export function foldAdjacentRegisterFields(ast,bindings,source) {
  const changes=[];
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const first=block.body[i],second=block.body[i+1];
      if(first.type!=='AssignmentStatement'||second.type!=='AssignmentStatement'||first.variables.length!==1||second.variables.length!==1||first.init.length!==1||second.init.length!==1)continue;
      const target=first.variables[0],value=first.init[0],next=second.variables[0],expr=second.init[0];
      if(target.type!=='Identifier'||!generated.test(target.name)||target.isLocal!==true||next.type!=='Identifier')continue;
      const sym=bindings.nodeSymbol.get(target);
      if(!sym||sym.captured||bindings.nodeSymbol.get(next)!==sym)continue;
      let replaced=null,kind=null,parent=null;
      const supported=['Identifier','MemberExpression','IndexExpression'].includes(value.type)&&
        !(value.type==='Identifier'&&(unknown.test(value.name)||bindings.nodeSymbol.get(value)===sym));
      if(!supported||!['MemberExpression','CallExpression'].includes(expr.type))continue;
      // Find the receiver at the root of a member/call chain. Any *other*
      // read of the register would see a different intermediate value.
      let current=expr.type==='CallExpression'?expr.base:expr;
      parent=expr.type==='CallExpression'?expr:null;
      while(current?.type==='MemberExpression'||current?.type==='IndexExpression') {
        parent=current;current=current.base;
      }
      if(!parent||current?.type!=='Identifier'||bindings.nodeSymbol.get(current)!==sym)continue;
      let unsafe=false;
      walk(expr,node=>{if(node!==current&&node.type==='Identifier'&&bindings.nodeSymbol.get(node)===sym)unsafe=true;});
      if(unsafe)continue;
      replaced=current;
      kind=expr.type==='MemberExpression'?'fold-adjacent-register-field':
        expr.base.type==='MemberExpression'&&expr.base.indexer===':'?'fold-adjacent-register-method':'fold-adjacent-register-call';
      if(!replaced)continue;
      const start=first.range[0],end=second.range[1];
      if((ast.comments??[]).some(comment=>comment.range[0]<end&&comment.range[1]>start))continue;
      const text=source.slice(second.range[0],replaced.range[0])+source.slice(value.range[0],value.range[1])+source.slice(replaced.range[1],second.range[1]);
      changes.push({block,index:i,first,second,value,parent,kind,edit:{start,end,text},name:target.name,location:{start,end,line:first.loc.start.line,column:first.loc.start.column}});
      i++;
    }
  });
  // Build the exact expected AST before reparsing and comparing the result.
  for(const c of [...changes].reverse()) {c.parent.base=c.value;c.block.body.splice(c.index,1);}
  return changes;
}
