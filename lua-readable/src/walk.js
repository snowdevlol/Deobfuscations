// Iterative traversal avoids recursion for analyses; metadata and field labels
// are deliberately not treated as lexical references.
export function walk(root, fn) {
  const stack = [[root, null, null]];
  while (stack.length) {
    const [node,parent,key] = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i=node.length-1;i>=0;i--) stack.push([node[i],parent,key]);
      continue;
    }
    if (typeof node.type === 'string') fn(node,parent,key);
    for (const [k,v] of Object.entries(node)) {
      if (!['loc','range','comments','globals','tokens'].includes(k) && v && typeof v === 'object') stack.push([v,node,k]);
    }
  }
}
