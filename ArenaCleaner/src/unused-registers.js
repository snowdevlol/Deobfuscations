import {walk} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+)$/;
// Remove unreferenced generated locals from uninitialized multi-name
// declarations inside functions, or explicitly eliminated table bindings.
// An entire declaration is removable only when it belongs solely to an
// eliminated table. Never erase unknown markers, initializers, comments,
// parameters, loop variables, writes or captures. Debug tools can observe it.
export function pruneUnusedRegisters(ast,bindings,source,extraLocalStarts=new Set()) {
  const changes=[];
  walk(ast,(node,parent,key)=>{
    if(node.type!=='LocalStatement'||node.init.length)return;
    const removable=node.variables.filter(variable=>{
      const binding=bindings.nodeSymbol.get(variable);
      return variable.isLocal===true&&binding?.kind==='local'&&!binding.captured&&binding.references.length===0&&
        ((node.variables.length>1&&binding.ownerFunction>0&&generated.test(variable.name))||extraLocalStarts.has(variable.range[0]));
    });
    if(!removable.length)return;
    const removeStatement=removable.length===node.variables.length;
    if(removeStatement&&(!node.variables.every(variable=>extraLocalStarts.has(variable.range[0]))||!Array.isArray(parent?.[key])))return;
    const [start,end]=node.range;
    if((ast.comments??[]).some(comment=>comment.range[0]<end&&comment.range[1]>start))return;
    const removed=new Set(removable);
    const kept=node.variables.filter(variable=>!removed.has(variable));
    let editEnd=end;
    if(removeStatement){let p=end;while(source[p]===' '||source[p]==='\t')p++;if(source[p]===';')editEnd=p+1;}
    const text=removeStatement?'':source.slice(start,node.variables[0].range[0])+kept.map(variable=>source.slice(...variable.range)).join(', ');
    changes.push({node,kept,parent,key,removeStatement,names:removable.map(variable=>variable.name),edit:{start,end:editEnd,text},location:{start,end,line:node.loc.start.line,column:node.loc.start.column}});
  });
  for(const change of [...changes].reverse()) {
    if(change.removeStatement){const body=change.parent[change.key];const index=body.indexOf(change.node);if(index<0)throw new Error('INVALID_AST');body.splice(index,1);}
    else change.node.variables=change.kept;
  }
  return changes;
}
