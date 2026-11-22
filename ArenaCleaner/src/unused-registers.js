import {walk} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+)$/;
// Remove only unreferenced generated locals from uninitialized multi-name
// declarations inside a function. Never erase the whole statement, inferred
// unknown markers, initializers, comments, parameters, loop variables, writes,
// or captures. This is a reading aid; debug introspection can observe locals.
export function pruneUnusedRegisters(ast,bindings,source) {
  const changes=[];
  walk(ast,node=>{
    if(node.type!=='LocalStatement'||node.init.length||node.variables.length<2)return;
    const removable=node.variables.filter(variable=>{
      const binding=bindings.nodeSymbol.get(variable);
      return generated.test(variable.name)&&variable.isLocal===true&&binding?.kind==='local'&&binding.ownerFunction>0&&!binding.captured&&binding.references.length===0;
    });
    if(!removable.length||removable.length===node.variables.length)return;
    const [start,end]=node.range;
    if((ast.comments??[]).some(comment=>comment.range[0]<end&&comment.range[1]>start))return;
    const removed=new Set(removable);
    const kept=node.variables.filter(variable=>!removed.has(variable));
    const text=source.slice(start,node.variables[0].range[0])+kept.map(variable=>source.slice(...variable.range)).join(', ');
    changes.push({node,kept,names:removable.map(variable=>variable.name),edit:{start,end,text},location:{start,end,line:node.loc.start.line,column:node.loc.start.column}});
  });
  for(const change of changes)change.node.variables=change.kept;
  return changes;
}
