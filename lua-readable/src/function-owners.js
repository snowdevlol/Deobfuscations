// Map every node to its containing function (or the chunk), so sibling
// functions that happen to reuse register names are not conflated.
export function functionOwners(ast) {
  const owners=new WeakMap(), stack=[[ast,ast]];
  while(stack.length) {
    const [node,inherited]=stack.pop();
    if(!node||typeof node!=='object') continue;
    if(Array.isArray(node)) {for(const child of node) stack.push([child,inherited]);continue;}
    const owner=node.type==='FunctionDeclaration'?node:inherited;
    owners.set(node,owner);
    for(const [key,value] of Object.entries(node)) {
      if(['loc','range','comments','globals','tokens'].includes(key)) continue;
      if(value&&typeof value==='object') stack.push([value,owner]);
    }
  }
  return owners;
}
