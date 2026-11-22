import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|parameter\d+)$/;
// A KeyDown callback compared to a one-character literal provides explicit
// evidence for the parameter's role. The name is a reading label, not a
// claim about the original source. Names are globally collision-free.
export function nameKeyParameters(ast,bindings) {
  const used=new Set(),edits=[],parents=new WeakMap();
  walk(ast,(n,p,k)=>{parents.set(n,{parent:p,key:k});if(n.type==='Identifier')used.add(n.name);});
  walk(ast,node=>{
    if(node.type!=='CallExpression'||node.base?.type!=='MemberExpression'||node.base.indexer!==':'||node.base.identifier.name!=='Connect'||
       node.base.base?.type!=='MemberExpression'||node.base.base.indexer!=='.'||node.base.base.identifier.name!=='KeyDown'||node.arguments.length!==1)return;
    const fn=node.arguments[0];if(fn?.type!=='FunctionDeclaration'||fn.identifier!==null||fn.parameters.length!==1)return;
    const param=fn.parameters[0],s=bindings.nodeSymbol.get(param);
    if(!s||!generated.test(param.name)||s.kind!=='parameter'||s.references.some(r=>r.role==='write'))return;
    const hasKey=s.references.some(r=>{
      const p=parents.get(r.node)?.parent;
      if(p?.type!=='BinaryExpression'||!['==','~='].includes(p.operator))return false;
      const other=p.left===r.node?p.right:p.left;
      return other?.type==='StringLiteral'&&/^(['"])[^\\'"\r\n]\1$/.test(other.raw);
    });
    const nodes=[param,...s.references.map(r=>r.node)];
    if(!hasKey||nodes.some(n=>n?.isLocal!==true||bindings.nodeSymbol.get(n)!==s))return;
    let name='key',index=2;while(used.has(name))name='key'+index++;
    used.add(name);
    for(const n of nodes)edits.push({start:n.range[0],end:n.range[1],text:name});
  });
  return edits;
}
