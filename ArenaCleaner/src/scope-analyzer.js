import {walk,isDeclaration,isLabel} from './ast.js';
// A conservative symbol approximation: never rename if a spelling is
// declared more than once, even in unrelated scopes. Unique locals include
// their closure references; global references and field labels are excluded.
export function analyzeScopes(ast) {
  const symbols=new Map(), used=new Set();
  function entry(name) { if(!symbols.has(name)) symbols.set(name,{declarations:[],occurrences:[],writes:[],uses:[]}); return symbols.get(name); }
  walk(ast,(node,parent,key)=>{
    if(node.type==='Identifier') {
      used.add(node.name);
      if(node.isLocal!==true||isLabel(parent,key)) return;
      const s=entry(node.name);
      s.occurrences.push(node);
      if(isDeclaration(parent,key)) s.declarations.push({node,parent,key});
      else s.uses.push({node,parent,key});
    }
    if(node.type==='LocalStatement'||node.type==='AssignmentStatement') {
      node.variables.forEach((variable,i)=>{
        if(variable.type!=='Identifier'||variable.isLocal!==true) return;
        if(node.type==='LocalStatement'&&!node.init.length) return;
        const value=node.variables.length===node.init.length ? node.init[i] : null;
        entry(variable.name).writes.push(value ?? null);
      });
    }
    if(node.type==='FunctionDeclaration'&&!node.isLocal&&node.identifier?.type==='Identifier'&&node.identifier.isLocal) entry(node.identifier.name).writes.push(null);
  });
  return {symbols,used};
}
