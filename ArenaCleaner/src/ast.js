export function walk(root, visit) {
  const stack=[[root,null,null]];
  while(stack.length) {
    const [node,parent,key]=stack.pop();
    if(!node||typeof node!=='object') continue;
    if(Array.isArray(node)) { for(let i=node.length-1;i>=0;i--) stack.push([node[i],parent,key]); continue; }
    if(typeof node.type==='string') visit(node,parent,key);
    for(const [k,v] of Object.entries(node)) if(!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object') stack.push([v,node,k]);
  }
}
export function isLabel(parent,key) {
  return (parent?.type==='MemberExpression'&&key==='identifier') || (parent?.type==='TableKeyString'&&key==='key') || parent?.type==='LabelStatement' || parent?.type==='GotoStatement';
}
export function isDeclaration(parent,key) {
  return (parent?.type==='LocalStatement'&&key==='variables') || (parent?.type==='FunctionDeclaration'&&key==='parameters') ||
    (parent?.type==='FunctionDeclaration'&&key==='identifier'&&parent.isLocal) || (parent?.type==='ForNumericStatement'&&key==='variable') || (parent?.type==='ForGenericStatement'&&key==='variables');
}
