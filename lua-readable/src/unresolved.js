import {walk} from './walk.js';

const generated=/^(?:L\d+_\d+|A\d+_\d+|r\d+|v\d+)$/;
const localId=n=>n?.type==='Identifier' && n.isLocal===true;
const blocked=new Set(['IfStatement','WhileStatement','RepeatStatement','DoStatement',
  'ForNumericStatement','ForGenericStatement','FunctionDeclaration','GotoStatement',
  'LabelStatement','BreakStatement']);

// Only analyze a single straight-line chunk. This does not prove an original
// value was lost: it labels reads that Lua would perform from an explicitly
// uninitialized generated local. Unknown branches, captures and shadowing are
// left untouched and reported as incomplete.
export function resolveUninitialized(ir) {
  const used=new Set(), declarations=new Set();
  let safe=true, localCount=0;
  walk(ir.ast,(node,parent,key)=>{
    if(blocked.has(node.type)) safe=false;
    if(node.type!=='Identifier') return;
    if(/^UNRESOLVED_/.test(node.name)) safe=false;
    used.add(node.name);
    if(parent?.type==='LocalStatement' && key==='variables') {
      localCount++;
      if(generated.test(node.name)) {
        if(declarations.has(node.name)) safe=false;
        declarations.add(node.name);
      }
    }
  });
  if(!safe) return {complete:false,count:0};
  const state=new Map(), replacements=new Map(), edits=[];
  let next=1;
  const allocate=()=>{
    while(used.has(`unresolved_${next}`)) next++;
    const name=`unresolved_${next++}`; used.add(name); return name;
  };
  for(const statement of ir.ast.body) {
    const reads=[];
    const collect=node=>walk(node,(item)=>{
      if(localId(item)&&state.has(item.name)) reads.push(item);
    });
    if(statement.type==='LocalStatement') {
      collect(statement.init);
    } else if(statement.type==='AssignmentStatement') {
      for(const target of statement.variables) if(target.type!=='Identifier') collect(target);
      collect(statement.init);
    } else if(statement.type==='CallStatement') collect(statement.expression);
    else if(statement.type==='ReturnStatement') collect(statement.arguments);
    else return {complete:false,count:0};
    reads.sort((a,b)=>(a.range?.[0]??0)-(b.range?.[0]??0));
    for(const read of reads) {
      if(state.get(read.name)!==false) continue;
      let name=replacements.get(read.name);
      if(!name) {name=allocate();replacements.set(read.name,name);}
      edits.push([read,name]);
    }
    if(statement.type==='LocalStatement') {
      const init=statement.init, last=init.at(-1);
      const multi=['CallExpression','TableCallExpression','StringCallExpression','VarargLiteral'].includes(last?.type);
      statement.variables.forEach((variable,index)=>{
        if(generated.test(variable.name)) state.set(variable.name,index<init.length || (multi && index>=init.length-1));
      });
    } else if(statement.type==='AssignmentStatement') {
      for(const target of statement.variables) if(localId(target)&&state.has(target.name)) state.set(target.name,true);
    }
  }
  // Lua 5.1/5.2 limit active locals per function. Do not add declarations if
  // the straight-line chunk would exceed that implementation limit.
  if(localCount+replacements.size>200) return {complete:false,count:0};
  for(const [node,name] of edits) node.name=name;
  if(replacements.size) ir.ast.body.unshift({type:'LocalStatement',variables:[...replacements.values()].map(name=>({type:'Identifier',name,isLocal:true})),init:[]});
  return {complete:true,count:replacements.size};
}
