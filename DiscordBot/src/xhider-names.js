'use strict';
const luaparse=require('luaparse');

// Names are inferred from visible API calls/properties, not recovered debug
// symbols. Only rename uniquely declared, single-write root locals; refuse
// shadowing, collisions and ambiguous cases. Parse-only: never execute Lua.
function inferXHiderNames(source, syntax) {
  const unchanged={source,changes:0};
  if (!['lua51','lua52'].includes(syntax) || Buffer.byteLength(source)>1024*1024) return unchanged;
  try {
    const version=syntax==='lua51'?'5.1':'5.2';
    const options={luaVersion:version,scope:true,ranges:true,comments:true,encodingMode:'x-user-defined'};
    const tree=luaparse.parse(source,options), nodes=[], identifiers=new Set(), declarations=new Map(), writes=new Map();
    const add=(map,name)=>map.set(name,(map.get(name)||0)+1);
    const stack=[tree];
    while(stack.length) {
      const node=stack.pop();
      if(!node || typeof node!=='object') continue;
      if(Array.isArray(node)){stack.push(...node);continue;}
      if(nodes.length>=500000) return unchanged;
      nodes.push(node);
      if(node.type==='Identifier') identifiers.add(node.name);
      if(node.type==='LocalStatement') for(const v of node.variables) add(declarations,v.name);
      if(node.type==='FunctionDeclaration') {
        if(node.isLocal && node.identifier?.type==='Identifier') add(declarations,node.identifier.name);
        for(const v of node.parameters||[]) if(v.type==='Identifier') add(declarations,v.name);
      }
      if(node.type==='ForNumericStatement') add(declarations,node.variable.name);
      if(node.type==='ForGenericStatement') for(const v of node.variables) add(declarations,v.name);
      if(node.type==='AssignmentStatement') for(const v of node.variables) if(v.type==='Identifier' && v.isLocal) add(writes,v.name);
      for(const [key,value] of Object.entries(node)) if(!['comments','globals','range','loc'].includes(key) && value && typeof value==='object') stack.push(value);
    }
    function proposal(expr) {
      let name;
      if(expr?.type==='CallExpression') {
        const base=expr.base;
        if(base?.type==='MemberExpression' && base.identifier?.name==='GetService' && expr.arguments?.length===1 && expr.arguments[0].type==='StringLiteral') name=expr.arguments[0].value;
        else if(base?.type==='Identifier' && base.isLocal===false) name=base.name+'Result';
        else if(base?.type==='MemberExpression') name=base.identifier?.name+'Result';
      } else if(expr?.type==='MemberExpression') name=expr.identifier?.name;
      if(typeof name!=='string' || !/^[A-Za-z][A-Za-z0-9_]{1,47}$/.test(name)) return null;
      name=name[0].toLowerCase()+name.slice(1);
      return identifiers.has(name) ? null : name;
    }
    const rootAssignments=new Map();
    for(const st of tree.body) if(st.type==='AssignmentStatement' && st.variables.length===1 && st.variables[0].type==='Identifier' && st.variables[0].isLocal && st.init.length===1) rootAssignments.set(st.variables[0].name,st);
    const mapping=new Map();
    for(let i=0;i<tree.body.length;i++) {
      const declaration=tree.body[i];
      if(declaration.type!=='LocalStatement') continue;
      for(const variable of declaration.variables) {
        const old=variable.name;
        if(!/^v\d+(?:_\d+)?$/.test(old) || declarations.get(old)!==1) continue;
        let expr;
        if(declaration.variables.length===1 && declaration.init.length===1 && !writes.has(old)) expr=declaration.init[0];
        else if(declaration.init.length===0 && writes.get(old)===1) {
          const assignment=rootAssignments.get(old);
          if(assignment && assignment.range[0]>declaration.range[1]) expr=assignment.init[0];
        }
        const name=proposal(expr);
        if(name) {mapping.set(old,name);identifiers.add(name);}
      }
    }
    if(!mapping.size) return unchanged;
    const edits=[];
    for(const node of nodes) if(node.type==='Identifier' && node.isLocal===true && mapping.has(node.name)) {
      const name=mapping.get(node.name);
      edits.push({start:node.range[0],end:node.range[1],name});
      node.name=name;
    }
    edits.sort((a,b)=>b.start-a.start);
    let output=source;
    for(const e of edits) output=output.slice(0,e.start)+e.name+output.slice(e.end);
    const parsed=luaparse.parse(output,options);
    const serialize=t=>JSON.stringify(t,(key,value)=>['range','loc','comments','globals'].includes(key)?undefined:value);
    if(serialize(tree)!==serialize(parsed)) return unchanged;
    return {source:output,changes:mapping.size};
  } catch {return unchanged;}
}
module.exports={inferXHiderNames};
