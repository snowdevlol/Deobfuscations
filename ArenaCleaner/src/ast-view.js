import {walk} from './ast.js';
export function astView(ast) {
  const entries=[],ids=new WeakMap();let count=0;
  walk(ast,(n,parent,key)=>{
    const id=count++;ids.set(n,id);
    if(entries.length<3000)entries.push({id,parent:parent?ids.get(parent)??null:null,key:key??null,type:n.type,
      location:n.loc?.start??null,range:n.range??null,...(n.type==='Identifier'?{name:n.name}:{})});
  });
  return {nodes:entries,total:count,truncated:count>entries.length};
}
