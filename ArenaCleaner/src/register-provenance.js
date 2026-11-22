import {walk,isLabel} from './ast.js';
const generated=/^(?:v\d+|[LAB]\d+_\d+|var_\d+|[A-Za-z_][A-Za-z0-9_]*(?:Register|Target)\d*)$/;
// Syntactic origins and uses, not reaching definitions or recovered values.
// Bounded records and short source spans keep reports usable for large lifts.
export function registerProvenance(ast,bindings,source) {
  const candidates=bindings.symbols.filter(sym=>generated.test(sym.name)&&sym.kind!=='implicit-parameter');
  const selected=candidates.slice(0,300), byId=new Map(selected.map(sym=>[sym.id,{symbol:sym.id,name:sym.name,scope:sym.scope,ownerFunction:sym.ownerFunction,captured:sym.captured,declaration:sym.declaration,definitions:[],reads:[],definitionsTruncated:false,readsTruncated:false}]));
  let totalDefinitions=0,totalReads=0,limitReached=false;
  function add(target,value,kind,at) {
    const sym=bindings.nodeSymbol.get(target),entry=sym&&byId.get(sym.id);if(!entry)return;
    if(entry.definitions.length>=50||totalDefinitions>=3000){entry.definitionsTruncated=true;limitReached=true;return;}
    totalDefinitions++;
    const range=value?.range??null,raw=range?source.slice(range[0],Math.min(range[1],range[0]+160)):null;
    const dependencies=[],seen=new Set(),stack=value?[[value,null,null]]:[];let visited=0,dependenciesTruncated=false;
    while(stack.length) {
      if(++visited>256){dependenciesTruncated=true;break;}
      const [node,parent,key]=stack.pop();
      if(!node||typeof node!=='object')continue;
      if(Array.isArray(node)){for(let i=node.length-1;i>=0;i--)stack.push([node[i],parent,key]);continue;}
      if(node.type==='FunctionDeclaration')continue;
      if(node.type==='Identifier'&&!isLabel(parent,key)) {
        const binding=bindings.nodeSymbol.get(node),id=binding?.id??null,tag=`${id??'global'}:${node.name}`;
        if(!seen.has(tag)) {seen.add(tag);if(dependencies.length<25)dependencies.push({name:node.name,symbol:id});else dependenciesTruncated=true;}
      }
      for(const [key,child] of Object.entries(node))if(!['loc','range','comments','globals','tokens'].includes(key)&&child&&typeof child==='object')stack.push([child,node,key]);
    }
    entry.definitions.push({kind,line:at.loc.start.line,column:at.loc.start.column,range:at.range,
      expression:raw,expressionTruncated:range?range[1]-range[0]>160:false,dependencies,dependenciesTruncated});
  }
  walk(ast,node=>{
    if(node.type==='LocalStatement'||node.type==='AssignmentStatement'){
      node.variables.forEach((target,i)=>{
        if(target.type!=='Identifier')return;
        if(node.type==='LocalStatement'&&!node.init.length){add(target,null,'uninitialized-local',node);return;}
        // Lua's final expression may produce several values; avoid invented mapping.
        if(node.variables.length!==node.init.length){add(target,null,'multiple-assignment-unknown',node);return;}
        add(target,node.init[i],'assignment',node);
      });
    } else if(node.type==='FunctionDeclaration'&&node.identifier?.type==='Identifier')add(node.identifier,null,'function-definition',node);
  });
  for(const ref of bindings.references){
    const entry=byId.get(ref.symbol);if(!entry||ref.role!=='read')continue;
    if(entry.reads.length<50&&totalReads<3000){entry.reads.push(ref.location);totalReads++;}else {entry.readsTruncated=true;limitReached=true;}
  }
  return {available:true,registers:[...byId.values()],truncated:candidates.length>selected.length||limitReached,
    scope:'Syntactic definitions and reads in the supplied source only; not reaching definitions, runtime values, original-name recovery, or interprocedural data flow.'};
}
